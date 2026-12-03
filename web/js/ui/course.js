// Kurs, Grammatik-Trainer, Wiederholung und der Ablauf der Übungen.
import { h, shuffle, epochDay, take } from '../util.js';
import { ctx } from '../ctx.js';
import { store } from '../store.js';
import { LessonRun, Srs, OrderCheck, SpeechMatch } from '../lesson.js';
import { QT, audioOnly } from '../questions.js';
import { meaning, posText, pinyinOf, loadStrokes } from '../data.js';
import { radicalsOf } from '../learned.js';
import { WriteSession } from '../strokes.js';
import { StrokeCanvas } from './strokecanvas.js';
import { Speaker, Recognizer } from '../tts.js';
import { scaffold, progress, btn, speakBtn, bigPlay, pinyinWord, pinyinText, sentenceView, confirmDialog } from './common.js';

/** Pinyin eines Wortes, Zeichens oder Bausteins als farbiges Element */
const itemPinyin = (it) => (it.kind === 'word' ? pinyinWord(it) : pinyinText(pinyinOf(it)));

const today = () => epochDay();
export const dueKeys = () => Srs.due(Object.entries(store.srs).map(([key, v]) => ({ key, ...v })), today()).map((i) => i.key);
export const nextLesson = () => ctx.repo.course.nextLesson(store.lessonsDone);

// ---------------------------------------------------------------- Start der Läufe
export function startLesson(id) {
  const l = ctx.repo.course.lessonById.get(id); if (!l) return;
  startRun('LESSON', id, ctx.builder.lesson(l, ctx.lang));
}
export function startGrammar(id) {
  const g = ctx.repo.course.grammarById.get(id); if (!g) return;
  startRun('GRAMMAR', id, ctx.builder.grammarPractice(g));
}
/** Grammatik-Trainer: gemischte Runde aus allem, was im Kurs an Grammatik vorkam */
export function startGrammarMix() {
  const ids = [...ctx.learned().grammar];
  if (!ids.length) return;
  const keys = take(shuffle(ids), 10).map((g) => 'g:' + g);
  startRun('REVIEW', 'grammar', shuffle(ctx.builder.review(keys, ctx.lang)));
}

export function startReview() {
  const keys = take(dueKeys(), Srs.SESSION_SIZE);
  if (!keys.length) return;
  startRun('REVIEW', '', shuffle(ctx.builder.review(keys, ctx.lang)));
}
function startRun(kind, id, steps) {
  const screen = { id: 'run', kind, runId: id, run: new LessonRun(steps) };
  const top = ctx.nav.top();
  if (top.id === 'runresult' || top.id === 'grammardetail') ctx.nav.replace(screen); else ctx.nav.push(screen);
}

function finishRun(screen) {
  const r = screen.run, t = today(), kind = screen.kind, id = screen.runId;
  const srs = store.srs;
  const updates = [];
  for (const [key, ok] of r.srsResults) {
    const ex = srs[key];
    if (ex) updates.push(Srs.answer({ key, ...ex }, ok, t));
    else if (kind !== 'REVIEW') updates.push(Srs.learned(key, t));
  }
  let learned = 0;
  if (kind === 'LESSON') {
    const l = ctx.repo.course.lessonById.get(id);
    const keys = l ? ctx.builder.lessonKeys(l) : [];
    keys.filter((k) => !srs[k] && !updates.some((u) => u.key === k)).forEach((k) => updates.push(Srs.learned(k, t)));
    learned = keys.length;
    store.markLessonDone(id);
  } else if (kind === 'GRAMMAR') {
    if (!srs['g:' + id] && !updates.some((u) => u.key === 'g:' + id)) updates.push(Srs.learned('g:' + id, t));
    learned = 1;
    store.markGrammarDone(id);
  } else learned = r.srsResults.size;
  store.putSrs(updates);
  ctx.nav.replace({ id: 'runresult', kind, runId: id, accuracy: r.accuracy, learned });
}

// ---------------------------------------------------------------- Startseiten-Karte
export function courseHomeCard() {
  const S = ctx.S, c = ctx.repo.course;
  const next = nextLesson();
  const done = store.lessonsDone.size;
  const due = dueKeys().length;
  const tile = (title, sub, icon, onclick, hl) => h('button', { class: 'small-tile' + (hl ? ' hl' : ''), onclick }, h('b', null, `${icon} ${title}`), h('span', { class: 'small' }, sub));
  return h('div', { class: 'course-card' },
    h('div', { class: 'row-gap center' }, h('b', { class: 'card-title grow' }, '🎓 ' + S.course), h('span', { class: 'small' }, S.lessonsDone(done, c.lessons.length))),
    progress(done / c.lessons.length, 'light'),
    next ? [
      h('div', { class: 'small' }, `${S.chapterLabel(next.chapterId)} · ${c.chapterById.get(next.chapterId)?.title || ''}`),
      h('div', { class: 'course-next' }, `${S.lessonLabel(next.index)}: ${next.title}`),
      h('button', { class: 'btn invert wide', onclick: () => startLesson(next.id) }, '▶ ' + S.continueLearning),
    ] : h('div', { class: 'course-next' }, S.courseDone),
    h('div', { class: 'grid2 tight' },
      tile(S.review, S.dueCount(due), '↻', () => due > 0 && startReview(), due > 0),
      tile(S.grammar, S.grammarDone(store.grammarDone.size, c.grammar.length), '✓', () => ctx.nav.push({ id: 'grammarlist' }))),
    h('button', { class: 'btn outline-light wide', onclick: () => ctx.nav.push({ id: 'course' }) }, `${S.course} · ${S.lessonsDone(done, c.lessons.length)}`));
}

// ---------------------------------------------------------------- Kursübersicht
export function courseScreen(screen) {
  const S = ctx.S, c = ctx.repo.course;
  const done = store.lessonsDone, next = nextLesson();
  if (screen.open === undefined) screen.open = next ? next.chapterId : c.chapters[0].id;
  const list = h('div', { class: 'stack' });
  const draw = () => {
    list.replaceChildren(h('p', { class: 'muted' }, S.courseDesc));
    let lastHsk = 0;
    for (const ch of c.chapters) {
      if (ch.hsk !== lastHsk) { lastHsk = ch.hsk; list.appendChild(h('h2', { class: 'hsk-head' }, 'HSK ' + ch.hsk)); }
      const chDone = ch.lessons.filter((l) => done.has(l.id)).length;
      const open = screen.open === ch.id;
      list.appendChild(h('div', { class: 'card col nopad' },
        h('button', { class: 'chapter-head', onclick: () => { screen.open = open ? '' : ch.id; draw(); } },
          h('span', { class: 'badge-circle' + (chDone === ch.lessons.length ? ' done' : '') }, ch.id.slice(1).replace(/^0+/, '')),
          h('span', { class: 'grow left' }, h('div', { class: 'card-title' }, ch.title), h('div', { class: 'small muted' }, ch.desc), h('div', { class: 'tiny muted' }, `${chDone} / ${ch.lessons.length}`))),
        open ? ch.lessons.map((l) => {
          const isDone = done.has(l.id), isNext = next && next.id === l.id;
          const ws = l.wordIds.slice(0, 6).map((id) => ctx.repo.wordById.get(id)?.hz).filter(Boolean).join(' ');
          return h('button', { class: 'lesson-row' + (isNext ? ' next' : ''), onclick: () => startLesson(l.id) },
            h('span', { class: 'ico lesson-ico' + (isDone ? ' done' : isNext ? ' next' : '') }, isDone ? '✓' : '▶'),
            h('span', { class: 'grow left' }, h('div', null, `${S.lessonLabel(l.index)}: ${l.title}`), h('div', { class: 'small muted' }, ws)), h('span', { class: 'ico' }, '→'));
        }) : null));
    }
  };
  draw();
  return scaffold({ title: S.course }, list);
}

// ---------------------------------------------------------------- Grammatik
export function grammarList() {
  const S = ctx.S, c = ctx.repo.course, done = store.grammarDone;
  return scaffold({ title: S.grammar }, h('div', { class: 'stack' }, h('p', { class: 'muted' }, S.grammarDesc),
    ctx.learned().grammar.size ? btn('▶ ' + S.grammarMix + ' · ' + S.grammarMixDesc(ctx.learned().grammar.size), startGrammarMix) : null,
    [1, 2].map((hsk) => {
      const list = c.grammar.filter((g) => g.hsk === hsk);
      return [h('h2', { class: 'hsk-head' }, `HSK ${hsk} · ${S.grammarDone(list.filter((g) => done.has(g.id)).length, list.length)}`),
        h('div', { class: 'list' }, list.map((g, i) => h('button', { class: 'row-item', onclick: () => ctx.nav.push({ id: 'grammardetail', gid: g.id }) },
          h('span', { class: 'badge-circle small' + (done.has(g.id) ? ' done' : '') }, i + 1),
          h('span', { class: 'grow left' }, h('div', { class: 'medium' }, g.title), h('div', { class: 'small muted' }, g.pattern)))))];
    })));
}

export function grammarDetail({ gid }) {
  const S = ctx.S, c = ctx.repo.course, g = c.grammarById.get(gid);
  const lesson = c.lessonForGrammar(gid);
  return scaffold({ title: S.grammar, bottom: btn(S.practice, () => startGrammar(gid), { cls: 'wide' }) },
    h('div', { class: 'stack' }, grammarCard(g, true),
      lesson ? h('p', { class: 'muted small' }, `${S.inLesson}: ${S.chapterLabel(lesson.chapterId)}, ${S.lessonLabel(lesson.index)} – ${lesson.title}`) : null));
}

export function grammarCard(g, all) {
  const S = ctx.S;
  return h('div', { class: 'stack' },
    h('h2', null, g.title),
    g.pattern ? h('div', { class: 'pattern-box' }, h('div', { class: 'tiny' }, S.pattern), h('div', { class: 'pattern' }, g.pattern)) : null,
    g.text.map((t) => h('p', { class: 'gtext' }, t)),
    h('b', null, S.examplesTitle),
    (all ? g.examples : take(g.examples, 3)).map((ex) => h('div', { class: 'card tint row-gap center' },
      h('div', { class: 'grow' }, sentenceView(ex, { highlight: ex.focus, showPinyin: true }), h('div', { class: 'muted small' }, ex.de)), speakBtn(ex.text))));
}

// ---------------------------------------------------------------- Ergebnis
export function runResult({ kind, runId, accuracy, learned }) {
  const S = ctx.S;
  const next = kind === 'LESSON' ? ctx.repo.course.lessonAfter(runId) : null;
  const title = kind === 'LESSON' ? S.course : kind === 'GRAMMAR' ? S.grammar : S.review;
  return scaffold({ title, onBack: () => ctx.nav.goHome() },
    h('div', { class: 'stack center-text' }, h('div', { class: 'emoji' }, accuracy >= 80 ? '🎉' : '💪'),
      h('h2', null, kind === 'LESSON' ? S.lessonComplete : kind === 'GRAMMAR' ? S.grammarComplete : S.reviewComplete),
      h('p', null, S.accuracy(accuracy)), kind !== 'REVIEW' ? h('p', { class: 'muted' }, S.learnedInfo(learned)) : null,
      next ? btn(`${S.nextLesson2}: ${next.title}`, () => startLesson(next.id)) : null,
      kind === 'GRAMMAR' ? btn(S.toGrammar, () => ctx.nav.openGrammarList(), { kind: 'outline' }) : btn(S.toCourse, () => ctx.nav.openCourse(), { kind: 'outline' }),
      btn(S.home, () => ctx.nav.goHome(), { kind: 'outline' })));
}

// ---------------------------------------------------------------- Lauf
export function runScreen(screen) {
  const S = ctx.S, r = screen.run;
  const stepHost = h('div', { class: 'step-host' });
  const bar = h('div');
  const timers = [];
  screen.dispose = () => { timers.forEach(clearTimeout); Speaker.stop(); };
  const title = screen.kind === 'LESSON' ? ctx.repo.course.lessonById.get(screen.runId)?.title || S.course : screen.kind === 'GRAMMAR' ? S.grammar : screen.runId === 'grammar' ? S.grammarTrainer : S.review;
  const leave = () => confirmDialog(S.leaveLessonTitle, S.leaveLessonText, S.exitConfirm, () => ctx.nav.back(), S.stay);
  screen.guard = leave;

  const api = {
    answer: (ok) => r.answer(ok),
    next() {
      timers.forEach(clearTimeout); timers.length = 0;
      r.next();
      if (r.finished) return finishRun(screen);
      show();
    },
    later: (fn, ms) => timers.push(setTimeout(fn, ms)),
  };
  function show() {
    bar.replaceChildren(progress(r.progress));
    const step = r.current;
    stepHost.replaceChildren(steps[step.t](step, api));
    stepHost.scrollTop = 0;
  }
  show();
  return scaffold({ title, onBack: leave, left: h('button', { class: 'icon-btn', onclick: leave, 'aria-label': S.back }, '✕'), themeToggle: false, hardChip: false },
    h('div', { class: 'run' }, bar, stepHost));
}

// ---- Bausteine der Schritte
const frame = (content, bottom) => h('div', { class: 'step' }, h('div', { class: 'step-body stack' }, content), h('div', { class: 'step-bottom' }, bottom));
const stepTitle = (t) => h('div', { class: 'step-title' }, t);

function feedback(correct, detail, onNext) {
  const S = ctx.S;
  return h('div', { class: 'col' },
    correct === null ? null : h('div', { class: 'feedback ' + (correct ? 'good' : 'bad') }, h('b', null, correct ? S.correct : S.wrong), detail ? h('div', { style: { whiteSpace: 'pre-line' } }, detail) : null),
    btn(S.next, onNext, { cls: 'wide' }));
}
function answerBtn(text, sub, state, enabled, big, onclick) {
  return h('button', { class: 'option' + (state === 1 ? ' correct' : state === 2 ? ' wrong' : ''), disabled: !enabled, onclick },
    h('span', { class: big ? 'opt-hz' : 'opt-text' }, text), sub ? h('span', { class: 'opt-sub' }, sub) : null);
}

const steps = {
  intro(step, api) {
    const w = step.word, S = ctx.S;
    Speaker.speak(w.hz);
    return frame([stepTitle(S.newWords), h('div', { class: 'prompt-card' }, h('div', { class: 'prompt-hz big' }, w.hz), h('div', { class: 'prompt-py' }, pinyinWord(w)),
      h('div', { class: 'prompt-meaning' }, meaning(w, ctx.lang)), w.pos ? h('div', { class: 'small dim' }, posText(w, ctx.lang)) : null,
      ctx.showTrad && w.tr ? h('div', { class: 'small dim' }, `${S.traditional}: ${w.tr}`) : null, speakBtn(w.hz))], feedback(null, null, api.next));
  },

  choice(step, api) {
    const S = ctx.S, q = step.question, item = q.item;
    let sel = -1;
    const host = h('div', { class: 'col' });
    if (q.type === QT.AUDIO_TO_MEANING) Speaker.speak(item.hz);
    const bottom = h('div');
    const draw = () => {
      const card = h('div', { class: 'prompt-card' });
      if (q.type === QT.MEANING_TO_HZ) card.append(h('div', { class: 'prompt-meaning' }, meaning(item, ctx.lang)));
      else if (q.type === QT.AUDIO_TO_MEANING) card.append(bigPlay(item.hz));
      else { card.append(h('div', { class: 'prompt-hz' }, item.hz)); if (ctx.showPinyin || sel >= 0) card.append(h('div', { class: 'prompt-py' }, itemPinyin(item))); }
      if (sel >= 0 && q.type !== QT.HZ_TO_MEANING) card.append(h('div', null, `${item.hz} · ${pinyinOf(item)}`));
      host.replaceChildren(stepTitle(S.prompt(q.type)), card, ...q.options.map((o, i) =>
        answerBtn(o.text, q.type === QT.MEANING_TO_HZ && (ctx.showPinyin || sel >= 0) ? o.sub : null,
          sel < 0 ? 0 : i === q.correct ? 1 : i === sel ? 2 : 0, sel < 0, q.type === QT.MEANING_TO_HZ, () => {
            sel = i; api.answer(i === q.correct); Speaker.speak(item.hz);
            if (i === q.correct) api.later(api.next, 900);
            draw();
          })));
      bottom.replaceChildren(sel >= 0 && sel !== q.correct ? feedback(false, `${item.hz} · ${pinyinOf(item)} · ${meaning(item, ctx.lang)}`, api.next) : '');
    };
    draw();
    return frame(host, bottom);
  },

  /** Neues Zeichen oder neuer Baustein: Strichfolge, Bausteine, Bedeutung */
  charintro(step, api) {
    const S = ctx.S, c = step.char, r = ctx.repo;
    Speaker.speak(c.hz);
    const box = h('div', { class: 'stroke-box small' });
    const strokeChar = c.kind === 'char' ? c : r.charByC.get(c.hz);
    let canvas = null;
    if (strokeChar) loadStrokes(strokeChar.c).then((st) => {
      if (!st || !box.isConnected && !box.parentNode) return;
      canvas = new StrokeCanvas(st, { showOutline: true }); box.appendChild(canvas.el); canvas.fit(); canvas.animate();
    });
    const parts = [stepTitle(c.kind === 'radical' ? S.newComponent : S.newChar),
      h('div', { class: 'prompt-card' },
        h('div', { class: 'prompt-hz big' }, c.hz),
        h('div', { class: 'prompt-py' }, itemPinyin(c)),
        h('div', { class: 'prompt-meaning' }, meaning(c, ctx.lang)),
        c.kind === 'char' ? h('div', { class: 'small dim' }, S.strokesN(c.n)) : null,
        speakBtn(c.hz)), box];
    if (c.kind === 'char') {
      const comps = radicalsOf(r, c);
      if (comps.length) parts.push(h('div', { class: 'col' }, h('b', null, S.components),
        h('div', { class: 'chips' }, comps.map((x) => h('span', { class: 'comp' }, h('span', { class: 'comp-hz' }, x.hz), h('span', { class: 'small' }, meaning(x, ctx.lang).slice(0, 24)))))));
      // Zeichenfamilie: schon gelernte Zeichen mit denselben Bausteinen (gruppiertes Lernen hilft beim Merken)
      const L = ctx.learned();
      const mine = new Set(comps.map((x) => x.r));
      const family = r.chars.filter((o) => o.id !== c.id && L.chars.has(o.id) && radicalsOf(r, o).some((x) => mine.has(x.r))).slice(0, 8);
      if (family.length) parts.push(h('div', { class: 'col' }, h('b', null, S.sameComponent), h('div', { class: 'big-ex' }, family.map((o) => o.c).join(' '))));
      const ex = r.wordsWithChar(c.c, 3);
      if (ex.length) parts.push(h('div', { class: 'col' }, h('b', null, S.examples), ...ex.map((w) => h('div', { class: 'small' }, `${w.hz} · ${w.py} · ${meaning(w, ctx.lang)}`))));
    } else {
      const exs = (c.chars || []).slice(0, 8).map((id) => r.charById.get(id)?.c).filter(Boolean).join(' ');
      if (exs) parts.push(h('div', { class: 'col' }, h('b', null, S.examples), h('div', { class: 'big-ex primary-text' }, exs)));
    }
    return frame(parts, feedback(null, null, api.next));
  },

  /** Zeichen schreiben (nachzeichnen, im schweren Modus aus dem Gedächtnis) */
  charwrite(step, api) {
    const S = ctx.S, c = step.char;
    const ws = new WriteSession([c], ctx.hard);
    let strokes = null, canvas = null, outlineShown = false, answered = false;
    const host = h('div', { class: 'stack' }), canvasHost = h('div', { class: 'stroke-host' }), bottom = h('div'), info = h('div'), status = h('div', { class: 'center-text write-status' }), btns = h('div', { class: 'row-gap' });
    host.append(stepTitle(S.writeChar), info, canvasHost, status, btns);
    const draw = () => {
      info.replaceChildren(h('div', { class: 'card tint row-gap center' }, h('div', { class: 'grow' }, h('div', { class: 'big-py' }, itemPinyin(c)), h('div', { class: 'big-meaning' }, meaning(c, ctx.lang)),
        strokes ? h('div', { class: 'small dim' }, ws.charFinished ? S.strokesN(strokes.count) : S.strokeOf(Math.min(ws.stroke + 1, strokes.count), strokes.count)) : null),
      ws.charFinished ? h('div', { class: 'finished-hz' }, c.c) : null, speakBtn(c.c)));
      if (canvas) canvas.set({ doneStrokes: ws.charFinished ? strokes.count : ws.stroke, showOutline: !ws.fromMemory || outlineShown || ws.charFinished, hintStroke: !ws.charFinished && ws.showStrokeHint ? ws.stroke : null });
      status.className = 'center-text write-status' + (ws.charFinished ? (ws.currentWasWrong ? ' bad' : ' good') : ' muted small');
      status.textContent = ws.charFinished ? (ws.currentWasWrong ? S.withMistakes : S.wellDone) : S.writeHere;
      btns.replaceChildren(
        btn('▶ ' + S.animate, () => { ws.useHint(); canvas && canvas.animate(); draw(); }, { kind: 'outline', cls: 'grow', disabled: ws.charFinished }),
        ws.fromMemory ? btn('👁 ' + S.outline, () => { ws.useHint(); outlineShown = !outlineShown; draw(); }, { kind: 'outline', cls: 'grow', disabled: ws.charFinished }) : null,
        btn('↻ ' + S.restartChar, () => { if (!answered) { ws.restartChar(); draw(); } }, { kind: 'outline', cls: 'grow', disabled: answered || ws.stroke === 0 }));
      bottom.replaceChildren(ws.charFinished ? feedback(!ws.currentWasWrong, null, api.next) : btn(S.skip, api.next, { kind: 'outline', cls: 'wide' }));
    };
    loadStrokes(c.c).then((st) => {
      if (!st) { api.answer(true); api.next(); return; }
      strokes = st;
      canvas = new StrokeCanvas(st, { showOutline: !ws.fromMemory, onStroke: (pts, cv) => {
        const res = ws.onStroke(pts, strokes);
        if (res === 'WRONG') cv.flash(pts);
        if (res === 'CHAR_DONE' && !answered) { answered = true; api.answer(!ws.currentWasWrong); Speaker.speak(c.c); }
        draw();
      } });
      canvasHost.appendChild(canvas.el); canvas.fit(); draw();
    });
    draw();
    return frame(host, bottom);
  },

  match(step, api) {
    const S = ctx.S, words = step.words;
    const left = shuffle(words), right = shuffle(words);
    const matched = new Set(); let selLeft = -1, wrongFlash = -1, errors = 0, reported = false;
    const host = h('div', { class: 'stack' }), bottom = h('div');
    const draw = () => {
      const done = matched.size === words.length;
      if (done && !reported) { reported = true; api.answer(errors === 0); }
      host.replaceChildren(stepTitle(S.matchPairs), h('div', { class: 'match' },
        h('div', { class: 'col' }, left.map((w) => h('button', { class: 'option' + (matched.has(w.id) ? ' correct' : selLeft === w.id ? ' sel' : ''), disabled: matched.has(w.id), onclick: () => { selLeft = w.id; draw(); } }, h('span', { class: 'opt-hz' }, w.hz)))),
        h('div', { class: 'col' }, right.map((w) => h('button', { class: 'option' + (matched.has(w.id) ? ' correct' : wrongFlash === w.id ? ' wrong' : ''), disabled: matched.has(w.id) || selLeft < 0,
          onclick: () => {
            if (selLeft === w.id) { matched.add(w.id); selLeft = -1; }
            else { errors++; wrongFlash = w.id; api.later(() => { wrongFlash = -1; draw(); }, 600); }
            draw();
          } }, h('span', { class: 'opt-text' }, meaning(w, ctx.lang)))))));
      bottom.replaceChildren(done ? feedback(errors === 0, null, api.next) : '');
    };
    draw();
    return frame(host, bottom);
  },

  dialog(step, api) {
    const S = ctx.S, l = step.lesson;
    let showDe = false;
    const host = h('div', { class: 'stack' });
    const speakers = [...new Set(l.dialog.map((d) => d.speaker))];
    const draw = () => {
      host.replaceChildren(stepTitle(S.dialogTitle),
        l.tip ? h('div', { class: 'tip-box' }, '💡 ' + l.tip) : null,
        h('div', { class: 'row-gap' }, btn('🔊 ' + S.playAll, () => Speaker.speakAll(l.dialog.map((d) => d.sentence.text)), { cls: '' }),
          h('button', { class: 'chip' + (showDe ? ' on' : ''), onclick: () => { showDe = !showDe; draw(); } }, S.showTranslation)),
        h('p', { class: 'muted small' }, S.tapWordHint),
        l.dialog.map((line) => {
          const left = speakers.indexOf(line.speaker) % 2 === 0;
          return h('div', { class: 'bubble-row ' + (left ? 'l' : 'r') }, h('div', { class: 'bubble ' + (left ? 'l' : 'r') },
            h('div', { class: 'grow' },
              line.name ? h('div', { class: 'speaker-name' }, line.name.hz + (ctx.showPinyin ? '  ' + line.name.py : '')) : null,
              sentenceView(line.sentence, { size: 22 }), showDe ? h('div', { class: 'muted small' }, line.sentence.de) : null), speakBtn(line.sentence.text)));
        }));
    };
    draw();
    return frame(host, feedback(null, null, api.next));
  },

  comp(step, api) { return optionsStep(api, ctx.S.comprehension, step.q, step.options, step.correct); },

  tip(step, api) { return frame([h('div', { class: 'step-title' }, ctx.S.grammarTip), grammarCard(step.grammar, false)], feedback(null, null, api.next)); },

  gap(step, api) {
    const S = ctx.S;
    let sel = -1;
    const host = h('div', { class: 'stack' }), bottom = h('div');
    const draw = () => {
      const ok = sel === step.correct;
      host.replaceChildren(stepTitle(S.fillGap),
        h('div', { class: 'card tint col' }, sentenceView(step.sentence, { blank: step.sentence.focus, blankText: sel >= 0 ? step.options[sel] : null,
          blankClass: sel < 0 ? '' : ok ? 'ok' : 'bad', size: 26 }), sel < 0 ? h('div', { class: 'muted small' }, step.sentence.de) : null),
        ...step.options.map((o, i) => {
          const py = ctx.repo.wordByHz.get(o)?.py;
          return answerBtn(o, ctx.showPinyin ? py : null, sel < 0 ? 0 : i === step.correct ? 1 : i === sel ? 2 : 0, sel < 0, true, () => { sel = i; api.answer(i === step.correct); Speaker.speak(step.sentence.text); draw(); });
        }));
      bottom.replaceChildren(sel >= 0 ? feedback(ok, ok ? step.sentence.de : step.sentence.text + '\n' + step.sentence.de, api.next) : '');
    };
    draw();
    return frame(host, bottom);
  },

  order(step, api) {
    const S = ctx.S, sent = step.sentence;
    const pyOf = new Map(sent.words.map((w) => [w.hz, w.py]));
    const chosen = []; let checked = null;
    const host = h('div', { class: 'stack' }), bottom = h('div');
    const chip = (text, enabled, faded, fn) => h('button', { class: 'word-chip' + (faded ? ' faded' : ''), disabled: !enabled, onclick: fn },
      ctx.showPinyin ? h('span', { class: 'tok-py small' }, faded ? ' ' : pyOf.get(text) || '') : null, h('span', { class: 'chip-hz' }, faded ? '　' : text));
    const draw = () => {
      host.replaceChildren(stepTitle(S.buildSentence), h('div', { class: 'big-meaning' }, sent.de),
        h('div', { class: 'answer-line' + (checked === true ? ' good' : checked === false ? ' bad' : '') }, chosen.map((idx) => chip(step.pieces[idx], checked === null, false, () => { chosen.splice(chosen.indexOf(idx), 1); draw(); }))),
        h('div', { class: 'chips' }, step.pieces.map((p, i) => chip(p, !chosen.includes(i) && checked === null, chosen.includes(i), () => { chosen.push(i); draw(); }))));
      bottom.replaceChildren(checked === null
        ? btn(S.check, () => { checked = OrderCheck.isCorrect(chosen.map((i) => step.pieces[i]), step.solution); api.answer(checked); Speaker.speak(sent.text); draw(); }, { cls: 'wide', disabled: chosen.length !== step.pieces.length })
        : feedback(checked, checked ? sent.pinyin : sent.text + '\n' + sent.pinyin, api.next));
    };
    draw();
    return frame(host, bottom);
  },

  listen(step, api) {
    Speaker.speak(step.sentence.text);
    let answered = false;
    return optionsStep(api, ctx.S.listenChoose, null, step.options, step.correct, {
      header: () => h('div', { class: 'col center' }, bigPlay(step.sentence.text), answered ? sentenceView(step.sentence, { showPinyin: true }) : null),
      onAnswered: () => { answered = true; },
    });
  },

  speak(step, api) {
    const S = ctx.S, sent = step.sentence;
    let heard = null, score = -1, unavailable = false, listening = false;
    Speaker.speak(sent.text);
    const host = h('div', { class: 'stack' }), bottom = h('div');
    const draw = () => {
      host.replaceChildren(stepTitle(S.speakTitle),
        h('div', { class: 'card tint row-gap center' }, h('div', { class: 'grow' }, sentenceView(sent, { showPinyin: true, size: 26 }), h('div', { class: 'muted small' }, sent.de)), speakBtn(sent.text)),
        h('div', { class: 'col center' },
          h('button', { class: 'icon-btn huge' + (listening ? ' rec' : ''), 'aria-label': S.speakButton, onclick: listen }, '🎤'),
          h('div', { class: 'small' }, listening ? '…' : score >= 0 ? S.tryAgainSpeak : S.speakButton)));
      const msgs = [];
      if (score >= 0) msgs.push(h('div', { class: 'feedback ' + (score >= SpeechMatch.GOOD ? 'good' : 'neutral') }, h('b', null, score >= SpeechMatch.GOOD ? S.speakGood : S.speakOk),
        h('div', { class: 'small' }, `${S.youSaid}: ${heard}  (${Math.round(score * 100)} %)`)));
      if (unavailable) msgs.push(h('div', { class: 'note-wrong' }, S.noSpeech));
      bottom.replaceChildren(h('div', { class: 'col' }, msgs, btn(score >= 0 ? S.next : S.skip, () => { Speaker.stop(); api.next(); }, { cls: 'wide' })));
    };
    async function listen() {
      Speaker.stop();
      if (!Recognizer.available()) { unavailable = true; return draw(); }
      listening = true; unavailable = false; draw();
      try {
        const alts = await Recognizer.listen();
        const rd = (c) => ctx.repo.plainReading(c);
        const scored = alts.map((a) => [a, SpeechMatch.score(sent.text, a, rd)]).sort((a, b) => b[1] - a[1]);
        heard = scored[0][0]; score = scored[0][1];
      } catch (e) { if (e.message === 'not-allowed' || e.message === 'unsupported' || e.message === 'service-not-allowed') unavailable = true; }
      listening = false; draw();
    }
    draw();
    return frame(host, bottom);
  },
};

function optionsStep(api, title, question, options, correct, extra) {
  let sel = -1;
  const host = h('div', { class: 'stack' }), bottom = h('div');
  const draw = () => {
    host.replaceChildren(stepTitle(title), extra?.header ? extra.header() : null, question ? h('div', { class: 'big-meaning' }, question) : null,
      ...options.map((o, i) => answerBtn(o, null, sel < 0 ? 0 : i === correct ? 1 : i === sel ? 2 : 0, sel < 0, false, () => { sel = i; api.answer(i === correct); extra?.onAnswered?.(); draw(); })));
    bottom.replaceChildren(sel >= 0 ? feedback(sel === correct, sel !== correct ? options[correct] : null, api.next) : '');
  };
  draw();
  return frame(host, bottom);
}
