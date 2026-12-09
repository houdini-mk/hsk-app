// Tonhörtraining: Kontraste in der für Deutschsprachige passenden Reihenfolge, schwache häufiger.
import { shuffle, rnd, take } from '../util.js';
import { Pinyin } from '../data.js';
import { sylKey, spokenTones } from './syllable.js';
import { loadAudioIndex } from './audio.js';

export const CONTRASTS = [[3, 4], [1, 4], [1, 3], [2, 4], [1, 2], [2, 3]];
export const keyOf = (c) => c.join('-');
/** Ein Kontrast gilt als sitzend ab 80 % in den letzten Versuchen (mindestens 12) */
export const MASTERY = 0.8;

export function mastered(state, c) {
  const t = state.tones[keyOf(c)];
  return !!t && t.recent.length >= 12 && t.recent.reduce((a, b) => a + b, 0) / t.recent.length >= MASTERY;
}

/** Welche Kontraste sind dran: die ersten, bis zwei noch nicht sitzen */
export function activeContrasts(state) {
  const out = [];
  let open = 0;
  for (const c of CONTRASTS) {
    out.push(c);
    if (!mastered(state, c) && ++open >= 2) break;
  }
  return out;
}
export const allMastered = (state) => CONTRASTS.every((c) => mastered(state, c));

function weighted(items, weight) {
  const total = items.reduce((s, x) => s + weight(x), 0);
  let r = Math.random() * total;
  for (const x of items) { r -= weight(x); if (r <= 0) return x; }
  return items[items.length - 1];
}

export class ToneDrill {
  constructor(repo, index) {
    this.repo = repo;
    this.index = index; // Aufnahmen, siehe tools/build_audio.py
    this.female = new Set(index.f);
    this.unfit = new Set(index.x);
    // zweite Stimme, wo die Silbe sonst vom Sprecher kommt
    this.second = new Map(Object.entries(index.g).filter(([k]) => !this.female.has(k)));
    const bases = new Map();
    for (const k of Object.keys(index.s)) {
      const base = k.slice(0, -1), tone = Number(k.slice(-1));
      if (tone >= 1 && tone <= 4 && !this.unfit.has(k)) bases.set(base, (bases.get(base) || 0) | (1 << tone));
    }
    // nur Silben, die im Wortschatz vorkommen
    const used = new Set();
    for (const w of repo.words) if (w.hsk <= 3) (w.syl || []).forEach((s) => used.add(sylKey(s).slice(0, -1)));
    this.bases = [...bases.keys()].filter((b) => used.has(b) && !b.startsWith('_'));
    this.mask = bases;
    this.pairWords = repo.words.filter((w) => w.syl?.length === 2 && w.hz in index.w && !this.unfit.has(w.hz) && w.hsk <= 4);
  }

  static async create(repo) { return new ToneDrill(repo, await loadAudioIndex()); }

  /** Saubere Aufnahmen aller Töne von derselben Stimme: sonst verwechselt man Stimmlage und Ton */
  usable(base, tones) {
    return tones.every((t) => (this.mask.get(base) || 0) & (1 << t)) && new Set(tones.map((t) => this.female.has(base + t))).size === 1;
  }

  /** Eine Silbenfrage: Silbe hören, Ton wählen */
  syllableItem(contrast, bases = null, voiceB = false) {
    const pool = (bases || this.bases).filter((b) => this.usable(b, contrast));
    const base = rnd.pick(pool.length ? pool : this.bases.filter((b) => this.usable(b, contrast)));
    const tone = rnd.pick(contrast);
    const key = base + tone;
    const second = voiceB && this.second.get(key);
    return { t: 'tone', base, tone, options: contrast.slice().sort(), key, word: second || null, contrast: keyOf(contrast.length === 2 ? contrast : [tone, tone]) };
  }

  /** Gemischte Übung nach Lernstand: n Aufgaben, schwache Kontraste häufiger */
  drill(state, n) {
    const out = [];
    const pairsUnlocked = allMastered(state);
    const active = activeContrasts(state);
    const accuracy = (c) => {
      const r = state.tones[keyOf(c)]?.recent;
      return r?.length ? r.reduce((a, b) => a + b, 0) / r.length : 0.5;
    };
    const nPairs = pairsUnlocked ? Math.round(n * 0.7) : 0;
    for (let i = 0; i < n - nPairs; i++) {
      const c = weighted(active, (x) => 1.05 - accuracy(x));
      // ab 80 % kommt die zweite Stimme dazu, blockweise
      out.push(this.syllableItem(c, null, accuracy(c) >= MASTERY && i >= n / 2));
    }
    for (let i = 0; i < nPairs; i++) { const p = this.pairItem(state); if (p) out.push(p); }
    return out;
  }

  /** Zweisilbiges Wort hören, Tonfolge wählen (gesprochene Töne) */
  pairItem(state) {
    const pattern = (w) => spokenTones(w.syl, [...w.hz]).map((x) => x.spoken).join('-');
    const w = weighted(take(shuffle(this.pairWords), 40), (x) => {
      const t = state.tones['p' + pattern(x)];
      const acc = t?.recent.length ? t.recent.reduce((a, b) => a + b, 0) / t.recent.length : 0.5;
      return 1.05 - acc;
    });
    if (!w) return null;
    const right = pattern(w);
    const [a, b] = right.split('-').map(Number);
    const wrong = new Set();
    let guard = 0;
    while (wrong.size < 3 && guard++ < 50) {
      const v = rnd.bool() ? `${rnd.pick([1, 2, 3, 4])}-${b}` : `${a}-${rnd.pick([1, 2, 3, 4, 5])}`;
      if (v !== right) wrong.add(v);
    }
    const options = shuffle([right, ...wrong]);
    return { t: 'tonepair', word: w, options, correct: options.indexOf(right), contrast: 'p' + right };
  }

  /** Einstufungstest: 32 Silben, alle vier Töne zur Wahl, beide Stimmen */
  baseline(n = 32) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const tone = (i % 4) + 1;
      const pool = this.bases.filter((b) => this.usable(b, [1, 2, 3, 4]));
      const base = rnd.pick(pool);
      out.push({ t: 'tone', base, tone, key: base + tone, options: [1, 2, 3, 4], word: i % 2 ? this.second.get(base + tone) || null : null, contrast: null, baseline: true });
    }
    return shuffle(out);
  }

  /** Minimalpaar der Laute: eine Silbe hören, aus zwei Schreibungen wählen */
  soundItem(pair) {
    const options = shuffle(pair);
    const right = rnd.pick(pair);
    return { t: 'sound', key: right, options, correct: options.indexOf(right) };
  }
}

/** 'ma3' → 'mǎ' (zur Anzeige) */
export function markKey(key) {
  const tone = Number(key.slice(-1));
  const base = key.slice(0, -1).replace(/v/g, 'ü');
  return tone === 5 ? base : Pinyin.mark(base, tone);
}
