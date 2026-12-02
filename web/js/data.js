// Daten laden und das Repository aufbauen (Port von Repository.kt, Models.kt, Pinyin.kt).
import { uniq } from './util.js';

// ---------------------------------------------------------------- Pinyin
const MARKED = {
  a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', ü: 'ǖǘǚǜ',
  A: 'ĀÁǍÀ', E: 'ĒÉĚÈ', O: 'ŌÓǑÒ',
};
const MARKS = {};
for (const [base, marked] of Object.entries(MARKED)) [...marked].forEach((c, i) => { MARKS[c] = [base, i + 1]; });

export const Pinyin = {
  /** "nǐ" → ["ni", 3]; neutraler Ton = 5 */
  split(syl) {
    let tone = 5, base = '';
    for (const c of syl) {
      const m = MARKS[c];
      if (m) { base += m[0]; tone = m[1]; } else base += c;
    }
    return [base, tone];
  },
  toneOf: (syl) => Pinyin.split(syl)[1],
  mark(base, tone) {
    if (tone < 1 || tone > 4) return base;
    const lower = base.toLowerCase();
    let idx;
    if (lower.includes('a')) idx = lower.indexOf('a');
    else if (lower.includes('e')) idx = lower.indexOf('e');
    else if (lower.includes('ou')) idx = lower.indexOf('o');
    else { idx = -1; for (let i = lower.length - 1; i >= 0; i--) if ('aeiouü'.includes(lower[i])) { idx = i; break; } }
    if (idx < 0) return base;
    const c = base[idx];
    const marked = MARKED[c] || MARKED[c.toLowerCase()];
    if (!marked) return base;
    return base.slice(0, idx) + marked[tone - 1] + base.slice(idx + 1);
  },
  canCarryTone: (syl) => [...Pinyin.split(syl)[0].toLowerCase()].some((c) => 'aeiouü'.includes(c)),
  join: (syls) => syls.join(''),
  /** count Varianten mit anderen Tönen */
  toneVariants(syls, count) {
    const original = Pinyin.join(syls);
    const toneable = syls.map((s, i) => i).filter((i) => Pinyin.canCarryTone(syls[i]));
    if (!toneable.length) return [];
    const result = new Set();
    let guard = 0;
    while (result.size < count && guard++ < 200) {
      const changed = syls.slice();
      const howMany = toneable.length >= 2 && Math.floor(Math.random() * 3) === 0 ? 2 : 1;
      const order = toneable.slice().sort(() => Math.random() - 0.5).slice(0, howMany);
      for (const i of order) {
        const [base, tone] = Pinyin.split(changed[i]);
        const options = [1, 2, 3, 4].filter((t) => t !== tone);
        changed[i] = Pinyin.mark(base, options[Math.floor(Math.random() * options.length)]);
      }
      const v = Pinyin.join(changed);
      if (v !== original) result.add(v);
    }
    return [...result];
  },
};

// ---------------------------------------------------------------- Modelle
export const LEVEL_SIZE = 20;
export const RADICAL_ID_BASE = 300000;
export const RADICAL_STAGE = 'R';

/** Modi: key = Kürzel im Speicher (wie in der Android-App) */
export const MODES = {
  WORDS: { id: 'WORDS', key: 'w', language: true, hasMarathon: true },
  TONES: { id: 'TONES', key: 't', language: true, hasMarathon: true },
  CHARS: { id: 'CHARS', key: 'z', language: false, hasMarathon: true },
  RADICALS: { id: 'RADICALS', key: 'r', language: false, hasMarathon: false },
  WRITE: { id: 'WRITE', key: 's', language: false, hasMarathon: false },
};
export const MODE_LIST = Object.values(MODES);

export function stagesOf(mode) {
  const hsk = [1, 2, 3, 4, 5, 6];
  if (mode === 'WORDS' || mode === 'TONES') return hsk.map((n) => 'HSK' + n);
  if (mode === 'CHARS' || mode === 'WRITE') return hsk.map((n) => 'Z' + n);
  return [RADICAL_STAGE];
}

export const hskOf = (stage) => parseInt(stage.replace(/\D/g, ''), 10) || 0;
export const levelKey = (stage, level) => `${stage}:${level}`;
export const slotKey = (mode, hard) => MODES[mode].key + (hard ? '_d' : '_l');

const PUNCT = '。，、？！：；“”‘’（）—…《》,.?!:;"\'()-';
export const isPunct = (s) => [...s].every((c) => PUNCT.includes(c));

/** Gemeinsame Sicht auf Wörter, Zeichen und Bausteine */
function decorate(it, kind, lang) { return it; }

export class Repository {
  constructor(words, chars, radicals, course) {
    this.words = words.slice().sort((a, b) => a.id - b.id).map((w) => ({ ...w, kind: 'word' }));
    this.chars = chars.slice().sort((a, b) => a.id - b.id).map((c) => ({ ...c, kind: 'char', hz: c.c }));
    this.radicals = radicals.map((r, i) => ({
      ...r, kind: 'radical', hz: r.r, id: RADICAL_ID_BASE + i + 1, stage: RADICAL_STAGE, level: Math.floor(i / LEVEL_SIZE) + 1,
    }));
    this.wordById = new Map(this.words.map((w) => [w.id, w]));
    this.charById = new Map(this.chars.map((c) => [c.id, c]));
    this.charByC = new Map(this.chars.map((c) => [c.c, c]));
    this.radicalById = new Map(this.radicals.map((r) => [r.id, r]));
    this.radicalByR = new Map(this.radicals.map((r) => [r.r, r]));
    // Wort zu einer Schreibung: niedrigste Stufe zuerst
    this.wordByHz = new Map();
    for (const w of this.words) {
      const cur = this.wordByHz.get(w.hz);
      if (!cur || w.hsk < cur.hsk) this.wordByHz.set(w.hz, w);
    }
    // Töne: nur Wörter mit sauberer Silbenzerlegung
    this.tonesWords = this.words.filter((w) => w.syl && w.syl.length && w.syl.length === [...w.hz].filter((c) => c.codePointAt(0) > 0x2e80).length);
    this._levels = {};
    // Kurs
    this.course = buildCourse(course);
  }

  item(id) { return this.wordById.get(id) || this.charById.get(id) || this.radicalById.get(id) || null; }

  itemsOf(mode) {
    switch (mode) {
      case 'WORDS': return this.words;
      case 'TONES': return this.tonesWords;
      case 'CHARS': case 'WRITE': return this.chars;
      default: return this.radicals;
    }
  }

  _lv(mode) {
    if (this._levels[mode]) return this._levels[mode];
    const out = {};
    if (mode === 'TONES') {
      const by = groupBy(this.tonesWords, (w) => w.stage);
      for (const [st, ws] of Object.entries(by)) {
        const sorted = ws.slice().sort((a, b) => a.id - b.id);
        out[st] = {};
        for (let i = 0; i < sorted.length; i += LEVEL_SIZE) out[st][i / LEVEL_SIZE + 1] = sorted.slice(i, i + LEVEL_SIZE);
      }
    } else {
      const by = groupBy(this.itemsOf(mode), (w) => w.stage);
      for (const [st, ws] of Object.entries(by)) {
        const byLevel = groupBy(ws, (w) => w.level);
        out[st] = {};
        for (const [lv, arr] of Object.entries(byLevel)) out[st][lv] = arr.slice().sort((a, b) => a.id - b.id);
      }
    }
    return (this._levels[mode] = out);
  }

  levelCount(mode, stage) { return Object.keys(this._lv(mode)[stage] || {}).length; }
  levelItems(mode, stage, level) { return (this._lv(mode)[stage] || {})[level] || []; }
  stageItems(mode, stage) { return Object.values(this._lv(mode)[stage] || {}).flat(); }

  reviewPool(mode, stage, level) {
    const stages = stagesOf(mode);
    const si = stages.indexOf(stage);
    const out = [];
    for (let i = 0; i < stages.length; i++) {
      if (i > si) break;
      const n = this.levelCount(mode, stages[i]);
      for (let l = 1; l <= n; l++) {
        if (i === si && l >= level) break;
        out.push(...this.levelItems(mode, stages[i], l));
      }
    }
    return out;
  }

  nextLevel(mode, stage, level) {
    if (level < this.levelCount(mode, stage)) return [stage, level + 1];
    const stages = stagesOf(mode);
    const i = stages.indexOf(stage);
    return i >= 0 && i < stages.length - 1 ? [stages[i + 1], 1] : null;
  }

  wordsWithChar(c, limit = 8) {
    return this.words.filter((w) => w.hz.includes(c)).sort((a, b) => (a.hsk * 100000 + [...a.hz].length * 10000 + a.id) - (b.hsk * 100000 + [...b.hz].length * 10000 + b.id)).slice(0, limit);
  }

  plainReading(ch) {
    const c = this.charByC.get(ch);
    const r = c && c.py && c.py[0];
    return r ? Pinyin.split(r)[0] : null;
  }
}

export function groupBy(arr, f) {
  const o = {};
  for (const x of arr) (o[f(x)] ||= []).push(x);
  return o;
}

// ---------------------------------------------------------------- Meaning / Anzeige
export const meaning = (it, lang) => {
  if (it.kind === 'radical') return (lang === 'de' ? it.de : it.en) || it.de;
  const a = lang === 'de' ? it.de : it.en;
  return a || it.en || it.de || '';
};
export const pinyinOf = (it) => (it.kind === 'word' ? it.py : it.kind === 'char' ? (it.py || []).join(' / ') : it.name || '');
export const tradOf = (it) => (it.kind === 'word' ? it.tr || '' : '');
export const posText = (w, lang) => (lang === 'de' ? w.pos : w.posEn) || '';

/** Zerlegung aus der Beschreibungssequenz (ohne Strukturzeichen) */
const IDS = new Set('⿰⿱⿲⿳⿴⿵⿶⿷⿸⿹⿺⿻？'.split(''));
export const componentsOf = (ch) => [...(ch.dec || '')].filter((c) => c.trim() && !IDS.has(c));

// ---------------------------------------------------------------- Kurs
function sentence(t, de = '', focus = -1) {
  const toks = t.map(([hz, py]) => ({ hz, py: py || '', punct: isPunct(hz) }));
  return { toks, de, focus, text: toks.map((x) => x.hz).join(''), words: toks.filter((x) => !x.punct),
    get pinyin() {
      let s = '';
      for (const t of toks) {
        if (t.punct) s += t.hz.replace('。', '.').replace('，', ',').replace('？', '?').replace('！', '!').replace('、', ',').replace('：', ':');
        else { if (s && !s.endsWith(' ')) s += ' '; s += t.py || t.hz; }
      }
      return s.trim();
    } };
}

function buildCourse(raw) {
  const grammar = raw.grammar.map((g) => ({ id: g.id, hsk: g.hsk, title: g.title, pattern: g.pattern, text: g.text, dist: g.dist,
    examples: g.ex.map((e) => sentence(e.t, e.de, e.f)) }));
  const chapters = raw.chapters.map((c) => ({
    id: c.id, hsk: c.hsk, title: c.title, desc: c.desc,
    lessons: c.lessons.map((l, i) => ({
      id: l.id, chapterId: c.id, index: i + 1, title: l.title, hsk: c.hsk, wordIds: l.words, grammarIds: l.grammar, tip: l.tip,
      dialog: l.dialog.map((d) => ({ speaker: d.s, name: l.names[d.s] ? { hz: l.names[d.s][0], py: l.names[d.s][1] || '' } : null, sentence: sentence(d.t, d.de) })),
      questions: l.qs.map((q) => ({ q: q.q, answers: q.a })),
    })),
  }));
  const lessons = chapters.flatMap((c) => c.lessons);
  return {
    grammar, chapters, lessons,
    grammarById: new Map(grammar.map((g) => [g.id, g])),
    lessonById: new Map(lessons.map((l) => [l.id, l])),
    chapterById: new Map(chapters.map((c) => [c.id, c])),
    nextLesson: (done) => lessons.find((l) => !done.has(l.id)) || null,
    lessonAfter: (id) => lessons[lessons.findIndex((l) => l.id === id) + 1] || null,
    lessonForGrammar: (gid) => lessons.find((l) => l.grammarIds.includes(gid)) || null,
  };
}

// ---------------------------------------------------------------- Laden
export async function loadRepository(base = 'data/') {
  // bis zu 3 Versuche: kurze Netzfehler (z. B. beim Start über WLAN) sollen das Laden nicht abbrechen
  const get = async (f) => {
    let err;
    for (let i = 0; i < 3; i++) {
      try { const r = await fetch(base + f); if (!r.ok) throw new Error(f + ' ' + r.status); return await r.json(); }
      catch (e) { err = e; await new Promise((ok) => setTimeout(ok, 250 * (i + 1))); }
    }
    throw err;
  };
  const [w, c, r, course] = await Promise.all([get('words.json'), get('chars.json'), get('radicals.json'), get('course.json')]);
  return new Repository(w, c, r, course);
}

const strokeCache = new Map();
export async function loadStrokes(ch, base = 'data/strokes/') {
  if (strokeCache.has(ch)) return strokeCache.get(ch);
  const code = ch.codePointAt(0).toString(16);
  try {
    const d = await fetch(`${base}${code}.json`).then((r) => r.json());
    // Zeichenraum 1024, y nach unten (Quelldaten: y nach oben, Grundlinie 900)
    const res = { paths: d.s, medians: d.m.map((m) => m.map(([x, y]) => ({ x, y: 900 - y }))), count: d.m.length };
    strokeCache.set(ch, res);
    return res;
  } catch { return null; }
}

export { uniq };
