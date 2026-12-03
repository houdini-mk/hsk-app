// Einstieg: Daten laden, Navigation, Bildschirme zusammensetzen.
import { ctx } from './ctx.js';
import { store } from './store.js';
import { h } from './util.js';
import { loadRepository, stagesOf } from './data.js';
import { QuestionFactory, Marathon } from './questions.js';
import { LessonBuilder } from './lesson.js';
import { Speaker } from './tts.js';
import * as menus from './ui/menus.js';
import * as quiz from './ui/quiz.js';
import * as course from './ui/course.js';
import { writeScreen } from './ui/write.js';
import { initSync } from './sync.js';
import { collection } from './ui/collection.js';
import { learnedItems } from './learned.js';
import { shuffle } from './util.js';

// ---------------------------------------------------------------- Navigation
const registry = {
  home: menus.home, stages: menus.stages, levels: menus.levels, preview: menus.preview, chardetail: menus.charDetail,
  learnresult: menus.learnResult, marathonsetup: menus.marathonSetup, marathonresult: menus.marathonResult,
  errors: menus.errors, errorsresult: menus.errorsResult,
  quiz: (s) => (s.kind === 'LEARN' ? quiz.learnQuiz(s) : s.kind === 'MARATHON' ? quiz.marathonQuiz(s) : s.kind === 'PRACTICE' ? quiz.practiceQuiz(s) : quiz.errorsQuiz(s)),
  write: writeScreen, collection, practiceresult: menus.practiceResult,
  course: course.courseScreen, grammarlist: course.grammarList, grammardetail: course.grammarDetail,
  run: course.runScreen, runresult: course.runResult,
};

const stack = [{ id: 'home' }];
let skipPop = 0;
const root = () => document.getElementById('app');

function render() {
  const s = stack[stack.length - 1];
  const el = registry[s.id](s);
  const app = root();
  const scroller = app.firstChild;
  app.replaceChildren(el);
  window.scrollTo(0, 0);
}
const disposeTop = () => stack[stack.length - 1].dispose?.();

ctx.nav = {
  top: () => stack[stack.length - 1],
  canBack: () => stack.length > 1,
  push(s) { disposeTop(); stack.push(s); history.pushState({ n: stack.length }, ''); render(); },
  replace(s) { disposeTop(); stack[stack.length - 1] = s; render(); },
  refresh() { render(); },
  /** Zurück (mit Rückfrage, falls der Bildschirm eine hat – dann über .back(true) bestätigen). */
  back() {
    if (stack.length <= 1) return;
    disposeTop(); stack.pop(); skipPop++; history.back(); render();
  },
  popTo(pred, fallback) {
    disposeTop();
    let i = -1; for (let k = stack.length - 1; k >= 0; k--) if (pred(stack[k])) { i = k; break; }
    let removed;
    if (i >= 0) { removed = stack.length - 1 - i; stack.length = i + 1; }
    else { removed = stack.length - 1; stack.length = 1; stack.push(fallback); history.pushState({ n: stack.length }, ''); }
    if (removed > 0) { skipPop++; history.go(-removed); }
    render();
  },
  goHome() { this.popTo((s) => s.id === 'home', { id: 'home' }); },
  backToLevels(mode, stage) { this.popTo((s) => s.id === 'levels' && s.mode === mode && s.stage === stage, { id: 'levels', mode, stage }); },
  openMarathonSetup(mode) { this.popTo((s) => s.id === 'marathonsetup' && s.mode === mode, { id: 'marathonsetup', mode }); },
  openErrorsHome(mode) { this.popTo((s) => s.id === 'errors' && s.mode === mode, { id: 'errors', mode }); },
  openCourse() { this.popTo((s) => s.id === 'course', { id: 'course' }); },
  openGrammarList() { this.popTo((s) => s.id === 'grammarlist', { id: 'grammarlist' }); },
};

window.addEventListener('popstate', () => {
  if (skipPop > 0) { skipPop = 0; return; }
  if (stack.length <= 1) return;
  const top = stack[stack.length - 1];
  if (top.guard) { history.pushState({ n: stack.length }, ''); top.guard(); return; }
  disposeTop(); stack.pop(); render();
});

// ---------------------------------------------------------------- Aktionen
ctx.startLevel = (mode, stage, level) => {
  const r = ctx.repo;
  const top = ctx.nav.top();
  const replaceIt = top.id === 'preview' || top.id === 'learnresult';
  const screen = mode === 'WRITE'
    ? { id: 'write', kind: 'LEARN', stage, level, items: r.levelItems('WRITE', stage, level) }
    : { id: 'quiz', kind: 'LEARN', mode, stage, level };
  replaceIt ? ctx.nav.replace(screen) : ctx.nav.push(screen);
};

ctx.openNextLevel = (mode, stage, level) => {
  const next = ctx.repo.nextLevel(mode, stage, level);
  if (!next) return;
  ctx.nav.popTo((s) => s.id === 'stages' && s.mode === mode, stagesOf(mode).length > 1 ? { id: 'stages', mode } : { id: 'home' });
  ctx.nav.push({ id: 'levels', mode, stage: next[0] });
  ctx.nav.push({ id: 'preview', mode, stage: next[0], level: next[1] });
};

ctx.startMarathon = (mode, stages, onlyIds) => {
  const ids = stages.flatMap((st) => ctx.repo.stageItems(mode, st).map((i) => i.id)).filter((id) => !onlyIds || onlyIds.has(id));
  const m = Marathon.start(stages, ids);
  store.saveMarathon(ctx.slot(mode), m, false);
  ctx.nav.push({ id: 'quiz', kind: 'MARATHON', mode, m });
};
ctx.continueMarathon = (mode) => {
  const m = store.marathon(mode, ctx.hard);
  if (m) ctx.nav.push({ id: 'quiz', kind: 'MARATHON', mode, m });
};

/** Gemischte Übungsrunde mit allem, was der Kurs freigeschaltet hat */
ctx.startPractice = (mode) => {
  const items = shuffle(learnedItems(ctx.repo, mode, ctx.learned()));
  if (!items.length) return;
  const top = ctx.nav.top();
  const screen = mode === 'WRITE'
    ? { id: 'write', kind: 'PRACTICE', items: items.slice(0, 10), removed: 0 }
    : { id: 'quiz', kind: 'PRACTICE', mode, items };
  top.id === 'practiceresult' ? ctx.nav.replace(screen) : ctx.nav.push(screen);
};

ctx.startErrors = (mode) => {
  const items = menus.errorItems(mode).sort(() => Math.random() - 0.5);
  if (!items.length) return;
  const top = ctx.nav.top();
  const replaceIt = top.id === 'errorsresult';
  const screen = mode === 'WRITE'
    ? { id: 'write', kind: 'ERRORS', items: items.filter((i) => i.kind === 'char'), removed: 0 }
    : { id: 'quiz', kind: 'ERRORS', mode, order: items, pos: 0, removed: 0 };
  replaceIt ? ctx.nav.replace(screen) : ctx.nav.push(screen);
};

// ---------------------------------------------------------------- Design
function applyTheme() {
  document.documentElement.dataset.theme = ctx.dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = ctx.dark ? '#15100f' : '#fffbf7';
  document.documentElement.lang = ctx.lang;
}

// ---------------------------------------------------------------- Start
async function main() {
  applyTheme();
  Speaker.init();
  root().replaceChildren(h('div', { class: 'loading' }, '汉'));
  try {
    ctx.repo = await loadRepository('data/');
  } catch (e) {
    root().replaceChildren(h('div', { class: 'loading err' }, 'Daten konnten nicht geladen werden: ' + e.message));
    return;
  }
  ctx.factory = new QuestionFactory(ctx.repo);
  ctx.builder = new LessonBuilder(ctx.repo);
  history.replaceState({ n: 1 }, '');

  let rerenderQueued = false;
  store.on(() => {
    applyTheme();
    // Bildschirme mit laufender Sitzung nicht neu aufbauen (Zustand ginge verloren)
    const top = stack[stack.length - 1];
    if (['quiz', 'write', 'run'].includes(top.id)) return;
    if (rerenderQueued) return; rerenderQueued = true;
    requestAnimationFrame(() => { rerenderQueued = false; render(); });
  });

  render();
  initSync();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
main();
