// Lokaler Speicher: Fortschritt (wird synchronisiert) und Einstellungen (nur dieses Gerät).
import { emptyDoc, mergeDocs, sameDoc } from './merge.js';
import { slotKey } from './data.js';

const DOC_KEY = 'hsk.doc.v1';
const SET_KEY = 'hsk.settings.v1';

const DEFAULT_SETTINGS = {
  lang: navigator.language?.startsWith('de') ? 'de' : 'en', dark: true, hard: false, hardIntroShown: false, showPinyin: true, showTrad: true,
  // Lernweg
  minutes: 15, pinyinMode: 'new', mic: true, writeAll: false, stage0Skipped: false,
  reminder: false, reminderTime: '19:00',
};

function load(key, fallback) {
  try { const s = localStorage.getItem(key); return s ? { ...fallback, ...JSON.parse(s) } : { ...fallback }; } catch { return { ...fallback }; }
}
function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} }

class Store {
  constructor() {
    this.doc = load(DOC_KEY, emptyDoc());
    this.settings = load(SET_KEY, DEFAULT_SETTINGS);
    this.listeners = new Set();     // Oberfläche
    this.dataListeners = new Set(); // Sync (nur bei lokalen Änderungen am Fortschritt)
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  onData(fn) { this.dataListeners.add(fn); }
  _emit(data) {
    save(DOC_KEY, this.doc);
    this.listeners.forEach((f) => f());
    if (data) this.dataListeners.forEach((f) => f());
  }

  // ---- Einstellungen
  set(key, value) { this.settings[key] = value; save(SET_KEY, this.settings); this.listeners.forEach((f) => f()); }

  // ---- Lesen
  passed(mode, hard) { return new Set(this.doc.passed[slotKey(mode, hard)] || []); }
  errors(mode, hard) { return new Set(this.doc.errors[slotKey(mode, hard)]?.ids || []); }
  marathon(mode, hard) {
    const m = this.doc.marathon[slotKey(mode, hard)];
    if (!m || !m.s) return null;
    try { return JSON.parse(m.s); } catch { return null; }
  }
  get lessonsDone() { return new Set(this.doc.lessons); }
  get grammarDone() { return new Set(this.doc.grammar); }
  get srs() { return this.doc.srs; }

  // ---- Schreiben
  markPassed(slot, key) {
    const a = (this.doc.passed[slot] ||= []);
    if (!a.includes(key)) { a.push(key); this._emit(true); }
  }
  saveMarathon(slot, state, finished) {
    this.doc.marathon[slot] = { t: Date.now(), s: !state || finished ? null : JSON.stringify(state) };
    this._emit(true);
  }
  addError(slot, id) {
    const cur = this.doc.errors[slot] || { t: 0, ids: [] };
    if (cur.ids.includes(id)) return;
    this.doc.errors[slot] = { t: Date.now(), ids: [...cur.ids, id] };
    this._emit(true);
  }
  removeError(slot, id) {
    const cur = this.doc.errors[slot];
    if (!cur || !cur.ids.includes(id)) return;
    this.doc.errors[slot] = { t: Date.now(), ids: cur.ids.filter((x) => x !== id) };
    this._emit(true);
  }
  markLessonDone(id) { if (!this.doc.lessons.includes(id)) { this.doc.lessons.push(id); this._emit(true); } }
  markGrammarDone(id) { if (!this.doc.grammar.includes(id)) { this.doc.grammar.push(id); this._emit(true); } }
  putSrs(items) {
    if (!items.length) return;
    const t = Date.now();
    for (const it of items) this.doc.srs[it.key] = { box: it.box, due: it.due, t };
    this._emit(true);
  }

  // ---- Sync
  /** Entfernten Stand einmischen. Gibt zurück, ob der lokale Stand vom entfernten abweicht (dann hochladen). */
  applyRemote(remoteDoc) {
    const merged = mergeDocs(this.doc, remoteDoc);
    const changedLocal = !sameDoc(merged, this.doc);
    const differsRemote = !sameDoc(merged, remoteDoc);
    this.doc = merged;
    if (changedLocal) this._emit(false); else save(DOC_KEY, this.doc);
    return differsRemote;
  }
}

export const store = new Store();
