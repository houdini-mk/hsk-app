// Gemeinsamer Zustand der App (Repository, Navigation, Einstellungen).
import { store } from './store.js';
import { strings } from './i18n.js';
import { slotKey } from './data.js';
import { learnedState } from './learned.js';

export const ctx = {
  repo: null, builder: null, factory: null, nav: null, syncUi: null,
  get S() { return strings(store.settings.lang); },
  get lang() { return store.settings.lang; },
  get hard() { return store.settings.hard; },
  get dark() { return store.settings.dark; },
  get showPinyin() { return store.settings.showPinyin; },
  get showTrad() { return store.settings.showTrad; },
  /** Lernstand aus dem Kurs (Wörter, Zeichen, Bausteine, Grammatik) */
  learned() { return learnedState(this.repo, store.lessonsDone, store.grammarDone); },
  slot(mode) { return slotKey(mode, store.settings.hard); },
  isPassed(mode, stage, level) { return store.passed(mode, this.hard).has(`${stage}:${level}`); },
  passedCount(mode, stage) {
    let n = 0; const c = this.repo.levelCount(mode, stage);
    for (let l = 1; l <= c; l++) if (this.isPassed(mode, stage, l)) n++;
    return n;
  },
};
