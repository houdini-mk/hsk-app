// Einstieg: Daten laden, Navigation, Bildschirme und Abläufe zusammensetzen.
import { ctx } from './ctx.js';
import { store } from './store.js';
import { h, shuffle, take } from './util.js';
import { loadRepository, stagesOf } from './data.js';
import { QuestionFactory, Marathon } from './questions.js';
import { Speaker } from './tts.js';
import { Path } from './core/path.js';
import { Flow } from './core/flow.js';
import { ToneDrill } from './core/tones.js';
import { pathStore, dayKey } from './core/state.js';
import { learnedItems } from './learned.js';
import * as menus from './ui/menus.js';
import * as quiz from './ui/quiz.js';
import { writeScreen } from './ui/write.js';
import { home, pathScreen, currentPlan } from './ui/home.js';
import { runnerScreen, summaryScreen } from './ui/runner.js';
import { cardsScreen, flipScreen } from './ui/cards.js';
import { library, grammarScreen } from './ui/library.js';
import { reference, topicScreen, dialogList, dialogScreen, sentenceList } from './ui/reference.js';
import { progressScreen } from './ui/progressscreen.js';
import { tonelab, speakLab } from './ui/tonelab.js';
import { modal } from './ui/common.js';
import { initSync } from './sync.js';
import { isApp } from './platform.js';
import { initReminders } from './reminders.js';

// ---------------------------------------------------------------- Navigation
const registry = {
  home, path: pathScreen, runner: runnerScreen, summary: summaryScreen, cards: cardsScreen, flip: flipScreen,
  reference, topic: topicScreen, dialogs: dialogList, dialogread: dialogScreen, sentences: sentenceList,
  library, grammar: grammarScreen, progress: progressScreen, tonelab, speaklab: speakLab,
  // Freie Trainer
  trainers: menus.trainers, stages: menus.stages, levels: menus.levels, preview: menus.preview, chardetail: menus.charDetail,
  learnresult: menus.learnResult, marathonsetup: menus.marathonSetup, marathonresult: menus.marathonResult,
  errors: menus.errors, errorsresult: menus.errorsResult, practiceresult: menus.practiceResult,
  quiz: (s) => (s.kind === 'LEARN' ? quiz.learnQuiz(s) : s.kind === 'MARATHON' ? quiz.marathonQuiz(s) : s.kind === 'PRACTICE' ? quiz.practiceQuiz(s) : quiz.errorsQuiz(s)),
  write: writeScreen,
};
/** Bildschirme mit laufender Sitzung: nicht automatisch neu aufbauen */
const LIVE = ['quiz', 'write', 'runner', 'flip', 'speaklab'];

const stack = [{ id: 'home' }];
let skipPop = 0;
const root = () => document.getElementById('app');

function render() {
  const s = stack[stack.length - 1];
  root().replaceChildren(registry[s.id](s));
  window.scrollTo(0, 0);
}
const disposeTop = () => stack[stack.length - 1].dispose?.();

ctx.nav = {
  top: () => stack[stack.length - 1],
  canBack: () => stack.length > 1,
  push(s) { disposeTop(); stack.push(s); history.pushState({ n: stack.length }, ''); render(); },
  replace(s) { disposeTop(); stack[stack.length - 1] = s; render(); },
  refresh() { render(); },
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
};

window.addEventListener('popstate', () => {
  if (skipPop > 0) { skipPop = 0; return; }
  if (stack.length <= 1) return;
  const top = stack[stack.length - 1];
  if (top.guard) { history.pushState({ n: stack.length }, ''); top.guard(); return; }
  disposeTop(); stack.pop(); render();
});
/** Zurück-Taste der Android-App: true, wenn die App selbst etwas getan hat */
window.hskBack = () => {
  const dialog = document.querySelector('.modal-back');
  if (dialog) { dialog.remove(); return true; }
  const top = stack[stack.length - 1];
  if (top.guard) { top.guard(); return true; }
  if (stack.length <= 1) return false;
  ctx.nav.back();
  return true;
};

// ---------------------------------------------------------------- Lernweg-Aktionen
const running = new Set();
/** Schritte vorbereiten (lädt ggf. Inhalte) und den Ablauf öffnen */
/** Unterbrochener Ablauf, der noch passt (gleicher Tag, seither nichts anderes abgeschlossen) */
ctx.pausedRun = (key) => {
  const p = ctx.paused;
  if (!p || p.key !== key) return null;
  if (p.day !== dayKey() || p.lessons !== Object.keys(pathStore.state.lessons).length) { ctx.paused = null; return null; }
  return p.screen;
};
async function openRun(title, kind, build, pauseKey) {
  if (running.size) return;
  const paused = pauseKey && ctx.pausedRun(pauseKey);
  if (paused) { ctx.paused = null; ctx.nav.push(paused); return; }
  running.add(1);
  try {
    const steps = await build();
    if (!steps.some((s) => s.t !== 'lessonEnd')) { modal({ title: 'Heute ist alles erledigt', body: h('p', null, 'Es ist nichts fällig und das Tagespensum ist erreicht. Du kannst im Lernweg weiterlernen oder im Karteikasten frei üben.') }); return; }
    const screen = { id: 'runner', title, kind, steps, pauseKey };
    const top = ctx.nav.top();
    if (['summary', 'grammar', 'dialogread'].includes(top.id)) ctx.nav.replace(screen); else ctx.nav.push(screen);
  } catch (e) {
    modal({ title: 'Das hat nicht geklappt', body: h('p', null, 'Die Inhalte konnten nicht geladen werden: ' + e.message) });
  } finally { running.clear(); }
}

ctx.startDaily = () => openRun('Heute', 'daily', () => ctx.flow.dailySteps(currentPlan()), 'daily');
ctx.startLesson = (id) => openRun(ctx.flow.lessonTitle(ctx.path.lessonById.get(id)), 'lesson', () => ctx.flow.lessonSteps(id), 'lesson:' + id);
ctx.startTestOut = (chapterId) => openRun('Kapitel überspringen', 'test', () => ctx.flow.testOutSteps(chapterId));
ctx.startMockExam = (level) => openRun(`Probetest HSK ${level}`, 'test', () => ctx.flow.mockSteps(level));
/** Nach dem Abschluss: nächste Lektion auf dem Weg */
ctx.continuePath = () => {
  const next = ctx.path.nextLesson(pathStore.state, store.settings.stage0Skipped);
  if (next) ctx.startLesson(next.id); else ctx.nav.goHome();
};
ctx.startWritingPractice = () => {
  const L = ctx.learned();
  const writing = ctx.repo.chars.filter((c) => c.n > 0 && (pathStore.card(`c:${c.id}:w`) || (L.chars.has(c.id) && ctx.path.isWritingChar(c.c, store.settings.writeAll))));
  if (!writing.length) return modal({ title: 'Noch nichts zu schreiben', body: h('p', null, 'Sobald du im Lernweg Grundzeichen kennengelernt hast, kannst du sie hier üben.') });
  const steps = take(shuffle(writing), 8).map((c) => ({ t: 'write', char: c, card: null, fromMemory: (pathStore.card(`c:${c.id}:w`)?.s || 0) >= 3 }));
  ctx.nav.push({ id: 'runner', title: 'Schreiben üben', kind: 'practice', steps });
};

// ---------------------------------------------------------------- Freie Trainer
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
  ctx.nav.popTo((s) => s.id === 'stages' && s.mode === mode, stagesOf(mode).length > 1 ? { id: 'stages', mode } : { id: 'trainers' });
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
  window.AndroidBridge?.setDark?.(ctx.dark);
}

// ---------------------------------------------------------------- Start
async function main() {
  applyTheme();
  Speaker.init();
  root().replaceChildren(h('div', { class: 'loading' }, '汉'));
  try {
    ctx.repo = await loadRepository('data/');
    ctx.path = await Path.load(ctx.repo, 'data/path/');
    ctx.tones = await ToneDrill.create(ctx.repo);
  } catch (e) {
    root().replaceChildren(h('div', { class: 'loading err' }, 'Daten konnten nicht geladen werden: ' + e.message));
    return;
  }
  ctx.factory = new QuestionFactory(ctx.repo);
  ctx.flow = new Flow(ctx.repo, ctx.path, ctx.lang, store.settings, ctx.tones);
  history.replaceState({ n: 1 }, '');

  let queued = false;
  const rerender = () => {
    applyTheme();
    ctx.flow.lang = ctx.lang;
    ctx.flow.settings = store.settings;
    if (LIVE.includes(stack[stack.length - 1].id) || queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; if (!LIVE.includes(stack[stack.length - 1].id)) render(); });
  };
  store.on(rerender);
  initReminders();
  render();
  initSync(rerender);
  if (!isApp && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
main();
