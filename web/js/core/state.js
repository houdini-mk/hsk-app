// Neuer Lernstand (Lernweg ab Dezember 2026). Liegt neben dem alten Fortschritt, der unverändert bleibt.
//
// {
//   cards:    { "w:12:u": {s,d,last,due,reps,lapses} }   FSRS-Karten
//   lessons:  { lessonId: {t, score} }                    erledigte Lektionen (Stufe 0 und Lernweg)
//   chapters: { chapterId: {t, skipped} }                 bestandene Kapiteltests
//   days:     { "2026-12-05": {reviews, words, seconds} } Lerntage
//   tones:    { "3-4": {n, ok, recent:[0|1,…]} }          Tonhören je Kontrast
//   baseline: [ {t, ok, n} ]                              Ton-Einstufungstests
// }
import { review as fsrsReview, stage } from './fsrs.js';

const KEY = 'hsk.path.v2';
export const RECENT = 30;

export const emptyState = () => ({ cards: {}, lessons: {}, chapters: {}, days: {}, tones: {}, baseline: [] });

/** Datum des Geräts als JJJJ-MM-TT */
export function dayKey(ms = Date.now()) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function endOfDay(ms = Date.now()) {
  const d = new Date(ms);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

// ---------------------------------------------------------------- Zusammenführen (zwei Geräte)
/** Der größere Wert; bei Gleichstand entscheidet der Inhalt, damit beide Geräte dasselbe wählen */
const maxBy = (a, b, f, tie) => (!a ? b : !b ? a : f(b) > f(a) || (f(b) === f(a) && tie(b) > tie(a)) ? b : a);
const keysOf = (a, b) => new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);

export function mergeStates(a, b) {
  const out = emptyState();
  for (const k of keysOf(a.cards, b.cards)) out.cards[k] = maxBy(a.cards?.[k], b.cards?.[k], (c) => c.last * 1000 + c.reps, (c) => packCard(c));
  for (const k of keysOf(a.lessons, b.lessons)) {
    const x = a.lessons?.[k], y = b.lessons?.[k];
    out.lessons[k] = !x ? y : !y ? x : { t: Math.min(x.t, y.t), score: Math.max(x.score ?? 0, y.score ?? 0) };
  }
  for (const k of keysOf(a.chapters, b.chapters)) {
    const x = a.chapters?.[k], y = b.chapters?.[k];
    out.chapters[k] = !x ? y : !y ? x : { t: Math.min(x.t, y.t), skipped: !!(x.skipped && y.skipped) };
  }
  for (const k of keysOf(a.days, b.days)) {
    const x = a.days?.[k] || {}, y = b.days?.[k] || {};
    out.days[k] = { reviews: Math.max(x.reviews || 0, y.reviews || 0), words: Math.max(x.words || 0, y.words || 0), seconds: Math.max(x.seconds || 0, y.seconds || 0), tones: Math.max(x.tones || 0, y.tones || 0) };
  }
  for (const k of keysOf(a.tones, b.tones)) out.tones[k] = maxBy(a.tones?.[k], b.tones?.[k], (t) => t.n, (t) => `${t.ok}|${(t.recent || []).join('')}`);
  const seen = new Map();
  for (const t of [...(a.baseline || []), ...(b.baseline || [])]) seen.set(t.t, t);
  out.baseline = [...seen.values()].sort((x, y) => x.t - y.t);
  return out;
}

// ---- Aufteilung für Firestore: meta + 8 Karten-Dokumente (je unter 1 MB)
export const SHARDS = 8;
export function shardOf(key) {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return h % SHARDS;
}
const packCard = (c) => `${c.s}|${c.d}|${c.last}|${c.due}|${c.reps}|${c.lapses}`;
const unpackCard = (s) => { const [a, b, c, d, e, f] = s.split('|').map(Number); return { s: a, d: b, last: c, due: d, reps: e, lapses: f }; };

/** Zustand -> { meta: {...}, cards0: {...}, … } */
export function toDocs(state) {
  const docs = { meta: { v: 2, lessons: state.lessons, chapters: state.chapters, days: state.days, tones: state.tones, baseline: state.baseline } };
  for (let i = 0; i < SHARDS; i++) docs['cards' + i] = { c: {} };
  for (const [k, c] of Object.entries(state.cards)) docs['cards' + shardOf(k)].c[k] = packCard(c);
  return docs;
}

/** Teil-Zustand aus einem Dokument (für das Einmischen) */
export function fromDoc(name, data) {
  const s = emptyState();
  if (!data) return s;
  if (name === 'meta') {
    s.lessons = data.lessons || {}; s.chapters = data.chapters || {}; s.days = data.days || {};
    s.tones = data.tones || {}; s.baseline = data.baseline || [];
  } else for (const [k, v] of Object.entries(data.c || {})) s.cards[k] = unpackCard(v);
  return s;
}

// ---------------------------------------------------------------- Speicher
class PathStore {
  constructor() {
    this.state = emptyState();
    try { const s = localStorage.getItem(KEY); if (s) this.state = { ...emptyState(), ...JSON.parse(s) }; } catch { /* leer beginnen */ }
    this.listeners = new Set();
    this.dirty = new Set();
  }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  save(docNames = []) {
    docNames.forEach((d) => this.dirty.add(d));
    try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch { /* Speicher voll oder gesperrt */ }
    if (docNames.length) this.listeners.forEach((f) => f());
  }
  /** Entfernten Stand einmischen (ohne ihn wieder als lokale Änderung zu melden) */
  merge(partial) {
    this.state = mergeStates(this.state, partial);
    this.save();
  }

  // ---- Karten
  shardFor(key) { return shardOf(key); }
  card(key) { return this.state.cards[key] || null; }
  /** Bewertung 1–4 eintragen */
  rate(key, rating, now = Date.now()) {
    const next = fsrsReview(this.state.cards[key], rating, now);
    this.state.cards[key] = next;
    this.save(['cards' + shardOf(key)]);
    return next;
  }
  /** Karte anlegen, falls noch nicht vorhanden (erste Begegnung in einer Lektion) */
  introduce(key, rating = 3, now = Date.now()) {
    return this.state.cards[key] ? this.state.cards[key] : this.rate(key, rating, now);
  }
  stageOf(key) { return stage(this.card(key)); }
  due(now = Date.now()) {
    const limit = endOfDay(now);
    return Object.entries(this.state.cards).filter(([, c]) => c.due <= limit).sort((a, b) => a[1].due - b[1].due).map(([k]) => k);
  }

  // ---- Lektionen und Kapitel
  lessonDone(id) { return !!this.state.lessons[id]; }
  finishLesson(id, score = 1, now = Date.now()) {
    const old = this.state.lessons[id];
    this.state.lessons[id] = { t: old?.t ?? now, score: Math.max(old?.score ?? 0, score) };
    this.save(['meta']);
  }
  chapterPassed(id) { return !!this.state.chapters[id]; }
  passChapter(id, skipped = false, now = Date.now()) {
    this.state.chapters[id] = { t: this.state.chapters[id]?.t ?? now, skipped };
    this.save(['meta']);
  }

  // ---- Lerntage
  addActivity({ reviews = 0, words = 0, seconds = 0, tones = 0 }, now = Date.now()) {
    const k = dayKey(now);
    const d = this.state.days[k] || { reviews: 0, words: 0, seconds: 0 };
    this.state.days[k] = { reviews: d.reviews + reviews, words: d.words + words, seconds: d.seconds + Math.round(seconds), tones: (d.tones || 0) + tones };
    this.save(['meta']);
  }
  today(now = Date.now()) { return this.state.days[dayKey(now)] || { reviews: 0, words: 0, seconds: 0 }; }

  // ---- Töne
  toneResult(contrast, ok) {
    const t = this.state.tones[contrast] || { n: 0, ok: 0, recent: [] };
    this.state.tones[contrast] = { n: t.n + 1, ok: t.ok + (ok ? 1 : 0), recent: [...t.recent, ok ? 1 : 0].slice(-RECENT) };
    this.save(['meta']);
  }
  toneAccuracy(contrast) {
    const r = this.state.tones[contrast]?.recent;
    return r && r.length ? r.reduce((a, b) => a + b, 0) / r.length : null;
  }
  addBaseline(ok, n, now = Date.now()) { this.state.baseline.push({ t: now, ok, n }); this.save(['meta']); }

  // ---- Auswertung
  /** Lerntage gesamt und aktuelle Serie (zwei freie Tage halten die Serie) */
  streak(now = Date.now()) {
    const days = Object.keys(this.state.days).filter((k) => (this.state.days[k].seconds || 0) > 0 || this.state.days[k].reviews > 0 || this.state.days[k].words > 0);
    const set = new Set(days);
    let current = 0, free = 2;
    const d = new Date(now);
    if (!set.has(dayKey(d.getTime()))) d.setDate(d.getDate() - 1); // heute zählt noch nicht gegen die Serie
    for (let i = 0; i < 3660; i++) {
      if (set.has(dayKey(d.getTime()))) current++;
      else if (free > 0 && current > 0) free--;
      else break;
      d.setDate(d.getDate() - 1);
    }
    return { total: set.size, current };
  }
}

export const pathStore = new PathStore();
