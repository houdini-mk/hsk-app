// Kurs-Logik: Schritte, Lektionsaufbau, Ablauf, Wiederholung (SRS), Sprachvergleich.
// Port von LessonBuilder.kt, LessonRun.kt, Srs.kt, SpeechMatch.kt.
import { shuffle, take, rnd } from './util.js';
import { QT, QuestionFactory } from './questions.js';
import { introduced } from './learned.js';

// ---------------------------------------------------------------- Schritte
// Schrittarten: intro, choice, match, dialog, comp, tip, gap, order, listen, speak
export const isScored = (s) => ['choice', 'match', 'comp', 'gap', 'order', 'listen', 'charwrite'].includes(s.t);
const MAX_NEW_CHARS = 5, MAX_QUIZ_CHARS = 4, MAX_NEW_RADICALS = 2, MAX_WRITE_CHARS = 2;

const TIME_WORDS = new Set(['今天', '明天', '昨天', '现在', '早上', '上午', '中午', '下午', '晚上', '今年', '明年', '去年',
  '每天', '周末', '以前', '以后', '小时候', '后天', '前天']);

export const OrderCheck = {
  isCorrect(answer, solution) {
    if (answer.join('|') === solution.join('|')) return true;
    if (answer.join('') === solution.join('')) return true;
    if (solution.length >= 2 && answer.length === solution.length) {
      const swapped = [solution[1], solution[0], ...solution.slice(2)];
      if ((TIME_WORDS.has(solution[0]) || TIME_WORDS.has(solution[1])) && answer.join('|') === swapped.join('|')) return true;
    }
    return false;
  },
};

export class LessonBuilder {
  constructor(repo) { this.repo = repo; this.course = repo.course; this.factory = new QuestionFactory(repo); }

  orderable(s) {
    const w = s.words;
    return w.length >= 3 && w.length <= 9 && !s.toks.some((t) => ['“', '”', '—'].includes(t.hz)) && new Set(w.map((x) => x.hz)).size === w.length;
  }

  order(s, srsKey = null) {
    const pieces = s.words.map((x) => x.hz);
    let sh = shuffle(pieces), guard = 0;
    while (sh.join('|') === pieces.join('|') && guard++ < 10) sh = shuffle(pieces);
    return { t: 'order', sentence: s, pieces: sh, solution: pieces, srsKey };
  }

  gap(g, s) {
    if (s.focus < 0) return null;
    const answer = s.toks[s.focus].hz;
    const pool = take(shuffle(g.dist.filter((d) => d !== answer)), 3);
    if (pool.length < 3) return null;
    const options = shuffle([...pool, answer]);
    return { t: 'gap', sentence: s, options, correct: options.indexOf(answer), srsKey: 'g:' + g.id };
  }

  lesson(lesson, lang) {
    const repo = this.repo, steps = [];
    const words = lesson.wordIds.map((id) => repo.wordById.get(id)).filter(Boolean);
    words.forEach((w) => steps.push({ t: 'intro', word: w }));
    shuffle(words).forEach((w) => steps.push({ t: 'choice', question: this.factory.build(w, QT.HZ_TO_MEANING, lang), srsKey: 'w:' + w.id }));
    if (words.length >= 3) steps.push({ t: 'match', words: take(shuffle(words), Math.min(5, words.length)) });

    // 1b. Schriftzeichen und Bausteine dieser Lektion mitlernen
    steps.push(...this.charBlock(lesson, lang));

    if (lesson.dialog.length) steps.push({ t: 'dialog', lesson });
    lesson.questions.forEach((q) => {
      const opts = shuffle(q.answers);
      steps.push({ t: 'comp', q: q.q, options: opts, correct: opts.indexOf(q.answers[0]) });
    });

    const grammars = lesson.grammarIds.map((id) => this.course.grammarById.get(id)).filter(Boolean);
    grammars.forEach((g) => steps.push({ t: 'tip', grammar: g }));
    const gapPool = shuffle(grammars.flatMap((g) => g.examples.map((e) => this.gap(g, e)).filter(Boolean)));
    steps.push(...take(gapPool, grammars.length > 1 ? 4 : 3));

    const dialogOrder = take(shuffle(lesson.dialog.map((d) => d.sentence).filter((s) => this.orderable(s))), 2).map((s) => this.order(s));
    const grammarOrder = take(shuffle(grammars.flatMap((g) => g.examples.filter((s) => this.orderable(s)).map((s) => [g, s]))), 2)
      .map(([g, s]) => this.order(s, 'g:' + g.id));
    steps.push(...dialogOrder, ...grammarOrder);

    const lines = lesson.dialog.map((d) => d.sentence);
    if (lines.length >= 4) {
      take(shuffle(lines.filter((s) => s.words.length >= 2)), 2).forEach((s) => {
        const others = take(shuffle(lines.filter((l) => l.de !== s.de)), 3).map((l) => l.de);
        const opts = shuffle([...others, s.de]);
        steps.push({ t: 'listen', sentence: s, options: opts, correct: opts.indexOf(s.de) });
      });
    }

    take(shuffle(words), 2).forEach((w) => steps.push({ t: 'choice', question: this.factory.build(w, QT.AUDIO_TO_MEANING, lang), srsKey: 'w:' + w.id }));

    const sp = shuffle(lines.filter((s) => s.words.length >= 2 && s.words.length <= 7))[0];
    if (sp) steps.push({ t: 'speak', sentence: sp });
    return steps;
  }

  /** Neue Zeichen/Bausteine der Lektion: vorstellen, abfragen, ein paar schreiben. */
  charBlock(lesson, lang) {
    const info = introduced(this.repo).get(lesson.id);
    if (!info) return [];
    const chars = take(info.chars, MAX_NEW_CHARS);
    const radicals = take(info.radicals, MAX_NEW_RADICALS);
    const steps = [];
    chars.forEach((c) => steps.push({ t: 'charintro', char: c }));
    radicals.forEach((r) => steps.push({ t: 'charintro', char: r }));
    take(shuffle(chars), MAX_QUIZ_CHARS).forEach((c, i) => steps.push({ t: 'choice',
      question: this.factory.build(c, i % 2 ? QT.MEANING_TO_HZ : QT.HZ_TO_MEANING, lang), srsKey: 'c:' + c.id }));
    radicals.forEach((r) => steps.push({ t: 'choice', question: this.factory.build(r, QT.HZ_TO_MEANING, lang), srsKey: 'c:' + r.id }));
    // Schreiben: die einfachsten neuen Zeichen zuerst
    take(chars.filter((c) => c.n > 0 && c.n <= 14).sort((a, b) => a.n - b.n), MAX_WRITE_CHARS)
      .forEach((c) => steps.push({ t: 'charwrite', char: c, srsKey: 'c:' + c.id }));
    return steps;
  }

  /** Alle Einträge einer Lektion, die in die Wiederholung gehören (Wörter, Grammatik, Zeichen, Bausteine) */
  lessonKeys(lesson) {
    const info = introduced(this.repo).get(lesson.id) || { chars: [], radicals: [] };
    return [...lesson.wordIds.map((x) => 'w:' + x), ...lesson.grammarIds.map((x) => 'g:' + x),
      ...take(info.chars, MAX_NEW_CHARS).map((c) => 'c:' + c.id), ...take(info.radicals, MAX_NEW_RADICALS).map((r) => 'c:' + r.id)];
  }

  grammarPractice(g) {
    const steps = [{ t: 'tip', grammar: g }];
    steps.push(...shuffle(g.examples.map((e) => this.gap(g, e)).filter(Boolean)));
    steps.push(...shuffle(g.examples.filter((s) => this.orderable(s))).map((s) => this.order(s, 'g:' + g.id)));
    const sp = shuffle(g.examples.filter((s) => s.words.length >= 2 && s.words.length <= 7))[0];
    if (sp) steps.push({ t: 'speak', sentence: sp });
    return steps;
  }

  review(keys, lang) {
    const out = [];
    for (const key of keys) {
      if (key.startsWith('w:')) {
        const w = this.repo.wordById.get(parseInt(key.slice(2), 10));
        if (!w) continue;
        const type = rnd.pick([QT.HZ_TO_MEANING, QT.MEANING_TO_HZ, QT.AUDIO_TO_MEANING]);
        out.push({ t: 'choice', question: this.factory.build(w, type, lang), srsKey: key });
      } else if (key.startsWith('c:')) {
        const item = this.repo.item(parseInt(key.slice(2), 10));
        if (!item) continue;
        out.push({ t: 'choice', question: this.factory.build(item, rnd.bool() ? QT.HZ_TO_MEANING : QT.MEANING_TO_HZ, lang), srsKey: key });
      } else if (key.startsWith('g:')) {
        const g = this.course.grammarById.get(key.slice(2));
        if (!g) continue;
        const s = rnd.pick(g.examples);
        out.push(rnd.bool() && this.orderable(s) ? this.order(s, key) : (this.gap(g, s) || this.order(s, key)));
      }
    }
    return out;
  }
}

// ---------------------------------------------------------------- Ablauf
export class LessonRun {
  constructor(steps) {
    this.queue = steps.slice(); this.index = 0; this.firstTryCorrect = 0; this.firstTryTotal = 0;
    this.srsResults = new Map(); this.repeated = new Set(); this.originalCount = steps.length;
  }
  get current() { return this.queue[this.index] || null; }
  get finished() { return this.index >= this.queue.length; }
  get progress() { return this.queue.length ? this.index / this.queue.length : 1; }
  get accuracy() { return this.firstTryTotal === 0 ? 100 : Math.floor((this.firstTryCorrect * 100) / this.firstTryTotal); }

  answer(correct) {
    const step = this.current;
    if (!step || !isScored(step)) return;
    const first = this.index < this.originalCount;
    if (first) {
      this.firstTryTotal++;
      if (correct) this.firstTryCorrect++;
      if (step.srsKey) this.srsResults.set(step.srsKey, (this.srsResults.get(step.srsKey) ?? true) && correct);
    }
    if (!correct && first && !this.repeated.has(this.index)) { this.repeated.add(this.index); this.queue.push(step); }
  }
  next() { if (!this.finished) this.index++; }
}

// ---------------------------------------------------------------- Wiederholung (Leitner)
export const Srs = {
  INTERVALS: [0, 1, 3, 7, 14, 30, 60, 120],
  MAX_BOX: 7,
  SESSION_SIZE: 20,
  learned: (key, today) => ({ key, box: 1, due: today + 1 }),
  answer(item, correct, today) {
    if (correct) { const box = Math.min(item.box + 1, 7); return { key: item.key, box, due: today + Srs.INTERVALS[box] }; }
    return { key: item.key, box: 1, due: today + 1 };
  },
  due: (items, today) => items.filter((i) => i.due <= today).sort((a, b) => a.due - b.due || a.box - b.box),
};

// ---------------------------------------------------------------- Sprechen
const cjk = (s) => [...s].filter((c) => { const n = c.codePointAt(0); return n >= 0x3400 && n <= 0x9fff; });
function lcs(a, b) {
  if (!a.length || !b.length) return 0;
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  return dp[a.length][b.length];
}
export const SpeechMatch = {
  GOOD: 0.75,
  score(target, heard, reading) {
    const t = cjk(target), h = cjk(heard);
    if (!t.length) return 0;
    const byChar = lcs(t, h) / t.length;
    const rd = (c) => reading(c) || c;
    const byPy = lcs(t.map(rd), h.map(rd)) / t.length;
    return Math.max(byChar, byPy);
  },
};
