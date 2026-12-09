// Fragebildschirm für Level, Marathon und Fehlerrunden.
import { h } from '../util.js';
import { ctx } from '../ctx.js';
import { store } from '../store.js';
import { afterSound } from '../core/audio.js';
import { QT, audioOnly, autoSpeak, hanziOptions, pinyinOptions, LearningSession, Marathon, typesFor } from '../questions.js';
import { meaning, pinyinOf, posText } from '../data.js';
import { Speaker } from '../tts.js';
import { scaffold, progress, btn, bigPlay, speakBtn, pinyinWord, pinyinText, confirmDialog } from './common.js';
import { take } from '../util.js';

const canSpeak = (item) => item.kind !== 'radical';

function pinyinFor(item) {
  if (item.kind === 'word') return pinyinWord(item);
  if (item.kind === 'char') return pinyinText(pinyinOf(item));
  return item.name ? h('span', null, item.name) : null;
}

/**
 * Gemeinsamer Fragebildschirm. ctl: {header, progress, lives, note, question, answered, selected, answer(i), next()}
 * Wird nach jeder Änderung über ctl.redraw() neu aufgebaut.
 */
export function quizView(ctl, title, onClose) {
  const S = ctx.S;
  const root = h('div', { class: 'quiz' });
  let lastQ = null, lastAnswered = false;
  const timers = ctl.timers;

  const draw = () => {
    const q = ctl.question;
    const answered = ctl.answered, sel = ctl.selected;
    const wrongAnswered = answered && sel !== q.correct;
    if (q !== lastQ) { lastQ = q; lastAnswered = false; if (autoSpeak(q.type) && canSpeak(q.item)) Speaker.speak(q.item.hz); }
    if (answered && !lastAnswered) { lastAnswered = true; if (!autoSpeak(q.type) && canSpeak(q.item)) Speaker.speak(q.item.hz); }

    root.replaceChildren(
      h('div', { class: 'muted' }, ctl.header),
      progress(ctl.progress),
      ctl.note ? h('div', { class: 'note-wrong' }, ctl.note) : null,
      promptCard(q, answered),
      h('div', { class: 'options' }, q.options.map((o, i) => optionButton(q, o, i, answered, sel, () => ctl.answer(i)))),
      wrongAnswered ? h('div', { class: 'bottom sticky' }, btn(S.next, () => ctl.next(), { cls: 'wide' })) : null);
  };
  ctl.redraw = draw;
  draw();

  const lives = ctl.lives !== null && ctl.lives !== undefined
    ? h('span', { class: 'lives' }, [0, 1, 2].map((i) => h('span', { class: i < ctl.lives ? 'heart on' : 'heart' }, '♥'))) : null;
  const page = scaffold({ title, onBack: onClose, themeToggle: false, hardChip: false, actions: lives }, root);
  page._livesEl = lives;
  return page;
}

function promptCard(q, revealed) {
  const S = ctx.S, item = q.item;
  const showHz = [QT.HZ_TO_MEANING, QT.HZ_AUDIO_TO_PINYIN, QT.HZ_TO_PINYIN].includes(q.type) || revealed;
  const parts = [h('div', { class: 'small dim' }, S.prompt(q.type))];
  if (q.type === QT.MEANING_TO_HZ) {
    parts.push(h('div', { class: 'prompt-meaning' }, meaning(item, ctx.lang)));
    if (item.kind === 'word' && item.pos) parts.push(h('div', { class: 'small dim' }, posText(item, ctx.lang)));
  }
  if (audioOnly(q.type) && !revealed) parts.push(bigPlay(item.hz), h('div', { class: 'small dim' }, S.playAgainAudio));
  if (showHz) {
    parts.push(h('div', { class: 'prompt-hz' + ([...item.hz].length > 3 ? ' small' : '') }, item.hz));
    const pinyinAllowed = (!pinyinOptions(q.type) && item.kind !== 'radical') || revealed;
    if (pinyinAllowed && (ctx.showPinyin || revealed)) parts.push(h('div', { class: 'prompt-py' }, pinyinFor(item)));
    if (item.kind === 'word' && item.pos && q.type === QT.HZ_TO_MEANING) parts.push(h('div', { class: 'small dim' }, posText(item, ctx.lang)));
    if (revealed && q.type !== QT.HZ_TO_MEANING && q.type !== QT.MEANING_TO_HZ) parts.push(h('div', { class: 'prompt-reveal' }, meaning(item, ctx.lang)));
    if (revealed && ctx.showTrad && item.kind === 'word' && item.tr) parts.push(h('div', { class: 'small dim' }, `${S.traditional}: ${item.tr}`));
  }
  if (canSpeak(item) && (showHz || audioOnly(q.type)) && !(audioOnly(q.type) && !revealed)) parts.push(speakBtn(item.hz));
  return h('div', { class: 'prompt-card' }, parts);
}

function optionButton(q, o, i, answered, sel, onclick) {
  const isCorrect = i === q.correct, isSel = i === sel;
  const cls = !answered ? '' : isCorrect ? ' correct' : isSel ? ' wrong' : '';
  const hz = hanziOptions(q.type);
  return h('button', { class: 'option' + cls, disabled: answered, onclick },
    h('span', { class: hz ? 'opt-hz' : pinyinOptions(q.type) ? 'opt-py' : 'opt-text' }, o.text),
    hz && o.sub && (ctx.showPinyin || answered) ? h('span', { class: 'opt-sub' }, o.sub) : null);
}

// ---------------------------------------------------------------- Level (Lernen)
export function learnQuiz(screen) {
  const S = ctx.S;
  const { mode, stage, level } = screen;
  if (!screen.ss) {
    const r = ctx.repo, f = ctx.factory, types = typesFor(mode, ctx.hard), lang = ctx.lang;
    screen.ss = new LearningSession(r.levelItems(mode, stage, level), r.reviewPool(mode, stage, level), types, (it, t) => f.build(it, t, lang));
    screen.slot = ctx.slot(mode);
  }
  const ss = screen.ss;
  const timers = [];
  screen.dispose = () => timers.forEach(clearTimeout);
  const ctl = {
    timers,
    get header() { return S.questionOf(ss.index + 1, ss.total); },
    get progress() { return (ss.index + (ss.answered ? 1 : 0)) / ss.total; },
    get lives() { return Math.max(0, LearningSession.MAX_ERRORS - ss.errors); },
    get note() { return ss.doomed ? S.levelFailedNote : null; },
    get question() { return ss.current; },
    get answered() { return ss.answered; },
    get selected() { return ss.selected },
    answer(i) {
      const ok = ss.answer(i);
      if (!ok) store.addError(screen.slot, ss.current.item.id);
      ctl.redraw(); updateLives();
      if (ok) timers.push(afterSound(() => ctl.next(), audioOnly(ss.current.type) ? 1300 : 800));
    },
    next() {
      timers.forEach(clearTimeout); timers.length = 0;
      if (ss.status === 'IN_PROGRESS') ss.next();
      if (ss.status === 'IN_PROGRESS') return ctl.redraw();
      const passed = ss.status === 'PASSED';
      if (passed) store.markPassed(screen.slot, `${stage}:${level}`);
      ctx.nav.replace({ id: 'learnresult', mode, stage, level, passed, errors: ss.errors, wrong: [...ss.wrongItems] });
    },
  };
  const page = quizView(ctl, S.levelTitle(stage, level), () => leaveConfirm());
  const updateLives = () => {
    const el = page._livesEl; if (!el) return;
    [...el.children].forEach((c, i) => { c.className = i < ctl.lives ? 'heart on' : 'heart'; });
  };
  const leaveConfirm = () => confirmDialog(S.exitTitle, S.exitText, S.exitConfirm, () => ctx.nav.back(), S.stay);
  screen.guard = leaveConfirm;
  return page;
}

// ---------------------------------------------------------------- Marathon
export function marathonQuiz(screen) {
  const S = ctx.S, { mode } = screen;
  const slot = ctx.slot(mode);
  const timers = [];
  screen.dispose = () => timers.forEach(clearTimeout);
  const build = () => {
    const item = ctx.repo.item(Marathon.currentId(screen.m));
    const types = typesFor(mode, ctx.hard);
    screen.q = ctx.factory.build(item, types[Math.floor(Math.random() * types.length)], ctx.lang);
    screen.answered = false; screen.sel = -1;
  };
  if (!screen.q) build();
  const ctl = {
    timers,
    get header() { const m = screen.m; return m.round === 1 ? S.questionOf(m.pos + 1, m.order.length) : S.reviewHeader(m.round, m.pos + 1, m.order.length); },
    get progress() { const m = screen.m; return (m.pos + (screen.answered ? 1 : 0)) / m.order.length; },
    lives: null, note: null,
    get question() { return screen.q; },
    get answered() { return screen.answered; },
    get selected() { return screen.sel; },
    answer(i) {
      if (screen.answered) return;
      screen.answered = true; screen.sel = i;
      const ok = i === screen.q.correct;
      if (!ok) store.addError(slot, screen.q.item.id);
      screen.after = Marathon.answer(screen.m, ok);
      store.saveMarathon(slot, screen.after, Marathon.finished(screen.after));
      ctl.redraw();
      if (ok) timers.push(afterSound(() => ctl.next(), audioOnly(screen.q.type) ? 1300 : 800));
    },
    next() {
      timers.forEach(clearTimeout); timers.length = 0;
      if (!screen.after) return;
      screen.m = screen.after; screen.after = null;
      if (Marathon.finished(screen.m)) {
        const m = screen.m;
        return ctx.nav.replace({ id: 'marathonresult', mode, total: m.total, firstRoundErrors: m.firstRoundErrors, rounds: m.round });
      }
      build(); ctl.redraw();
    },
  };
  return quizView(ctl, `${S.marathon} · ${S.modeTitle(mode)}`, () => ctx.nav.back());
}

// ---------------------------------------------------------------- Fehlerrunde
export function errorsQuiz(screen) {
  const S = ctx.S, { mode } = screen;
  const slot = ctx.slot(mode);
  const timers = [];
  screen.dispose = () => timers.forEach(clearTimeout);
  const build = () => {
    const types = typesFor(mode, ctx.hard);
    screen.q = ctx.factory.build(screen.order[screen.pos], types[Math.floor(Math.random() * types.length)], ctx.lang);
    screen.answered = false; screen.sel = -1;
  };
  if (!screen.q) build();
  const ctl = {
    timers,
    get header() { return S.errorsHeader(screen.pos + 1, screen.order.length, screen.removed); },
    get progress() { return (screen.pos + (screen.answered ? 1 : 0)) / screen.order.length; },
    lives: null, note: null,
    get question() { return screen.q; },
    get answered() { return screen.answered; },
    get selected() { return screen.sel; },
    answer(i) {
      if (screen.answered) return;
      screen.answered = true; screen.sel = i;
      const ok = i === screen.q.correct;
      if (ok) { screen.removed++; store.removeError(slot, screen.q.item.id); }
      ctl.redraw();
      if (ok) timers.push(afterSound(() => ctl.next(), audioOnly(screen.q.type) ? 1300 : 800));
    },
    next() {
      timers.forEach(clearTimeout); timers.length = 0;
      if (!screen.answered) return;
      if (screen.pos + 1 >= screen.order.length) {
        return ctx.nav.replace({ id: 'errorsresult', mode, total: screen.order.length, removed: screen.removed, left: screen.order.length - screen.removed });
      }
      screen.pos++; build(); ctl.redraw();
    },
  };
  return quizView(ctl, `${S.errors} · ${S.modeTitle(mode)}`, () => ctx.nav.back());
}

// ---------------------------------------------------------------- Übungsrunde aus dem Kurs
export function practiceQuiz(screen) {
  const S = ctx.S, { mode } = screen;
  if (!screen.ss) {
    const f = ctx.factory, lang = ctx.lang;
    const all = screen.items.slice();
    const pick = take(all, 20), rest = all.filter((x) => !pick.includes(x));
    screen.ss = new LearningSession(pick, rest.length ? rest : pick, typesFor(mode, ctx.hard), (it, t) => f.build(it, t, lang));
    screen.slot = ctx.slot(mode);
  }
  const ss = screen.ss;
  const timers = [];
  screen.dispose = () => timers.forEach(clearTimeout);
  const ctl = {
    timers,
    get header() { return S.questionOf(ss.index + 1, ss.total); },
    get progress() { return (ss.index + (ss.answered ? 1 : 0)) / ss.total; },
    get lives() { return Math.max(0, LearningSession.MAX_ERRORS - ss.errors); },
    note: null,
    get question() { return ss.current; },
    get answered() { return ss.answered; },
    get selected() { return ss.selected; },
    answer(i) {
      const ok = ss.answer(i);
      if (!ok) store.addError(screen.slot, ss.current.item.id);
      ctl.redraw();
      if (ok) timers.push(afterSound(() => ctl.next(), audioOnly(ss.current.type) ? 1300 : 800));
    },
    next() {
      timers.forEach(clearTimeout); timers.length = 0;
      if (ss.status === 'IN_PROGRESS') ss.next();
      if (ss.status === 'IN_PROGRESS') return ctl.redraw();
      ctx.nav.replace({ id: 'practiceresult', mode, errors: ss.errors, wrong: [...ss.wrongItems] });
    },
  };
  const leave = () => confirmDialog(S.exitTitle, S.exitText, S.exitConfirm, () => ctx.nav.back(), S.stay);
  screen.guard = leave;
  return quizView(ctl, `${S.practiceCourse} · ${S.modeTitle(mode)}`, leave);
}
