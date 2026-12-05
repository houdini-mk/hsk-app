// Der Lernweg: Stufe 0 und HSK 1–6 (Kapitel → Lektionen), Freischaltung, Gelerntes.
import { componentsOf } from '../data.js';

const get = async (url) => {
  let err;
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); return await r.json(); }
    catch (e) { err = e; await new Promise((ok) => setTimeout(ok, 250 * (i + 1))); }
  }
  throw err;
};

export class Path {
  constructor(index, stage0, repo) {
    this.index = index;
    this.stage0 = stage0;
    this.repo = repo;
    this.levels = index.levels;
    this.chapters = this.levels.flatMap((l) => l.chapters.map((c) => ({ ...c, level: l.level })));
    this.chapterById = new Map(this.chapters.map((c) => [c.id, c]));
    this.lessonById = new Map();
    for (const l of stage0.lessons) this.lessonById.set(l.id, { id: l.id, type: 'intro', title: l.title, chapter: null, level: 0 });
    for (const c of this.chapters) for (const l of c.lessons) this.lessonById.set(l.id, { ...l, chapter: c, level: c.level });
    this.content = new Map(); // level -> Inhalte
    this.chapterOfWord = new Map();
    for (const c of this.chapters) for (const id of c.words) this.chapterOfWord.set(id, c);
    this.handwriting = new Set(['1', '2'].flatMap((k) => index.handwriting[k] || []));
    this.handwritingAll = new Set(Object.values(index.handwriting).flat());
    // Grundbausteine: die häufigsten 100 plus die in Stufe 0 gezeigten
    this.basicComponents = new Set(repo.radicals.slice(0, 100).map((r) => r.r));
    for (const l of stage0.lessons) for (const card of l.cards) (card.chars || []).forEach((c) => this.basicComponents.add(c));
  }

  static async load(repo, base = 'data/path/') {
    const [index, stage0] = await Promise.all([get(base + 'index.json'), get(base + 'stage0.json')]);
    const p = new Path(index, stage0, repo);
    p.base = base;
    return p;
  }

  async level(n) {
    if (!this.content.has(n)) this.content.set(n, await get(`${this.base}hsk${n}.json`));
    return this.content.get(n);
  }

  // ---------------------------------------------------------------- Freischaltung
  stage0Done(st, skipped) { return skipped || this.stage0.lessons.every((l) => st.lessons[l.id]); }

  /** Kapitel offen: das erste immer; sonst, wenn das vorherige bestanden ist */
  chapterOpen(st, chapterId) {
    const i = this.chapters.findIndex((c) => c.id === chapterId);
    return i === 0 || !!st.chapters[this.chapters[i - 1].id] || !!st.chapters[chapterId];
  }

  currentChapter(st) { return this.chapters.find((c) => !st.chapters[c.id]) || null; }

  /** Nächste Lektion auf dem Weg (Stufe 0 zuerst, sofern nicht übersprungen) */
  nextLesson(st, stage0Skipped) {
    if (!this.stage0Done(st, stage0Skipped)) {
      const l = this.stage0.lessons.find((x) => !st.lessons[x.id]);
      if (l) return this.lessonById.get(l.id);
    }
    const c = this.currentChapter(st);
    if (!c) return null;
    const l = c.lessons.find((x) => x.type === 'test' || !st.lessons[x.id]);
    return this.lessonById.get(l.id);
  }

  /** Folgende Lektionen ab der nächsten (für die Tagesplanung) */
  upcoming(st, stage0Skipped, count = 8) {
    const out = [];
    const fake = { lessons: { ...st.lessons }, chapters: { ...st.chapters } };
    for (let i = 0; i < count; i++) {
      const l = this.nextLesson(fake, stage0Skipped);
      if (!l) break;
      out.push(l);
      if (l.type === 'test') break; // erst bestehen, dann weiter
      fake.lessons[l.id] = { t: 0 };
    }
    return out;
  }

  // ---------------------------------------------------------------- Gelerntes
  /** Mengen aus den Karten: Wörter, Zeichen (aus den Wörtern), Bausteine, Grammatik */
  learned(st) {
    const words = new Set(), chars = new Set(), radicals = new Set(), grammar = new Set();
    for (const key of Object.keys(st.cards)) {
      const [kind, id] = key.split(':');
      if (kind === 'w') words.add(Number(id));
      else if (kind === 'g') grammar.add(id);
    }
    for (const id of words) {
      const w = this.repo.wordById.get(id);
      if (!w) continue;
      for (const ch of w.hz) {
        const c = this.repo.charByC.get(ch);
        if (c) chars.add(c.id);
      }
    }
    for (const key of Object.keys(st.cards)) if (key.startsWith('r:')) radicals.add(Number(key.split(':')[1]));
    return { words, chars, radicals, grammar };
  }

  /** Bausteine eines Zeichens, die in der Bausteinliste stehen */
  radicalsOf(c) {
    const out = [], seen = new Set();
    const add = (r) => { const x = this.repo.radicalByR.get(r); if (x && !seen.has(x.id)) { seen.add(x.id); out.push(x); } };
    if (c.rad) add(c.rad);
    componentsOf(c).forEach(add);
    return out;
  }

  /** Soll dieses Zeichen geschrieben werden? Grundzeichen, Bausteine oder (freiwillig) alle Prüfungszeichen */
  isWritingChar(ch, all = false) {
    return this.handwriting.has(ch) || this.basicComponents.has(ch) || (all && this.handwritingAll.has(ch));
  }

  /** Neue Zeichen der Wörter, die noch keine anderen gelernten Wörter enthalten */
  newChars(wordIds, learnedChars) {
    const out = [], seen = new Set();
    for (const id of wordIds) {
      const w = this.repo.wordById.get(id);
      if (!w) continue;
      for (const ch of w.hz) {
        const c = this.repo.charByC.get(ch);
        if (c && !learnedChars.has(c.id) && !seen.has(c.id)) { seen.add(c.id); out.push(c); }
      }
    }
    return out;
  }
}
