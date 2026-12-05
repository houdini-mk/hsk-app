// Gemeinsamer Zustand der App (Repository, Lernweg, Navigation, Einstellungen).
import { store } from './store.js';
import { strings } from './i18n.js';
import { slotKey } from './data.js';
import { pathStore } from './core/state.js';

const NOTHING = { words: new Set(), chars: new Set(), radicals: new Set(), grammar: new Set() };

export const ctx = {
  repo: null, path: null, flow: null, tones: null, factory: null, nav: null, syncUi: null,
  get S() { return strings(store.settings.lang); },
  get lang() { return store.settings.lang; },
  get hard() { return store.settings.hard; },
  get dark() { return store.settings.dark; },
  get showPinyin() { return store.settings.pinyinMode !== 'off'; },
  get showTrad() { return store.settings.showTrad; },
  /** Im Lernweg Gelerntes (Wörter, Zeichen, Bausteine, Grammatik) */
  learned() { return this.path ? this.path.learned(pathStore.state) : NOTHING; },
  slot(mode) { return slotKey(mode, store.settings.hard); },
  isPassed(mode, stage, level) { return store.passed(mode, this.hard).has(`${stage}:${level}`); },
  passedCount(mode, stage) {
    let n = 0; const c = this.repo.levelCount(mode, stage);
    for (let l = 1; l <= c; l++) if (this.isPassed(mode, stage, l)) n++;
    return n;
  },
};
