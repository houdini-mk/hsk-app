// Schreibübung: Strich für Strich, mit Maus, Stift oder Finger.
import { h } from '../util.js';
import { ctx } from '../ctx.js';
import { store } from '../store.js';
import { WriteSession } from '../strokes.js';
import { loadStrokes, meaning, pinyinOf } from '../data.js';
import { Speaker } from '../tts.js';
import { StrokeCanvas } from './strokecanvas.js';
import { scaffold, progress, btn, speakBtn, pinyinText, confirmDialog } from './common.js';

/** screen: {kind:'LEARN'|'ERRORS', stage, level, items?, ws?, removed?} */
export function writeScreen(screen) {
  const S = ctx.S;
  const slot = ctx.slot('WRITE');
  if (!screen.ws) screen.ws = new WriteSession(screen.items, ctx.hard);
  const w = screen.ws;
  const root = h('div', { class: 'write' });
  let canvas = null, curId = null, strokes = null, outlineShown = false, token = 0;

  const title = screen.kind === 'LEARN' ? S.levelTitle(screen.stage, screen.level) : screen.kind === 'PRACTICE' ? `${S.practiceCourse} · ${S.modeTitle('WRITE')}` : `${S.errors} · ${S.modeTitle('WRITE')}`;
  const leave = () => confirmDialog(S.exitTitle, S.exitText, S.exitConfirm, () => ctx.nav.back(), S.stay);
  screen.guard = leave;
  const livesEl = screen.kind !== 'ERRORS' ? h('span', { class: 'lives' }, [0, 1, 2].map(() => h('span', { class: 'heart' }, '♥'))) : null;
  const updateLives = () => { if (livesEl) [...livesEl.children].forEach((c, i) => { c.className = i < Math.max(0, WriteSession.MAX_ERRORS - w.errors) ? 'heart on' : 'heart'; }); };

  const info = h('div', { class: 'write-info' });
  const canvasHost = h('div', { class: 'stroke-host' });
  const status = h('div', { class: 'center-text write-status' });
  const buttons = h('div', { class: 'row-gap' });
  const bottom = h('div', { class: 'bottom-slot' });
  const header = h('div', { class: 'muted' });
  const bar = h('div');

  root.append(header, bar, info, canvasHost, status, buttons);

  async function loadChar() {
    const c = w.current;
    const my = ++token;
    outlineShown = false; strokes = null;
    canvasHost.replaceChildren();
    if (canvas) canvas.destroy();
    canvas = null; curId = c.id;
    Speaker.speak(c.c);
    const st = await loadStrokes(c.c);
    if (my !== token || !st) return;
    strokes = st;
    canvas = new StrokeCanvas(st, { showOutline: !w.fromMemory, onStroke: (pts, cv) => onUserStroke(pts, cv) });
    canvasHost.appendChild(canvas.el);
    canvas.fit();
    refresh();
  }

  function onUserStroke(pts, cv) {
    const res = w.onStroke(pts, strokes);
    if (res === 'WRONG') cv.flash(pts);
    if (res === 'CHAR_DONE') {
      const c = w.current;
      if (screen.kind === 'ERRORS') {
        if (w.currentWasWrong) store.addError(slot, c.id); else { screen.removed++; store.removeError(slot, c.id); }
      } else if (w.currentWasWrong) store.addError(slot, c.id);
      Speaker.speak(c.c);
    }
    refresh();
  }

  function refresh() {
    const c = w.current;
    header.textContent = S.charOf(w.index + 1, w.total);
    bar.replaceChildren(progress((w.index + (w.charFinished ? 1 : 0)) / w.total));
    updateLives();
    const count = strokes ? strokes.count : 0;
    info.replaceChildren(
      h('div', { class: 'card tint col' },
        h('div', { class: 'row-gap center' },
          h('div', { class: 'grow' },
            h('div', { class: 'big-py' }, pinyinText(pinyinOf(c))), h('div', { class: 'big-meaning' }, meaning(c, ctx.lang)),
            strokes ? h('div', { class: 'small dim' }, w.charFinished ? S.strokesN(count) : S.strokeOf(Math.min(w.stroke + 1, count), count)) : null),
          w.charFinished ? h('div', { class: 'finished-hz' }, c.c) : null, speakBtn(c.c))),
      w.doomed ? h('div', { class: 'note-wrong' }, S.levelFailedNote) : null);
    if (canvas) canvas.set({
      doneStrokes: w.charFinished ? count : w.stroke,
      showOutline: !w.fromMemory || outlineShown,
      hintStroke: !w.charFinished && w.showStrokeHint ? w.stroke : null,
    });
    if (w.charFinished) {
      const ok = !w.currentWasWrong;
      status.className = 'center-text write-status ' + (ok ? 'good' : 'bad');
      status.textContent = ok ? S.wellDone : S.withMistakes;
    } else { status.className = 'center-text write-status muted small'; status.textContent = S.writeHere; }
    buttons.replaceChildren(
      btn('▶ ' + S.animate, () => { w.useHint(); canvas && canvas.animate(); refresh(); }, { kind: 'outline', cls: 'grow' }),
      w.fromMemory ? btn('👁 ' + S.outline, () => { w.useHint(); outlineShown = !outlineShown; refresh(); }, { kind: 'outline', cls: 'grow' }) : null,
      btn('↻ ' + S.restartChar, () => { w.restartChar(); refresh(); }, { kind: 'outline', cls: 'grow', disabled: !(w.stroke > 0 || w.charFinished) }));
    bottom.replaceChildren(w.charFinished ? btn(S.next, next, { cls: 'wide' }) : '');
    if (curId !== c.id) loadChar();
  }

  function next() {
    w.next();
    if (w.status === 'IN_PROGRESS') { refresh(); return; }
    if (screen.kind === 'ERRORS') {
      return ctx.nav.replace({ id: 'errorsresult', mode: 'WRITE', total: w.total, removed: screen.removed, left: w.total - screen.removed });
    }
    const passed = w.status === 'PASSED';
    if (screen.kind === 'PRACTICE') return ctx.nav.replace({ id: 'practiceresult', mode: 'WRITE', errors: w.errors, wrong: [...w.wrongItems] });
    if (passed) store.markPassed(slot, `${screen.stage}:${screen.level}`);
    ctx.nav.replace({ id: 'learnresult', mode: 'WRITE', stage: screen.stage, level: screen.level, passed, errors: w.errors, wrong: [...w.wrongItems] });
  }

  refresh();
  return scaffold({ title, onBack: leave, themeToggle: false, hardChip: false, actions: livesEl, bottom }, root);
}
