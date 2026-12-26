// Ablaufbildschirm für Lektionen, Wiederholung, Tests, Tonübungen und das Tagestraining.
import { h, shuffle } from '../util.js';
import { ctx } from '../ctx.js';
import { store } from '../store.js';
import { meaning, posText, pinyinOf, loadStrokes } from '../data.js';
import { Sound, afterSound, stop as stopSound } from '../core/audio.js';
import { sylKey, sandhiHint } from '../core/syllable.js';
import { markKey } from '../core/tones.js';
import { pathStore, dayKey } from '../core/state.js';
import { OrderCheck, SpeechMatch } from '../lesson.js';
import { Recognizer } from '../tts.js';
import { WriteSession } from '../strokes.js';
import { StrokeCanvas } from './strokecanvas.js';
import { scaffold, progress, btn, confirmDialog, pinyinText } from './common.js';
import { annotate, pinyinOfText, readingsFrom } from './hanzi.js';
import { sentence, syllableRow, openWord, openChar, toneShape, toneName, coloredSyl } from './tap.js';

const NOT_SCORED = new Set(['teach', 'radical', 'char', 'section', 'note', 'info', 'examples', 'rule', 'dialog', 'speak', 'lessonEnd']);
const ENCOURAGE = ['Richtig!', 'Genau!', 'Sehr gut!', 'Stimmt!'];

const newSegment = () => ({ total: 0, correct: 0, cards: new Map(), radicals: new Set() });

/**
 * screen: {id:'runner', title, steps, kind, onDone?}
 * Der Zustand bleibt im screen-Objekt, damit er ein Neuzeichnen übersteht.
 */
export function runnerScreen(screen) {
  const run = (screen.run ||= {
    queue: screen.steps.slice(), index: 0, seg: newSegment(), repeated: new Set(), results: [], reviews: 0, newWords: 0,
    started: Date.now(), stepStart: Date.now(),
  });
  // nach einer Unterbrechung: eine schon beantwortete Aufgabe nicht noch einmal zeigen
  if (run.queue[run.index]?._answered) run.index++;
  const host = h('div', { class: 'step-host' });
  const bar = h('div');
  const timers = [];
  screen.dispose = () => { timers.forEach(clearTimeout); stopSound(); screen.cleanup?.(); };
  const pause = () => {
    if (screen.pauseKey && run.index < run.queue.length) ctx.paused = { key: screen.pauseKey, screen, day: dayKey(), lessons: Object.keys(pathStore.state.lessons).length };
  };
  const leave = () => confirmDialog('Training verlassen?', screen.pauseKey ? 'Du kannst später an dieser Stelle weitermachen, solange die App geöffnet bleibt.' : 'Abgeschlossene Teile bleiben gespeichert.',
    'Verlassen', () => { pause(); ctx.nav.back(); }, 'Bleiben');
  screen.guard = leave;

  const api = {
    later: (fn, ms) => timers.push(setTimeout(fn, ms)),
    /** Von selbst weiter, sobald die Aufnahme zu Ende ist */
    autoNext: (ms) => timers.push(afterSound(() => api.next(), ms)),
    /** Vorgestellte Bausteine merken, damit sie als Karte in die Wiederholung kommen */
    radical: (key) => run.seg.radicals.add(key),
    /** Antwort verbuchen; hinted = mit Hilfe/zweiter Versuch */
    answer(step, ok, hinted = false) {
      if (step._answered) return;
      step._answered = true;
      const first = !step._repeat;
      if (first && !NOT_SCORED.has(step.t)) {
        run.seg.total++;
        if (ok && !hinted) run.seg.correct++;
        if (step.card) run.seg.cards.set(step.card, (run.seg.cards.get(step.card) ?? true) && ok && !hinted);
        if (step.review && step.card) { ctx.flow.rateReview(step.card, ok, hinted); run.reviews++; }
        if (step.contrast) pathStore.toneResult(step.contrast, ok);
        if (step.dailyTone) pathStore.addActivity({ tones: 1 });
        if (step.baseline) { run.baselineN = (run.baselineN || 0) + 1; run.baselineOk = (run.baselineOk || 0) + (ok ? 1 : 0); }
      }
      // Falsches kommt am Ende des Abschnitts noch einmal (nicht in Tests)
      if (!ok && first && !step.test && !step.baseline && !NOT_SCORED.has(step.t) && step.t !== 'write') {
        let end = run.index + 1;
        while (end < run.queue.length && !['lessonEnd', 'section'].includes(run.queue[end].t)) end++;
        const copy = { ...step, _repeat: true, _answered: false };
        run.queue.splice(end, 0, copy);
      }
    },
    next() {
      timers.forEach(clearTimeout); timers.length = 0;
      screen.cleanup?.(); screen.cleanup = null;
      const seconds = Math.min(60, (Date.now() - run.stepStart) / 1000);
      pathStore.addActivity({ seconds, reviews: run.queue[run.index]?.review && !run.queue[run.index]._repeat ? 1 : 0 });
      run.index++;
      show();
    },
  };

  function show() {
    run.stepStart = Date.now();
    const step = run.queue[run.index];
    bar.replaceChildren(progress(run.queue.length ? run.index / run.queue.length : 1));
    if (!step) return finish();
    if (step.t === 'lessonEnd') {
      const result = ctx.flow.finishLesson(step, run.seg);
      run.results.push({ step, ...result });
      run.newWords += result.newWords;
      if (result.newWords) pathStore.addActivity({ words: result.newWords });
      run.seg = newSegment();
      run.index++;
      return show();
    }
    // Ergebnisse früherer Abschnitte (Töne, Wiederholung) zählen nicht zur nächsten Lektion
    if (step.t === 'section') run.seg = newSegment();
    host.replaceChildren(STEPS[step.t](step, api, screen));
    window.scrollTo(0, 0);
  }

  function finish() {
    if (run.baselineN) pathStore.addBaseline(run.baselineOk, run.baselineN);
    if (ctx.paused?.screen === screen) ctx.paused = null;
    const top = ctx.nav.top();
    if (top === screen) ctx.nav.replace({ id: 'summary', run, kind: screen.kind, title: screen.title });
  }

  show();
  return scaffold({
    title: screen.title, hardChip: false, themeToggle: false,
    left: h('button', { class: 'icon-btn', onclick: leave, 'aria-label': 'Schließen' }, '✕'),
  }, h('div', { class: 'run' }, bar, host));
}

// ---------------------------------------------------------------- Bausteine
const frame = (content, bottom) => h('div', { class: 'step' }, h('div', { class: 'step-body stack' }, content), h('div', { class: 'step-bottom' }, bottom));
const title = (t) => h('div', { class: 'step-title' }, t);
const nextBtn = (api, label = 'Weiter') => btn(label, () => api.next(), { cls: 'wide' });
const playRow = (onPlay, onSlow) => h('div', { class: 'row-gap center play-row' },
  h('button', { class: 'icon-btn big', 'aria-label': 'Anhören', onclick: onPlay }, '🔊'),
  onSlow ? h('button', { class: 'chip', onclick: onSlow }, 'langsam') : null);

function feedback(api, step, ok, detail, autoNext = true) {
  const praise = ENCOURAGE[Math.floor(Math.random() * ENCOURAGE.length)];
  if (ok && autoNext) {
    api.autoNext(1100);
    return h('div', { class: 'col' }, h('div', { class: 'feedback good' }, h('b', null, praise), detail ? h('div', null, detail) : null), nextBtn(api));
  }
  return h('div', { class: 'col' },
    h('div', { class: 'feedback ' + (ok ? 'good' : 'bad') }, h('b', null, ok ? praise : 'Nicht ganz'), detail ? h('div', { style: { whiteSpace: 'pre-line' } }, detail) : null,
      !ok && step.rule ? h('div', { class: 'small' }, 'Regel: ', annotate(step.rule, { readings: readingsFrom(step.examples) })) : null),
    nextBtn(api));
}

const optionButton = (content, state, enabled, onclick, big) => h('button', { class: 'option' + (state ? ' ' + state : ''), disabled: !enabled, onclick },
  typeof content === 'string' ? h('span', { class: big ? 'opt-hz' : 'opt-text' }, content) : content);

/** Auswahlaufgabe: head() baut den Aufgabenkopf, render(i) den Inhalt der Antwort i */
function choice(step, api, { head, render, detail, big, onAnswer, autoNext = true }) {
  let sel = -1;
  const body = h('div', { class: 'stack' }), bottom = h('div');
  const draw = () => {
    body.replaceChildren(head(sel), h('div', { class: 'options' }, step.options.map((_, i) => optionButton(render(i),
      sel < 0 ? '' : i === step.correct ? 'correct' : i === sel ? 'wrong' : '', sel < 0, () => {
        sel = i;
        const ok = i === step.correct;
        api.answer(step, ok);
        onAnswer?.(ok);
        draw();
        bottom.replaceChildren(feedback(api, step, ok, detail ? detail(ok) : null, autoNext));
      }, big))));
  };
  draw();
  return frame(body, bottom);
}

/** Richtige Lösung mit Pinyin über den Zeichen */
const solution = (s, de = false) => h('div', { class: 'col' }, sentence(s.t, { size: 20, pinyin: true }), de ? h('div', { class: 'small' }, s.de) : null);
const withPinyin = (hz) => h('span', { class: 'opt-pair' }, h('span', { class: 'opt-hz' }, hz), h('span', { class: 'opt-sub' }, pinyinOfText(hz)));
/** Bezug zum neuen Wort, damit Zeichen und Bausteine nicht ohne Zusammenhang kommen */
const fromWord = (w, c) => w ? h('button', { class: 'tip-box row-gap center from-word', onclick: () => openWord(w) },
  h('span', { class: 'hz-cell' }, w.hz), h('span', { class: 'grow left' }, h('div', { class: 'small' }, c && c.c !== w.hz ? `Aus dem Zeichen ${c.c} im neuen Wort` : 'Aus dem neuen Wort'),
    h('div', null, h('b', null, w.py), ' – ', meaning(w, ctx.lang)))) : null;
const wordLine = (w) => `${w.hz} · ${w.py} · ${meaning(w, ctx.lang)}`;

/** Erklärkarte der Grundlagen (Lektion und Nachschlagen) */
export function infoParts(c) {
  return [title(c.h),
    c.tone ? h('div', { class: 'tone-big' }, toneShape(c.tone), h('span', null, toneName(c.tone))) : null,
    h('p', { class: 'gtext' }, annotate(c.text, { gloss: true })),
    c.play ? h('div', { class: 'chips' }, c.play.map(([key, label]) => h('button', { class: 'chip big', onclick: () => Sound.syllable(key) }, '🔊 ' + label))) : null,
    c.words ? h('div', { class: 'list' }, c.words.map((hz) => ctx.repo.wordByHz.get(hz)).filter(Boolean).map((w) =>
      h('button', { class: 'row-item', onclick: () => openWord(w) }, h('span', { class: 'hz-cell' }, w.hz),
        h('span', { class: 'grow left' }, h('div', null, w.py), h('div', { class: 'small muted' }, meaning(w, ctx.lang) + ' ' + sandhiHint(w.syl, [...w.hz])))))) : null];
}

/** Dialog zum Lesen und Hören (Lektion und Nachschlagen) */
export function dialogView(d) {
  let showDe = false;
  const body = h('div', { class: 'stack' });
  const speakers = [...new Set(d.lines.map((l) => l.s))];
  const textOf = (l) => l.t.map((x) => x[0]).join('');
  const draw = () => body.replaceChildren(title('Dialog: ' + d.title),
    h('div', { class: 'row-gap' }, btn('🔊 Alles abspielen', () => Sound.all(d.lines.map(textOf))),
      h('button', { class: 'chip' + (showDe ? ' on' : ''), onclick: () => { showDe = !showDe; draw(); } }, 'Übersetzung')),
    h('p', { class: 'muted small' }, 'Tippe auf ein Wort, um es zu verstehen.'),
    ...d.lines.map((line) => {
      const left = speakers.indexOf(line.s) % 2 === 0;
      const name = d.names[line.s];
      return h('div', { class: 'bubble-row ' + (left ? 'l' : 'r') }, h('div', { class: 'bubble ' + (left ? 'l' : 'r') },
        h('div', { class: 'grow' }, name ? h('div', { class: 'speaker-name' }, `${name[0]}  ${name[1]}`) : null,
          sentence(line.t, { size: 22 }), showDe ? h('div', { class: 'muted small' }, line.de) : null),
        h('button', { class: 'icon-btn', 'aria-label': 'Anhören', onclick: () => Sound.text(textOf(line)) }, '🔊')));
    }));
  draw();
  return body;
}

// ---------------------------------------------------------------- Schritte
const STEPS = {
  section: (s, api) => frame(h('div', { class: 'stack center-text section-card' }, h('div', { class: 'emoji' }, '→'), h('h2', null, s.title), h('p', { class: 'muted' }, s.text || '')), nextBtn(api, 'Los')),

  note: (s, api) => frame([title(s.title), h('div', { class: 'tip-box' }, s.text)], nextBtn(api)),

  info(step, api) {
    const c = step.card;
    if (c.play) api.later(() => Sound.syllable(c.play[0][0]), 300);
    return frame(infoParts(c), nextBtn(api));
  },

  teach(step, api) {
    const w = step.word, s = step.sentence;
    Sound.word(w.hz);
    const syls = w.syl?.length === [...w.hz].length ? w.syl : [...w.hz].map((c) => ctx.repo.charByC.get(c)?.py?.[0] || '');
    const hint = sandhiHint(syls, [...w.hz]);
    return frame([title('Neues Wort'),
      h('div', { class: 'prompt-card' },
        h('div', { class: 'prompt-py' }, w.syl?.length ? w.syl.map(coloredSyl) : w.py),
        h('div', { class: 'prompt-hz big' }, w.hz),
        h('div', { class: 'prompt-meaning' }, meaning(w, ctx.lang)),
        h('div', { class: 'small dim' }, posText(w, ctx.lang)),
        playRow(() => Sound.word(w.hz), () => Sound.word(w.hz, 0.65))),
      hint ? h('div', { class: 'tip-box' }, hint) : null,
      h('div', { class: 'sheet-label' }, [...w.hz].length > 1 ? 'Silbe für Silbe (antippen)' : 'Antippen für Töne und Bausteine'),
      syllableRow(w.hz, syls),
      s ? h('div', { class: 'card tint col' }, h('div', { class: 'sheet-label' }, 'Im Satz'), sentence(s.t, { size: 22, pinyin: true }),
        h('div', { class: 'row-gap center' }, h('div', { class: 'grow muted small' }, s.de),
          h('button', { class: 'icon-btn', 'aria-label': 'Satz anhören', onclick: () => Sound.text(s.t.map((x) => x[0]).join('')) }, '🔊'))) : null,
    ], nextBtn(api));
  },

  radical(step, api) {
    const r = step.radical;
    api.radical(`r:${r.id}:u`);
    const ex = (r.chars || []).slice(0, 8).map((id) => ctx.repo.charById.get(id)?.c).filter(Boolean);
    api.later(() => Sound.word(r.r), 200);
    return frame([title('Baustein'), fromWord(step.inWord, step.inChar), h('div', { class: 'prompt-card' }, h('div', { class: 'prompt-hz big' }, r.r), h('div', { class: 'prompt-meaning' }, meaning(r, ctx.lang)), r.name ? h('div', { class: 'small dim' }, r.name) : null),
      h('p', { class: 'gtext' }, step.inChar ? `Er steckt in ${step.inChar.c} und in vielen anderen Zeichen und gibt oft einen Hinweis auf die Bedeutung.` : `Dieser Baustein steckt in vielen Zeichen und gibt oft einen Hinweis auf die Bedeutung.`),
      ex.length ? h('div', { class: 'chips' }, ex.map((c) => h('button', { class: 'comp', onclick: () => openChar(c) }, h('span', { class: 'comp-hz' }, c)))) : null], nextBtn(api));
  },

  char(step, api) {
    const c = step.char;
    const box = h('div', { class: 'stroke-box small' });
    let canvas = null;
    loadStrokes(c.c).then((st) => { if (st) { canvas = new StrokeCanvas(st, { showOutline: true }); box.appendChild(canvas.el); canvas.fit(); canvas.animate(); } });
    const comps = ctx.path.radicalsOf(c);
    api.later(() => Sound.word(c.c), 200);
    return frame([title('Neues Schriftzeichen'), fromWord(step.inWord),
      h('div', { class: 'row-gap center' }, h('div', { class: 'sheet-hz' }, c.c),
        h('div', { class: 'grow' }, h('div', { class: 'big-py' }, pinyinText(pinyinOf(c))), h('div', { class: 'big-meaning' }, meaning(c, ctx.lang)), h('div', { class: 'muted small' }, `${c.n} Striche`))),
      box,
      btn('Strichfolge nochmal', () => canvas?.animate(), { kind: 'outline' }),
      comps.length ? h('div', { class: 'col' }, h('div', { class: 'sheet-label' }, 'Besteht aus / enthält'),
        h('div', { class: 'chips' }, comps.map((x) => h('span', { class: 'comp' }, h('span', { class: 'comp-hz' }, x.r), h('span', { class: 'small' }, meaning(x, ctx.lang).slice(0, 24)))))) : null,
    ], nextBtn(api));
  },

  write(step, api, screen) {
    const c = step.char;
    const fromMemory = step.fromMemory ?? false;
    const ws = new WriteSession([c], fromMemory);
    let strokes = null, canvas = null, outlineShown = false;
    const info = h('div'), canvasHost = h('div', { class: 'stroke-host' }), status = h('div', { class: 'center-text write-status' }), buttons = h('div', { class: 'row-gap' }), bottom = h('div');
    const draw = () => {
      info.replaceChildren(h('div', { class: 'card tint row-gap center' }, h('div', { class: 'grow' }, h('div', { class: 'big-py' }, pinyinText(pinyinOf(c))), h('div', { class: 'big-meaning' }, meaning(c, ctx.lang)),
        strokes ? h('div', { class: 'small dim' }, ws.charFinished ? `${strokes.count} Striche` : `Strich ${Math.min(ws.stroke + 1, strokes.count)} von ${strokes.count}`) : null),
      ws.charFinished || !fromMemory ? h('div', { class: 'finished-hz' }, c.c) : null,
      h('button', { class: 'icon-btn', 'aria-label': 'Anhören', onclick: () => Sound.word(c.c) }, '🔊')));
      canvas?.set({ doneStrokes: ws.charFinished ? strokes.count : ws.stroke, showOutline: !fromMemory || outlineShown || ws.charFinished, hintStroke: !ws.charFinished && ws.showStrokeHint ? ws.stroke : null });
      status.className = 'center-text write-status' + (ws.charFinished ? (ws.currentWasWrong ? ' bad' : ' good') : ' muted small');
      status.textContent = ws.charFinished ? (ws.currentWasWrong ? 'Geschafft – mit Fehlern' : 'Richtig geschrieben!') : (fromMemory ? 'Schreibe aus dem Gedächtnis' : 'Zeichne die Vorlage nach');
      buttons.replaceChildren(
        btn('▶ Zeigen', () => { ws.useHint(); canvas?.animate(); draw(); }, { kind: 'outline', cls: 'grow', disabled: ws.charFinished }),
        fromMemory ? btn('👁 Vorlage', () => { ws.useHint(); outlineShown = !outlineShown; draw(); }, { kind: 'outline', cls: 'grow', disabled: ws.charFinished }) : null,
        btn('↻ Neu', () => { ws.restartChar(); draw(); }, { kind: 'outline', cls: 'grow', disabled: ws.charFinished || ws.stroke === 0 }));
      bottom.replaceChildren(ws.charFinished ? nextBtn(api) : btn('Überspringen', () => api.next(), { kind: 'outline', cls: 'wide' }));
    };
    loadStrokes(c.c).then((st) => {
      if (!st) return api.next();
      strokes = st;
      canvas = new StrokeCanvas(st, { showOutline: !fromMemory, onStroke: (pts, cv) => {
        const res = ws.onStroke(pts, strokes);
        if (res === 'WRONG') cv.flash(pts);
        if (res === 'CHAR_DONE') { api.answer(step, !ws.currentWasWrong); Sound.word(c.c); }
        draw();
      } });
      canvasHost.appendChild(canvas.el); canvas.fit(); draw();
    });
    screen.cleanup = () => canvas?.destroy();
    draw();
    return frame([title(step.review ? 'Zeichen schreiben (Wiederholung)' : 'Schreibe das Zeichen'), info, canvasHost, status, buttons], bottom);
  },

  meaning(step, api) {
    const w = step.word;
    if (step.prompt === 'audio') api.later(() => Sound.word(w.hz), 150);
    return choice(step, api, {
      head: (sel) => h('div', { class: 'stack' }, title(step.prompt === 'audio' ? 'Hör zu – was bedeutet das?' : 'Was bedeutet das?'),
        h('div', { class: 'prompt-card' }, step.prompt === 'audio' && sel < 0
          ? playRow(() => Sound.word(w.hz), () => Sound.word(w.hz, 0.65))
          : [h('div', { class: 'prompt-hz' }, w.hz), h('div', { class: 'prompt-py' }, w.py), playRow(() => Sound.word(w.hz))])),
      render: (i) => step.options[i],
      onAnswer: () => step.prompt !== 'audio' && Sound.word(w.hz),
      detail: () => wordLine(w),
    });
  },

  reverse(step, api) {
    const w = step.word;
    return choice(step, api, {
      head: () => h('div', { class: 'stack' }, title('Wie heißt das auf Chinesisch?'), h('div', { class: 'prompt-card' }, h('div', { class: 'prompt-meaning' }, meaning(w, ctx.lang)), h('div', { class: 'small dim' }, posText(w, ctx.lang)))),
      render: (i) => h('span', { class: 'opt-pair' }, h('span', { class: 'opt-hz' }, step.options[i].hz), h('span', { class: 'opt-sub' }, step.options[i].py)),
      onAnswer: () => Sound.word(w.hz),
      detail: () => wordLine(w),
    });
  },

  tonepick(step, api) {
    const w = step.word;
    api.later(() => Sound.word(w.hz), 150);
    return choice(step, api, {
      head: () => h('div', { class: 'stack' }, title('Welche Töne hörst du?'),
        h('div', { class: 'prompt-card' }, h('div', { class: 'prompt-hz' }, w.hz), h('div', { class: 'small dim' }, meaning(w, ctx.lang)), playRow(() => Sound.word(w.hz), () => Sound.word(w.hz, 0.65)))),
      render: (i) => h('span', { class: 'opt-py' }, step.options[i]),
      detail: () => wordLine(w) + (sandhiHint(w.syl, [...w.hz]) ? '\n' + sandhiHint(w.syl, [...w.hz]) : ''),
    });
  },

  radicalq(step, api) {
    const r = step.radical;
    return choice(step, api, {
      head: () => h('div', { class: 'stack' }, title('Was bedeutet dieser Baustein?'), h('div', { class: 'prompt-card' }, h('div', { class: 'prompt-hz big' }, r.r))),
      render: (i) => step.options[i],
      detail: () => `${r.r} · ${meaning(r, ctx.lang)}`,
    });
  },

  gap(step, api) {
    const s = step.sentence;
    let sel = -1, tries = 0;
    const body = h('div', { class: 'stack' }), bottom = h('div'), dead = new Set();
    const text = s.t.map((x) => x[0]).join('');
    const draw = () => {
      const done = sel >= 0;
      body.replaceChildren(title('Welches Wort passt?'),
        h('div', { class: 'card tint col' }, sentence(s.t, { size: 26, blank: step.gap, blankText: done ? step.options[sel] : null, blankClass: !done ? '' : sel === step.correct ? 'ok' : 'bad' }),
          h('div', { class: 'muted small' }, s.de)),
        h('div', { class: 'options' }, step.options.map((o, i) => optionButton(withPinyin(o), done && i === step.correct ? 'correct' : done && i === sel ? 'wrong' : dead.has(i) ? 'wrong' : '', !done && !dead.has(i), () => {
          const ok = i === step.correct;
          if (!ok && step.pattern && tries === 0) {
            // ein Hinweis und ein zweiter Versuch
            tries++; dead.add(i);
            bottom.replaceChildren(h('div', { class: 'feedback neutral' }, h('b', null, 'Noch einmal'), h('div', null, 'Tipp – Satzbauplan: ', annotate(step.pattern, { readings: readingsFrom(step.examples) }))));
            api.answer(step, false);
            step._hinted = true;
            return draw();
          }
          sel = i;
          if (!step._hinted) api.answer(step, ok);
          Sound.text(text);
          draw();
          bottom.replaceChildren(feedback(api, step, ok, ok ? null : solution(s, true), ok));
        }, true))));
    };
    draw();
    return frame(body, bottom);
  },

  build(step, api) {
    const s = step.sentence;
    const pyOf = new Map(s.t.map((x) => [x[0], x[1]]));
    const chosen = [];
    let checked = null, tries = 0;
    const body = h('div', { class: 'stack' }), bottom = h('div');
    const text = s.t.map((x) => x[0]).join('');
    const chip = (word, enabled, faded, fn) => h('button', { class: 'word-chip' + (faded ? ' faded' : ''), disabled: !enabled, onclick: fn },
      h('span', { class: 'tok-py small' }, faded || store.settings.pinyinMode === 'off' ? ' ' : pyOf.get(word) || ''), h('span', { class: 'chip-hz' }, faded ? '　' : word));
    const draw = () => {
      body.replaceChildren(title('Bilde den Satz'), h('div', { class: 'big-meaning' }, s.de),
        h('div', { class: 'answer-line' + (checked === true ? ' good' : checked === false ? ' bad' : '') }, chosen.map((idx) => chip(step.pieces[idx], checked === null, false, () => { chosen.splice(chosen.indexOf(idx), 1); draw(); }))),
        h('div', { class: 'chips' }, step.pieces.map((p, i) => chip(p, !chosen.includes(i) && checked === null, chosen.includes(i), () => { chosen.push(i); draw(); }))));
      if (checked === null && chosen.length === step.pieces.length) {
        bottom.replaceChildren(btn('Prüfen', () => {
          const ok = OrderCheck.isCorrect(chosen.map((i) => step.pieces[i]), step.solution);
          if (!ok && step.pattern && tries === 0) {
            tries++; step._hinted = true; api.answer(step, false);
            chosen.length = 0;
            draw();
            return bottom.replaceChildren(h('div', { class: 'feedback neutral' }, h('b', null, 'Noch einmal'), h('div', null, 'Tipp – Satzbauplan: ', annotate(step.pattern, { readings: readingsFrom(step.examples) }))));
          }
          checked = ok;
          if (!step._hinted) api.answer(step, ok);
          Sound.text(text);
          draw();
          bottom.replaceChildren(feedback(api, step, ok, ok ? null : solution(s), false));
        }, { cls: 'wide' }));
      } else if (checked === null && !bottom.querySelector('.feedback')) bottom.replaceChildren();
    };
    draw();
    return frame(body, bottom);
  },

  comprehend(step, api) {
    const s = step.sentence, text = s.t.map((x) => x[0]).join('');
    api.later(() => Sound.text(text), 150);
    return choice(step, api, {
      head: (sel) => h('div', { class: 'stack' }, title('Hör zu – was wird gesagt?'), h('div', { class: 'prompt-card' }, playRow(() => Sound.text(text)),
        sel >= 0 ? sentence(s.t, { size: 22, pinyin: true }) : null)),
      render: (i) => step.options[i],
      autoNext: false,
    });
  },

  examples(step, api) {
    const list = step.sentences.map((s) => h('div', { class: 'card tint row-gap center' },
      h('div', { class: 'grow' }, sentence(s.t, { size: 22, pinyin: true, highlightFocus: true }), h('div', { class: 'muted small' }, s.de)),
      h('button', { class: 'icon-btn', 'aria-label': 'Anhören', onclick: () => Sound.text(s.t.map((x) => x[0]).join('')) }, '🔊')));
    api.later(() => Sound.all(step.sentences.map((s) => s.t.map((x) => x[0]).join(''))), 300);
    return frame([title('Neue Grammatik: ' + step.title), h('p', { class: 'muted' }, 'Hör dir die Beispiele an. Was fällt dir auf?'), list], nextBtn(api));
  },

  rule(step, api) {
    return frame(ruleCard(step.grammar), nextBtn(api, 'Verstanden – üben'));
  },

  dialog: (step, api) => frame(dialogView(step.dialog), nextBtn(api, 'Weiter zu den Fragen')),

  question(step, api) {
    return choice(step, api, { head: () => h('div', { class: 'stack' }, title('Verständnisfrage'), h('div', { class: 'big-meaning' }, step.q)), render: (i) => step.options[i], autoNext: false });
  },

  speak(step, api) {
    const s = step.sentence, text = s.t.map((x) => x[0]).join('');
    let heard = null, score = -1, unavailable = false, listening = false;
    const body = h('div', { class: 'stack' }), bottom = h('div');
    api.later(() => Sound.text(text), 200);
    const draw = () => {
      body.replaceChildren(title('Sprich den Satz nach'),
        h('div', { class: 'card tint row-gap center' }, h('div', { class: 'grow' }, sentence(s.t, { size: 26, pinyin: true }), h('div', { class: 'muted small' }, s.de)),
          h('button', { class: 'icon-btn', 'aria-label': 'Anhören', onclick: () => Sound.text(text) }, '🔊')),
        store.settings.mic ? h('div', { class: 'col center' }, h('button', { class: 'icon-btn huge' + (listening ? ' rec' : ''), 'aria-label': 'Sprechen', onclick: listen }, '🎤'),
          h('div', { class: 'small' }, listening ? 'Ich höre …' : 'Tippen und sprechen')) : h('p', { class: 'muted' }, 'Sprich den Satz laut nach.'));
      const msgs = [];
      if (score >= 0) msgs.push(h('div', { class: 'feedback ' + (score >= SpeechMatch.GOOD ? 'good' : 'neutral') }, h('b', null, score >= SpeechMatch.GOOD ? 'Gut verstanden!' : 'Fast – probier es noch einmal.'),
        h('div', { class: 'small' }, `Erkannt: ${heard}`)));
      if (unavailable) msgs.push(h('div', { class: 'note-wrong' }, 'Die Spracherkennung ist hier nicht verfügbar. Sprich einfach laut nach.'));
      bottom.replaceChildren(h('div', { class: 'col' }, msgs, nextBtn(api)));
    };
    async function listen() {
      stopSound();
      if (!Recognizer.available()) { unavailable = true; return draw(); }
      listening = true; unavailable = false; draw();
      try {
        const alts = await Recognizer.listen();
        const scored = alts.map((a) => [a, SpeechMatch.score(text, a, (c) => ctx.repo.plainReading(c))]).sort((a, b) => b[1] - a[1]);
        [heard, score] = scored[0];
      } catch (e) { if (['not-allowed', 'unsupported', 'service-not-allowed'].includes(e.message)) unavailable = true; }
      listening = false; draw();
    }
    draw();
    return frame(body, bottom);
  },

  tone(step, api) {
    const play = (rate) => (step.word ? Sound.word(step.word, rate) : Sound.syllable(step.key, rate));
    api.later(() => play(1), 200);
    const right = step.options.indexOf(step.tone);
    const task = { ...step, correct: right };
    return choiceTone(task, step, api, play);
  },

  tonepair(step, api) {
    const w = step.word;
    api.later(() => Sound.word(w.hz), 200);
    const label = (pat) => { const [a, b] = pat.split('-').map(Number); return h('span', { class: 'tone-pair' }, toneShape(a), toneShape(b), h('span', { class: 'small' }, `${a}. + ${b === 5 ? 'neutral' : b + '.'} Ton`)); };
    return choice(step, api, {
      head: () => h('div', { class: 'stack' }, title('Welche zwei Töne hörst du?'), h('div', { class: 'prompt-card' }, playRow(() => Sound.word(w.hz), () => Sound.word(w.hz, 0.65)))),
      render: (i) => label(step.options[i]),
      onAnswer: () => Sound.word(w.hz),
      detail: () => wordLine(w) + (sandhiHint(w.syl, [...w.hz]) ? '\n' + sandhiHint(w.syl, [...w.hz]) : ''),
      autoNext: false,
    });
  },

  sound(step, api) {
    api.later(() => Sound.syllable(step.key), 200);
    return choice(step, api, {
      head: () => h('div', { class: 'stack' }, title('Welche Silbe hörst du?'), h('div', { class: 'prompt-card' }, playRow(() => Sound.syllable(step.key), () => Sound.syllable(step.key, 0.65)))),
      render: (i) => h('span', { class: 'opt-py' }, markKey(step.options[i])),
      detail: (ok) => (ok ? null : 'Vergleiche: ' + step.options.map(markKey).join(' / ')),
    });
  },
};

/** Tonfrage mit Vergleichsmöglichkeit nach der Antwort */
function choiceTone(task, step, api, play) {
  let sel = -1;
  const body = h('div', { class: 'stack' }), bottom = h('div');
  const draw = () => {
    body.replaceChildren(title(step.baseline ? 'Einstufung: Welcher Ton?' : 'Welcher Ton ist das?'),
      h('div', { class: 'prompt-card' }, h('div', { class: 'prompt-py' }, step.base.replace(/v/g, 'ü')), playRow(() => play(1), () => play(0.65))),
      h('div', { class: 'tone-options' }, task.options.map((t, i) => h('button', {
        class: 'option tone-option' + (sel < 0 || step.baseline ? '' : i === task.correct ? ' correct' : i === sel ? ' wrong' : ''), disabled: sel >= 0,
        onclick: () => {
          sel = i;
          const ok = i === task.correct;
          api.answer(step, ok);
          if (step.baseline) return api.autoNext(250);
          draw();
          const compare = h('div', { class: 'chips center' }, task.options.map((o) => h('button', { class: 'chip big', onclick: () => Sound.syllable(step.base + o) }, `🔊 ${markKey(step.base + o)}`)));
          if (ok) api.autoNext(900);
          bottom.replaceChildren(h('div', { class: 'col' }, h('div', { class: 'feedback ' + (ok ? 'good' : 'bad') }, h('b', null, ok ? 'Richtig!' : `Es war der ${step.tone}. Ton: ${markKey(step.key)}`),
            ok ? null : h('div', { class: 'small' }, 'Vergleiche beide:'), ok ? null : compare), btn('Weiter', () => api.next(), { cls: 'wide' })));
          if (!ok) api.later(() => play(1), 300);
        },
      }, toneShape(t), h('span', null, `${t}. Ton`)))));
  };
  draw();
  return frame(body, bottom);
}

export function ruleCard(g) {
  const readings = readingsFrom(g.examples);
  const pattern = h('div', { class: 'pattern' }, g.pattern.split(/(\[[^\]]*\])/).filter(Boolean).map((p) =>
    p.startsWith('[') ? h('span', { class: 'slot' }, annotate(p.slice(1, -1), { readings })) : h('span', null, annotate(p, { readings }))));
  // Bedeutung nur beim ersten Auftreten eines neuen Wortes in der ganzen Erklärung
  const seen = new Set(), gloss = (text) => annotate(text, { gloss: true, seen, readings });
  return h('div', { class: 'stack' }, h('div', { class: 'step-title' }, 'So geht es'), h('h2', null, annotate(g.title, { readings })),
    h('p', { class: 'gtext' }, gloss(g.rule)),
    h('div', { class: 'pattern-box' }, h('div', { class: 'tiny' }, 'Satzbauplan'), pattern),
    g.trap ? h('div', { class: 'tip-box' }, h('b', null, 'Falle für Deutschsprachige: '), gloss(g.trap)) : null,
    g.more ? h('details', null, h('summary', null, 'Mehr erklärt'), h('p', { class: 'gtext' }, gloss(g.more))) : null);
}

// ---------------------------------------------------------------- Abschluss
export function summaryScreen({ run, title: t, kind }) {
  const learned = ctx.path.learned(pathStore.state);
  const chapter = ctx.path.currentChapter(pathStore.state);
  const lines = [];
  const test = run.results.find((r) => r.step.testOut || r.step.lesson?.type === 'test' || r.step.lesson?.type === 'mock');
  const need = test?.step.lesson?.type === 'mock' ? 60 : 80;
  const minutes = Math.max(1, Math.round((Date.now() - run.started) / 60000));
  if (run.newWords) lines.push(`${run.newWords} neue Wörter gelernt`);
  if (run.reviews) lines.push(run.reviews === 1 ? '1 Karte wiederholt' : `${run.reviews} Karten wiederholt`);
  const lessons = run.results.filter((r) => r.step.lesson && !['tones', 'mock'].includes(r.step.lesson.type) && r.passed).length;
  if (lessons) lines.push(`${lessons} Lektion${lessons > 1 ? 'en' : ''} abgeschlossen`);
  if (run.baselineN) lines.push(`Ton-Einstufung: ${run.baselineOk} von ${run.baselineN} richtig`);
  lines.push(`Zeit: ${minutes} Min.`);
  const streak = pathStore.streak();
  const next = ctx.path.nextLesson(pathStore.state, store.settings.stage0Skipped);
  // Solange die Grundlagen laufen, zählt deren Meilenstein, nicht der des ersten Kapitels
  const goal = next && !next.chapter ? { title: ctx.path.stage0.title, lessons: ctx.path.stage0.lessons } : chapter;
  const left = goal ? goal.lessons.filter((l) => !pathStore.lessonDone(l.id)).length : 0;
  const passedChapter = test?.passed ? (test.step.testOut || test.step.lesson.chapter) : null;
  return scaffold({ title: t, onBack: () => ctx.nav.goHome(), hardChip: false },
    h('div', { class: 'stack center-text' },
      h('div', { class: 'emoji' }, test && !test.passed ? '💪' : '🎉'),
      h('h2', null, test ? (test.passed ? 'Bestanden!' : 'Noch nicht ganz') : 'Geschafft!'),
      test ? h('p', null, `${Math.round(test.score * 100)} % richtig` + (test.passed ? '' : ` – nötig sind ${need} %. Wiederhole kurz und versuche es erneut.`)) : null,
      passedChapter ? h('div', { class: 'card tint col' }, h('b', null, 'Neu auf deiner Kann-Liste'), h('div', null, passedChapter.cando)) : null,
      h('div', { class: 'card col left-text' }, lines.map((l) => h('div', null, '✓ ' + l))),
      h('div', { class: 'card tint col' }, h('div', null, `${learned.words.size} Wörter · ${learned.chars.size} Zeichen · ${learned.grammar.size} Grammatikpunkte`),
        goal ? h('div', { class: 'small muted' }, `„${goal.title}“: noch ${left} Schritt${left === 1 ? '' : 'e'} bis zum Meilenstein`) : h('div', null, 'Alle Kapitel bestanden!'),
        h('div', { class: 'small muted' }, `Lerntage: ${streak.total} · Serie: ${streak.current}`)),
      kind === 'daily' || kind === 'lesson' ? btn('Weiterlernen', () => ctx.continuePath(), {}) : null,
      btn('Zum Start', () => ctx.nav.goHome(), { kind: 'outline' })));
}
