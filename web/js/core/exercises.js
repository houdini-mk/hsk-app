// Aus Inhalten Übungsschritte bauen: Lektionen (Wörter, Grammatik, Dialog, Test) und Wiederholungskarten.
// Grundregel: erst zeigen, dann abfragen; Auswahlmöglichkeiten möglichst aus bereits Gelerntem.
import { shuffle, take, rnd } from '../util.js';
import { Pinyin, meaning } from '../data.js';
import { stage } from './fsrs.js';

const glossSet = (s) => new Set((s || '').toLowerCase().replace(/\([^)]*\)/g, ' ').split(/[,;/]/).map((x) => x.trim()).filter((x) => x.length > 1));
const overlap = (a, b) => [...glossSet(a)].some((g) => glossSet(b).has(g));

/** Zahl der Wörter eines Satzes ohne Satzzeichen */
const tokens = (s) => s.t.filter((x) => x[1]).length;
const shortest = (list) => list.filter((s) => tokens(s) >= 3 && tokens(s) <= 10).sort((a, b) => tokens(a) - tokens(b))[0];

export class Exercises {
  /** @param learned {words:Set} @param lang 'de' | 'en' */
  constructor(repo, path, learned, lang = 'de') {
    this.repo = repo; this.path = path; this.learned = learned; this.lang = lang;
  }

  word(id) { return this.repo.wordById.get(id); }
  m(w) { return meaning(w, this.lang); }

  /** n falsche Wörter: erst aus der Lektion/Gelerntem gleicher Wortart, dann Gelerntes, dann gleiche Stufe */
  distractors(w, n, extra = []) {
    const pool = (ids) => ids.map((i) => this.word(i)).filter(Boolean);
    const known = pool([...this.learned.words, ...extra]);
    const tiers = [known.filter((x) => x.pg === w.pg), known, this.repo.words.filter((x) => x.hsk === w.hsk && x.pg === w.pg), this.repo.words.filter((x) => x.hsk === w.hsk)];
    const out = [], used = new Set([w.hz]), usedGloss = [this.m(w)];
    for (const tier of tiers) {
      for (const c of shuffle(tier)) {
        if (out.length >= n) return out;
        if (used.has(c.hz) || usedGloss.some((g) => overlap(g, this.m(c)))) continue;
        used.add(c.hz); usedGloss.push(this.m(c)); out.push(c);
      }
    }
    return out;
  }

  options(correct, wrong) {
    const opts = shuffle([correct, ...wrong]);
    return { options: opts, correct: opts.indexOf(correct) };
  }

  // ---------------------------------------------------------------- einzelne Aufgaben
  meaningTask(w, prompt, card, extra) {
    const o = this.options(this.m(w), this.distractors(w, 3, extra).map((x) => this.m(x)));
    return { t: 'meaning', word: w, prompt, card, ...o };
  }
  reverseTask(w, card, extra) {
    const o = this.options(w, this.distractors(w, 3, extra));
    return { t: 'reverse', word: w, card, ...o };
  }
  toneTask(w, card) {
    const right = w.py;
    const variants = Pinyin.toneVariants(w.syl.length ? w.syl : [w.py], 3).filter((v) => v !== right);
    if (variants.length < 2) return null;
    const o = this.options(right, take(variants, 3));
    return { t: 'tonepick', word: w, card, ...o };
  }
  gapTask(w, sentence, card, extra) {
    if (!sentence) return null;
    const idx = sentence.t.findIndex((x) => x[0] === w.hz);
    if (idx < 0) return null;
    const o = this.options(w.hz, this.distractors(w, 3, extra).map((x) => x.hz));
    return { t: 'gap', sentence, gap: [idx], card, ...o };
  }
  buildTask(sentence, card) {
    const pieces = sentence.t.filter((x) => x[1] !== '').map((x) => x[0]);
    if (pieces.length < 3 || pieces.length > 12) return null;
    let sh = shuffle(pieces), guard = 0;
    while (sh.join('|') === pieces.join('|') && guard++ < 10) sh = shuffle(pieces);
    return { t: 'build', sentence, pieces: sh, solution: pieces, card };
  }
  comprehendTask(sentence, others, card) {
    const wrong = take(shuffle(others.filter((o) => o.de !== sentence.de)), 2).map((o) => o.de);
    if (wrong.length < 2) return null;
    const o = this.options(sentence.de, wrong);
    return { t: 'comprehend', sentence, card, ...o };
  }

  // ---------------------------------------------------------------- Lektionen
  /** @param content Inhalte der Stufe, @param opts {writeAll, learnedChars:Set} */
  wordsLesson(lesson, content, opts) {
    const words = lesson.words.map((i) => this.word(i)).filter(Boolean);
    const sentence = (w) => content.sentences[w.id];
    const ids = lesson.words;
    const steps = [];
    // 1. Kennenlernen, mit kurzem Abruf nach je zwei Wörtern
    words.forEach((w, i) => {
      steps.push({ t: 'teach', word: w, sentence: sentence(w) });
      if (i % 2 === 1) steps.push(this.meaningTask(words[i - 1], 'hz', `w:${words[i - 1].id}:u`, ids));
    });
    if (words.length % 2 === 1) steps.push(this.meaningTask(words[words.length - 1], 'hz', `w:${words[words.length - 1].id}:u`, ids));
    // 2. Zeichen und Bausteine der neuen Wörter
    const chars = this.path.newChars(ids, opts.learnedChars);
    const comps = [];
    for (const c of chars) for (const r of this.path.radicalsOf(c)) if (this.path.basicComponents.has(r.r) && !opts.knownRadicals.has(r.id) && !comps.some((x) => x.id === r.id)) comps.push(r);
    // Zeichen immer mit dem neuen Wort, aus dem sie stammen
    const wordOf = (c) => words.find((w) => w.hz.includes(c.c) && w.hz !== c.c);
    take(comps, 2).forEach((r) => {
      const c = chars.find((x) => this.path.radicalsOf(x).some((y) => y.id === r.id));
      steps.push({ t: 'radical', radical: r, inChar: c, inWord: c && words.find((w) => w.hz.includes(c.c)) });
    });
    take(chars, 4).forEach((c) => steps.push({ t: 'char', char: c, inWord: wordOf(c) }));
    const writing = take(chars.filter((c) => this.path.isWritingChar(c.c, opts.writeAll) && c.n > 0).sort((a, b) => a.n - b.n), 2);
    writing.forEach((c) => steps.push({ t: 'write', char: c, card: `c:${c.id}:w` }));
    // 3. Gemischtes Üben: Hören, Tonwahl, Deutsch → Chinesisch, Lücke
    const practice = [];
    for (const w of words) {
      const card = `w:${w.id}:u`;
      practice.push(this.meaningTask(w, 'audio', card, ids));
      practice.push(this.reverseTask(w, card, ids));
      const third = (rnd.bool() && this.toneTask(w, card)) || this.gapTask(w, sentence(w), card, ids) || this.toneTask(w, card);
      if (third) practice.push(third);
    }
    steps.push(...spread(practice));
    // zum Schluss ein kurzer Satz mit einem der neuen Wörter zum Nachsprechen
    const speak = shortest(words.map(sentence).filter(Boolean));
    if (speak) steps.push({ t: 'speak', sentence: speak });
    return steps;
  }

  grammarLesson(lesson, g) {
    const card = `g:${lesson.id}`;
    const steps = [{ t: 'examples', title: g.title, sentences: take(g.examples, 3) }, { t: 'rule', grammar: g }];
    const comp = take(shuffle(g.examples), 3).map((s) => this.comprehendTask(s, g.examples, card)).filter(Boolean);
    steps.push(...comp);
    const gaps = take(shuffle(g.examples.filter((s) => s.t.some((x) => x[2] === 1))), 3).map((s) => this.grammarGap(g, s, card)).filter(Boolean);
    steps.push(...take(gaps, 2));
    const builds = take(shuffle(g.examples), 5).map((s) => this.buildTask(s, card)).filter(Boolean);
    steps.push(...take(builds, 2));
    const last = gaps[2] || builds[2];
    if (last) steps.push(last);
    // zwei Beispielsätze laut nachsprechen
    take(shuffle(g.examples.filter((s) => tokens(s) <= 10)), 2).forEach((s) => steps.push({ t: 'speak', sentence: s }));
    return steps;
  }

  /**
   * Lücke nur für das Wort, zu dem die falschen Antworten geschrieben wurden (g.focus).
   * Zweiteilige Muster (z. B. 是…还是) brauchen auch zweiteilige falsche Antworten, sonst verrät die Form die Lösung.
   */
  grammarGap(g, s, card) {
    const marked = s.t.map((x, i) => (x[2] === 1 ? i : -1)).filter((i) => i >= 0);
    if (!marked.length) return null;
    const hz = (i) => s.t[i][0];
    const paired = g.dist.filter((d) => d.includes('…'));
    let idx, pool = g.dist.filter((d) => !d.includes('…'));
    const whole = marked.map(hz).join('…');
    if (marked.length > 1 && whole === g.focus && paired.length >= 2) { idx = marked; pool = paired; }
    else {
      const parts = (g.focus || '').split('…');
      const hit = marked.find((i) => parts.includes(hz(i)));
      if (hit === undefined) return null;
      idx = [hit];
    }
    const answer = idx.map(hz).join('…');
    const wrong = take(shuffle(pool.filter((d) => d !== answer && !marked.some((i) => hz(i) === d))), 3);
    if (wrong.length < 2) return null;
    const o = this.options(answer, wrong);
    return { t: 'gap', sentence: s, gap: idx, card, ...o };
  }

  dialogLesson(lesson, d) {
    const steps = [{ t: 'dialog', dialog: d }];
    for (const q of d.questions) {
      const o = this.options(q.a[0], q.a.slice(1));
      steps.push({ t: 'question', q: q.q, ...o });
    }
    const lines = d.lines.filter((l) => l.t.filter((x) => x[1]).length >= 2);
    const comp = lines.length >= 3 ? take(shuffle(lines), 2).map((l) => this.comprehendTask(l, d.lines, null)).filter(Boolean) : [];
    steps.push(...comp);
    take(shuffle(lines.filter((l) => tokens(l) <= 8)), 2).forEach((l) => steps.push({ t: 'speak', sentence: l }));
    return steps;
  }

  /** Kapiteltest: gemischt aus Wörtern, Sätzen, Grammatik. size = Zahl der Fragen */
  testLesson(chapter, content, size = 16) {
    const ids = chapter.words;
    const words = shuffle(ids.map((i) => this.word(i)).filter(Boolean));
    const grammar = chapter.lessons.filter((l) => l.type === 'grammar').map((l) => content.grammar[l.id]).filter(Boolean);
    const tasks = [];
    const nGrammar = Math.min(grammar.length * 2, Math.floor(size / 4));
    const gTasks = shuffle(grammar.flatMap((g) => g.examples.map((s) => this.grammarGap(g, s, null) || this.buildTask(s, null)).filter(Boolean)));
    tasks.push(...take(gTasks, nGrammar));
    const kinds = [(w) => this.meaningTask(w, 'hz', `w:${w.id}:u`, ids), (w) => this.meaningTask(w, 'audio', `w:${w.id}:u`, ids),
      (w) => this.reverseTask(w, `w:${w.id}:u`, ids), (w) => this.toneTask(w, `w:${w.id}:u`) || this.meaningTask(w, 'audio', `w:${w.id}:u`, ids)];
    let i = 0;
    for (const w of words) {
      if (tasks.length >= size) break;
      tasks.push(kinds[i++ % kinds.length](w));
    }
    const sentences = ids.map((id) => content.sentences[id]).filter(Boolean);
    for (const s of shuffle(sentences)) {
      if (tasks.length >= size) break;
      const t = this.comprehendTask(s, sentences, null);
      if (t) tasks.push(t);
    }
    return shuffle(tasks.filter(Boolean));
  }

  // ---------------------------------------------------------------- Wiederholung
  /** Aufgabe für eine fällige Karte. contentFor(wordId|lessonId) liefert die Stufeninhalte. */
  reviewTask(key, card, contentFor) {
    const [kind, id, dir] = key.split(':');
    if (kind === 'w') {
      const w = this.word(Number(id));
      if (!w) return null;
      const content = contentFor(w.id);
      const s = content?.sentences[w.id];
      if (dir === 'p') return (rnd.bool() && s && this.buildTask(s, key)) || this.reverseTask(w, key);
      const st = stage(card);
      const choices = st === 'learning' || st === 'new'
        ? [() => this.meaningTask(w, 'hz', key), () => this.meaningTask(w, 'audio', key), () => this.toneTask(w, key)]
        : [() => this.meaningTask(w, 'audio', key), () => this.toneTask(w, key), () => this.gapTask(w, s, key), () => this.meaningTask(w, 'hz', key)];
      for (const make of shuffle(choices)) { const t = make(); if (t) return t; }
      return this.meaningTask(w, 'hz', key);
    }
    if (kind === 'c') {
      const c = this.repo.charById.get(Number(id));
      return c ? { t: 'write', char: c, card: key, fromMemory: card && card.s >= 3 } : null;
    }
    if (kind === 'r') {
      const r = this.repo.radicalById.get(Number(id));
      if (!r) return null;
      const wrong = take(shuffle(this.repo.radicals.slice(0, 120).filter((x) => x.id !== r.id && !overlap(meaning(x, this.lang), meaning(r, this.lang)))), 3).map((x) => meaning(x, this.lang));
      return { t: 'radicalq', radical: r, card: key, ...this.options(meaning(r, this.lang), wrong) };
    }
    if (kind === 'g') {
      const g = contentFor(id)?.grammar[id];
      if (!g) return null;
      const s = rnd.pick(g.examples);
      return (rnd.bool() && this.grammarGap(g, s, key)) || this.buildTask(s, key) || this.grammarGap(g, s, key) || this.comprehendTask(s, g.examples, key);
    }
    return null;
  }
}

/** Aufgaben so mischen, dass dasselbe Wort nicht direkt hintereinander kommt */
export function spread(tasks) {
  const rest = shuffle(tasks), out = [];
  while (rest.length) {
    const last = out[out.length - 1];
    let i = rest.findIndex((t) => !last || (t.card ?? t) !== (last.card ?? last));
    if (i < 0) i = 0;
    out.push(rest.splice(i, 1)[0]);
  }
  return out;
}
