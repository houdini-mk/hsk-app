// Fragen, Lernsitzung (Level) und Marathon – Port von Questions.kt, LearningSession.kt, MarathonEngine.kt.
import { shuffle, take, rnd } from './util.js';
import { Pinyin, meaning, pinyinOf, groupBy } from './data.js';

export const QT = {
  HZ_TO_MEANING: 'HZ_TO_MEANING',
  MEANING_TO_HZ: 'MEANING_TO_HZ',
  AUDIO_TO_MEANING: 'AUDIO_TO_MEANING',
  HZ_AUDIO_TO_PINYIN: 'HZ_AUDIO_TO_PINYIN',
  AUDIO_TO_PINYIN: 'AUDIO_TO_PINYIN',
  HZ_TO_PINYIN: 'HZ_TO_PINYIN',
};
export const audioOnly = (t) => t === QT.AUDIO_TO_MEANING || t === QT.AUDIO_TO_PINYIN;
export const autoSpeak = (t) => audioOnly(t) || t === QT.HZ_AUDIO_TO_PINYIN;
export const hanziOptions = (t) => t === QT.MEANING_TO_HZ;
export const pinyinOptions = (t) => t === QT.HZ_AUDIO_TO_PINYIN || t === QT.AUDIO_TO_PINYIN || t === QT.HZ_TO_PINYIN;

/** Fragetypen je Modus; hard = schwerer Modus */
export function typesFor(mode, hard) {
  switch (mode) {
    case 'WORDS': return hard ? [QT.HZ_TO_MEANING, QT.MEANING_TO_HZ, QT.AUDIO_TO_MEANING] : [QT.HZ_TO_MEANING];
    case 'TONES': return hard ? [QT.AUDIO_TO_PINYIN] : [QT.HZ_AUDIO_TO_PINYIN];
    case 'CHARS': return hard ? [QT.HZ_TO_MEANING, QT.MEANING_TO_HZ, QT.HZ_TO_PINYIN] : [QT.HZ_TO_MEANING];
    case 'RADICALS': return hard ? [QT.HZ_TO_MEANING, QT.MEANING_TO_HZ] : [QT.HZ_TO_MEANING];
    default: return [];
  }
}

const norm = (s) => s.trim().toLowerCase();
function glosses(s) {
  return new Set(s.replace(/\([^)]*\)/g, ' ').split(/[,;/]/)
    .map((x) => norm(x).replace(/^[!?.… ]+|[!?.… ]+$/g, '')).filter((x) => x.length > 1));
}

export class QuestionFactory {
  constructor(repo) {
    this.repo = repo;
    this.wordsByStagePg = groupBy(repo.words, (w) => w.stage + '|' + w.pg);
    this.wordsByPg = groupBy(repo.words, (w) => w.pg);
    this.wordsByLen = groupBy(repo.words, (w) => [...w.hz].length);
    this.charsByStage = groupBy(repo.chars, (c) => c.stage);
  }

  build(item, type, lang) {
    switch (type) {
      case QT.HZ_AUDIO_TO_PINYIN: case QT.AUDIO_TO_PINYIN: return this.tones(item, type);
      case QT.HZ_TO_PINYIN: return this.reading(item);
      case QT.MEANING_TO_HZ: return this.pick(item, type, lang, (i) => ({ text: i.hz, sub: i.kind === 'radical' ? '' : pinyinOf(i) }));
      default: return this.pick(item, type, lang, (i) => ({ text: meaning(i, lang), sub: '' }));
    }
  }

  tiers(item, type) {
    const r = this.repo;
    if (item.kind === 'word') {
      const len = [...item.hz].length;
      if (type === QT.MEANING_TO_HZ) {
        const same = this.wordsByLen[len] || [];
        return [same.filter((w) => w.pg === item.pg && w.stage === item.stage), same.filter((w) => w.pg === item.pg), same, r.words];
      }
      return [this.wordsByStagePg[item.stage + '|' + item.pg] || [], this.wordsByPg[item.pg] || [], r.words];
    }
    if (item.kind === 'char') {
      return [(item.sim || []).map((id) => r.charById.get(id)).filter(Boolean), this.charsByStage[item.stage] || [], r.chars];
    }
    return [r.radicals];
  }

  pick(item, type, lang, opt) {
    const own = opt(item);
    const ownGl = glosses(meaning(item, lang));
    const used = new Set([norm(own.text)]);
    const picked = [];
    this.tiers(item, type).forEach((tier, ti) => {
      if (picked.length >= 3) return;
      const isSim = item.kind === 'char' && ti === 0;
      const limit = isSim ? 2 : 3;
      let from = 0;
      for (const c of isSim ? shuffle(take(tier, 5)) : shuffle(tier)) {
        if (picked.length >= 3 || from >= limit) break;
        if (c.id === item.id) continue;
        const o = opt(c);
        const n = norm(o.text);
        if (!n || used.has(n) || c.hz === item.hz) continue;
        if ([...glosses(meaning(c, lang))].some((g) => ownGl.has(g))) continue;
        used.add(n); picked.push(o); from++;
      }
    });
    const options = shuffle([...picked, own]);
    return { item, type, options, correct: options.indexOf(own) };
  }

  tones(w, type) {
    const correct = Pinyin.join(w.syl);
    const variants = Pinyin.toneVariants(w.syl, 3);
    if (variants.length < 3) {
      for (const o of shuffle(this.wordsByLen[[...w.hz].length] || [])) {
        if (variants.length >= 3) break;
        const p = Pinyin.join(o.syl || []);
        if (p && p !== correct && !variants.includes(p)) variants.push(p);
      }
    }
    const own = { text: correct, sub: '' };
    const options = shuffle([...take(variants, 3).map((t) => ({ text: t, sub: '' })), own]);
    return { item: w, type, options, correct: options.indexOf(own) };
  }

  reading(item) {
    const reading = item.kind === 'char' ? (item.py[0] || pinyinOf(item)) : pinyinOf(item);
    const pool = [...Pinyin.toneVariants([reading], 2)];
    if (item.kind === 'char') {
      for (const id of shuffle(item.sim || [])) {
        const r = (this.repo.charById.get(id) || {}).py?.[0];
        if (r && pool.length < 3 && r !== reading && !pool.includes(r)) pool.push(r);
      }
    }
    for (const o of shuffle(this.repo.chars)) {
      if (pool.length >= 3) break;
      const r = o.py[0];
      if (r && r !== reading && !pool.includes(r)) pool.push(r);
    }
    const own = { text: reading, sub: '' };
    const options = shuffle([...take(pool, 3).map((t) => ({ text: t, sub: '' })), own]);
    return { item, type: QT.HZ_TO_PINYIN, options, correct: options.indexOf(own) };
  }
}

// ---------------------------------------------------------------- Level-Sitzung
export class LearningSession {
  static BASE_REVIEW = 5;
  static EXTRA_PER_ERROR = 5;
  static MAX_ERRORS = 3;

  constructor(levelItems, reviewPool, types, build) {
    this.levelItems = levelItems; this.reviewPool = reviewPool; this.types = types; this.build = build;
    this.queue = []; this.index = 0; this.errors = 0; this.status = 'IN_PROGRESS';
    this.answered = false; this.selected = -1; this.wrongItems = [];
    this.used = new Set();
    const base = shuffle([...levelItems, ...this.pickReview(LearningSession.BASE_REVIEW)]);
    const typeList = shuffle(base.map((_, i) => types[i % types.length]));
    base.forEach((it, i) => this.queue.push(build(it, typeList[i])));
    base.forEach((it) => this.used.add(it.id));
  }
  get current() { return this.queue[this.index]; }
  get total() { return this.queue.length; }
  get doomed() { return this.errors >= LearningSession.MAX_ERRORS; }

  answer(i) {
    if (this.status !== 'IN_PROGRESS' || this.answered) return false;
    this.answered = true; this.selected = i;
    const q = this.current;
    const ok = i === q.correct;
    if (!ok) {
      this.errors++;
      if (!this.wrongItems.some((x) => x.id === q.item.id)) this.wrongItems.push(q.item);
      if (this.errors < LearningSession.MAX_ERRORS) {
        for (const it of this.pickReview(LearningSession.EXTRA_PER_ERROR)) { this.queue.push(this.build(it, rnd.pick(this.types))); this.used.add(it.id); }
      }
    }
    return ok;
  }
  next() {
    if (this.status !== 'IN_PROGRESS' || !this.answered) return;
    this.answered = false; this.selected = -1;
    if (this.index + 1 >= this.queue.length) this.status = this.errors >= LearningSession.MAX_ERRORS ? 'FAILED' : 'PASSED';
    else this.index++;
  }
  pickReview(n) {
    const res = [];
    res.push(...take(shuffle(this.reviewPool.filter((x) => !this.used.has(x.id))), n));
    if (res.length < n && this.reviewPool.length) {
      const chosen = new Set(res.map((x) => x.id));
      res.push(...take(shuffle(this.reviewPool.filter((x) => !chosen.has(x.id))), n - res.length));
      while (res.length < n) res.push(rnd.pick(this.reviewPool));
    }
    while (res.length < n) res.push(...take(shuffle(this.levelItems), n - res.length));
    return res;
  }
}

// ---------------------------------------------------------------- Marathon
export const Marathon = {
  start(stages, ids) {
    const order = shuffle(ids);
    return { stages, order, pos: 0, wrong: [], round: 1, total: order.length, firstRoundErrors: 0 };
  },
  finished: (s) => s.pos >= s.order.length && s.wrong.length === 0,
  currentId: (s) => (s.pos < s.order.length ? s.order[s.pos] : null),
  answer(s, correct) {
    const id = Marathon.currentId(s);
    if (id === null) return s;
    const wrong = correct ? s.wrong : [...s.wrong, id];
    const firstErr = s.firstRoundErrors + (!correct && s.round === 1 ? 1 : 0);
    const nextPos = s.pos + 1;
    if (nextPos < s.order.length) return { ...s, pos: nextPos, wrong, firstRoundErrors: firstErr };
    if (!wrong.length) return { ...s, pos: nextPos, wrong: [], firstRoundErrors: firstErr };
    return { ...s, order: shuffle(wrong), pos: 0, wrong: [], round: s.round + 1, firstRoundErrors: firstErr };
  },
};
