// Abläufe zusammensetzen (Lektion, Kapiteltest, Wiederholung, Tagestraining) und Ergebnisse verbuchen.
import { pathStore } from './state.js';
import { Rating, review as fsrsReview } from './fsrs.js';
import { Exercises, spread } from './exercises.js';
import { shuffle, take } from '../util.js';

export const PASS = 0.8;

export class Flow {
  constructor(repo, path, lang, settings, toneDrill) {
    this.repo = repo; this.path = path; this.settings = settings; this.lang = lang; this.tones = toneDrill;
  }

  exercises() {
    return new Exercises(this.repo, this.path, this.path.learned(pathStore.state), this.lang);
  }

  // ---------------------------------------------------------------- Lektionen
  async lessonSteps(lessonId) {
    const info = this.path.lessonById.get(lessonId);
    if (info.type === 'intro') return [...this.introSteps(lessonId), { t: 'lessonEnd', lesson: info }];
    const content = await this.path.level(info.level);
    const ex = this.exercises();
    const learned = ex.learned;
    let steps = [];
    if (info.type === 'words') {
      steps = ex.wordsLesson(info, content, { learnedChars: learned.chars, knownRadicals: learned.radicals, writeAll: this.settings.writeAll });
    } else if (info.type === 'grammar') {
      const g = content.grammar[info.id];
      steps = ex.grammarLesson(info, g).map((s) => ({ ...s, rule: g.rule, pattern: g.pattern, examples: g.examples }));
    } else if (info.type === 'dialog') {
      steps = ex.dialogLesson(info, content.dialogs[info.id]);
    } else if (info.type === 'test') {
      steps = [{ t: 'note', title: 'Kapiteltest', text: `Zum Bestehen brauchst du ${Math.round(PASS * 100)} % richtige Antworten. Danach öffnet sich das nächste Kapitel.` },
        ...ex.testLesson(info.chapter, content, 16).map((s) => ({ ...s, test: true }))];
    }
    return [...steps, { t: 'lessonEnd', lesson: info }];
  }

  /** Stufe 0: Karten aus stage0.json in Schritte übersetzen */
  introSteps(lessonId) {
    const lesson = this.path.stage0.lessons.find((l) => l.id === lessonId);
    const steps = [];
    for (const card of lesson.cards) {
      if (card.t === 'info') steps.push({ t: 'info', card });
      else if (card.t === 'tones') {
        for (let i = 0; i < card.n; i++) steps.push(this.tones.syllableItem(card.contrast, card.syl));
      } else if (card.t === 'sounds') {
        const pairs = take(shuffle([...card.pairs, ...card.pairs]), card.n);
        pairs.forEach((p) => steps.push(this.tones.soundItem(p)));
      } else if (card.t === 'write') {
        card.chars.forEach((ch) => { const c = this.repo.charByC.get(ch); if (c) steps.push({ t: 'write', char: c, card: `c:${c.id}:w` }); });
      } else if (card.t === 'components') {
        card.chars.forEach((ch) => {
          const r = this.repo.radicalByR.get(ch);
          if (r) steps.push({ t: 'radical', radical: r });
        });
      }
    }
    return steps;
  }

  /** Etappe per Test überspringen: 20 Aufgaben aus dem Kapitel */
  async testOutSteps(chapterId) {
    const chapter = this.path.chapterById.get(chapterId);
    const content = await this.path.level(chapter.level);
    const steps = this.exercises().testLesson(chapter, content, 20).map((s) => ({ ...s, test: true, card: null }));
    return [{ t: 'note', title: 'Per Test überspringen', text: `Wenn du ${Math.round(PASS * 100)} % schaffst, gilt „${chapter.title}“ als bestanden und die Wörter kommen in deine Wiederholung. Sonst ändert sich nichts.` },
      ...steps, { t: 'lessonEnd', testOut: chapter }];
  }

  /** Probetest in Anlehnung an das Prüfungsformat: Hörteil und Leseteil (Fragenzahl wie in HSK 3.0) */
  async mockSteps(level) {
    const n = [0, 20, 25, 30, 32, 35, 40][level];
    const content = await this.path.level(level);
    const ex = this.exercises();
    const words = shuffle(this.repo.words.filter((w) => w.hsk === level));
    const sentences = shuffle(Object.values(content.sentences));
    const listening = [], reading = [];
    for (let i = 0; listening.length < n && i < n * 2; i++) {
      const t = i % 2 === 0 && sentences[i] ? ex.comprehendTask(sentences[i], sentences, null) : ex.meaningTask(words[i % words.length], 'audio', null);
      if (t) listening.push(t);
    }
    for (let i = 0; reading.length < n && i < n * 3; i++) {
      const w = words[(n * 2 + i) % words.length];
      const t = i % 2 === 0 ? ex.gapTask(w, content.sentences[w.id], null) : ex.meaningTask(w, 'hz', null);
      if (t) reading.push(t);
    }
    const mark = (list) => list.map((s) => ({ ...s, test: true, card: null, noHint: true }));
    return [{ t: 'note', title: `Probetest HSK ${level}`, text: `${listening.length} Fragen Hören und ${reading.length} Fragen Lesen, ähnlich wie in der Prüfung (bestanden ab 60 %). Der Test prüft den ganzen Wortschatz der Stufe – auch Wörter, die du noch nicht gelernt hast. Er ändert nichts an deinem Lernweg.` },
      { t: 'section', title: 'Teil 1: Hören', text: `${listening.length} Fragen` }, ...mark(listening),
      { t: 'note', title: 'Teil 2: Lesen', text: `${reading.length} Fragen` }, ...mark(reading),
      { t: 'lessonEnd', lesson: { type: 'mock', level } }];
  }

  // ---------------------------------------------------------------- Wiederholung
  async reviewSteps(keys) {
    const levels = new Set();
    for (const k of keys) {
      const [kind, id] = k.split(':');
      if (kind === 'w') levels.add(this.path.chapterOfWord.get(Number(id))?.level);
      if (kind === 'g') levels.add(this.path.lessonById.get(id)?.level);
    }
    const contents = new Map();
    for (const lv of levels) if (lv) contents.set(lv, await this.path.level(lv));
    const ex = this.exercises();
    const contentFor = (id) => contents.get(typeof id === 'number' ? this.path.chapterOfWord.get(id)?.level : this.path.lessonById.get(id)?.level);
    const tasks = keys.map((k) => {
      const t = ex.reviewTask(k, pathStore.card(k), contentFor);
      return t ? { ...t, review: true } : null;
    }).filter(Boolean);
    return spread(tasks);
  }

  // ---------------------------------------------------------------- Tagestraining
  async dailySteps(plan) {
    const steps = [];
    if (plan.tones > 0 && this.tones) {
      steps.push({ t: 'section', title: 'Töne', text: `${plan.tones} Hörfragen` });
      steps.push(...this.tones.drill(pathStore.state, plan.tones).map((s) => ({ ...s, dailyTone: true })));
    }
    if (plan.reviews.length) {
      steps.push({ t: 'section', title: 'Wiederholung', text: `${plan.reviews.length} Karten` });
      steps.push(...(await this.reviewSteps(plan.reviews)));
    }
    for (const lesson of plan.lessons) {
      steps.push({ t: 'section', title: 'Neu: ' + this.lessonTitle(lesson), text: lesson.chapter ? lesson.chapter.title : this.path.stage0.title });
      steps.push(...(await this.lessonSteps(lesson.id)));
    }
    return steps;
  }

  lessonTitle(lesson) {
    if (lesson.type === 'words') return `Wörter ${lesson.id.split('-w')[1]}`;
    if (lesson.type === 'grammar') return 'Grammatik: ' + lesson.title;
    if (lesson.type === 'dialog') return 'Dialog: ' + lesson.title;
    if (lesson.type === 'test') return 'Kapiteltest';
    return lesson.title;
  }

  // ---------------------------------------------------------------- Ergebnisse
  /** Karte nach einer Wiederholungsaufgabe bewerten */
  rateReview(key, ok, hinted = false) {
    const before = pathStore.card(key);
    const card = pathStore.rate(key, !ok ? Rating.AGAIN : hinted ? Rating.HARD : Rating.GOOD);
    // Produktionskarte freischalten, sobald das Verstehen 7 Tage hält
    const [kind, id, dir] = key.split(':');
    if (kind === 'w' && dir === 'u' && card.s >= 7) this.unlock(`w:${id}:p`);
    return { before, card };
  }

  unlock(key) {
    if (pathStore.card(key)) return;
    const now = Date.now();
    const c = fsrsReview(null, Rating.GOOD, now);
    c.due = now; // gleich fällig, damit die neue Abfragerichtung bald kommt
    pathStore.state.cards[key] = c;
    pathStore.save([`cards${pathStore.shardFor(key)}`]);
  }

  /**
   * Segment (Lektion) abschließen.
   * @param seg {total, correct, cards: Map(key → true/false), writeSkipped:Set}
   * @returns {passed, score, newWords}
   */
  finishLesson(step, seg) {
    const score = seg.total ? seg.correct / seg.total : 1;
    const rate = (key) => (seg.cards.get(key) === false ? Rating.HARD : Rating.GOOD);
    if (step.testOut) {
      const chapter = step.testOut;
      if (score < PASS) return { passed: false, score, newWords: 0 };
      for (const l of chapter.lessons) if (l.type !== 'test') pathStore.finishLesson(l.id, score);
      for (const id of chapter.words) pathStore.introduce(`w:${id}:u`, Rating.GOOD);
      for (const l of chapter.lessons) if (l.type === 'grammar') pathStore.introduce(`g:${l.id}`, Rating.GOOD);
      pathStore.passChapter(chapter.id, true);
      return { passed: true, score, newWords: 0 };
    }
    const lesson = step.lesson;
    if (lesson.type === 'tones' || lesson.type === 'mock') return { passed: lesson.type !== 'mock' || score >= 0.6, score, newWords: 0 };
    if (lesson.type === 'test') {
      const passed = score >= PASS;
      if (passed) { pathStore.finishLesson(lesson.id, score); pathStore.passChapter(lesson.chapter.id); }
      return { passed, score, newWords: 0 };
    }
    let newWords = 0;
    if (lesson.type === 'words') {
      for (const id of lesson.words) {
        const key = `w:${id}:u`;
        if (!pathStore.card(key)) newWords++;
        pathStore.introduce(key, rate(key));
      }
    }
    if (lesson.type === 'grammar') pathStore.introduce(`g:${lesson.id}`, score >= PASS ? Rating.GOOD : Rating.HARD);
    // Geschriebene Zeichen und vorgestellte Bausteine werden eigene Karten
    for (const [key, ok] of seg.cards) if (key.startsWith('c:')) pathStore.introduce(key, ok ? Rating.GOOD : Rating.HARD);
    for (const key of seg.radicals) pathStore.introduce(key, Rating.GOOD);
    pathStore.finishLesson(lesson.id, score);
    return { passed: true, score, newWords };
  }
}
