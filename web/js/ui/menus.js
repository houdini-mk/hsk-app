// Startseite, Stufen, Level, Vorschau, Zeichen-Detail, Ergebnisse, Marathon-Einrichtung, Fehlerliste.
import { h } from '../util.js';
import { ctx } from '../ctx.js';
import { store } from '../store.js';
import { stagesOf, MODES, meaning, pinyinOf, componentsOf, loadStrokes } from '../data.js';
import { Speaker } from '../tts.js';
import { scaffold, settingsDialog, progress, btn, itemRow, infoDialog, confirmDialog, pinyinText, speakBtn } from './common.js';
import { courseHomeCard, startGrammarMix } from './course.js';
import { learnedItems } from '../learned.js';
import { StrokeCanvas } from './strokecanvas.js';

const MODE_CLASS = { WORDS: 'lang', TONES: 'lang', CHARS: 'script', RADICALS: 'script', WRITE: 'script' };

// ---------------------------------------------------------------- Start
export function home() {
  const S = ctx.S;
  const L = ctx.learned();
  const areaHeader = (glyph, title, desc) => h('div', { class: 'area-head' }, h('span', { class: 'area-glyph' }, glyph), h('div', null, h('div', { class: 'area-title' }, title), h('div', { class: 'muted small' }, desc)));
  const grammarNum = L.grammar.size;
  return scaffold({ title: S.appName, left: h('button', { class: 'icon-btn', 'aria-label': S.settings, onclick: settingsDialog }, '⚙') },
    h('div', { class: 'stack' },
      h('p', { class: 'muted' }, S.subtitle),
      courseHomeCard(),
      h('button', { class: 'mode-card collect', onclick: () => ctx.nav.push({ id: 'collection' }) },
        h('div', { class: 'mode-icon' }, '集'),
        h('div', { class: 'grow' }, h('div', { class: 'mode-title' }, S.collection),
          h('div', { class: 'small dim' }, `${L.words.size} ${S.tabWords} · ${L.chars.size} ${S.tabChars} · ${L.radicals.size} ${S.tabComponents} · ${grammarNum} ${S.tabGrammar}`)),
        h('span', { class: 'ico' }, '→')),
      h('div', { class: 'section-label' }, S.trainers + ' – ' + S.collectionDesc),
      h('button', { class: 'mode-card lang', onclick: () => startGrammarMix() },
        h('div', { class: 'mode-icon' }, '法'),
        h('div', { class: 'grow' }, h('div', { class: 'mode-title' }, S.grammarTrainer), h('div', { class: 'small dim' }, grammarNum ? S.grammarMixDesc(grammarNum) : S.nothingLearned)),
        h('span', { class: 'ico' }, '→')),
      areaHeader('说', S.areaLanguage, S.areaLanguageDesc),
      h('div', { class: 'grid2' }, modeCard('WORDS', L), modeCard('TONES', L)),
      areaHeader('写', S.areaScript, S.areaScriptDesc),
      h('div', { class: 'grid2' }, modeCard('CHARS', L), modeCard('RADICALS', L), modeCard('WRITE', L))));
}

function modeCard(mode, L) {
  const S = ctx.S, r = ctx.repo;
  const total = r.itemsOf(mode).length;
  const n = learnedItems(r, mode, L).length;
  return h('button', { class: 'mode-card ' + MODE_CLASS[mode], onclick: () => openMode(mode) },
    h('div', { class: 'mode-icon' }, S.modeIcon(mode)),
    h('div', { class: 'grow' },
      h('div', { class: 'mode-title' }, S.modeTitle(mode)),
      h('div', { class: 'small dim' }, S.modeDesc(mode)),
      total ? progress(n / total, 'thin') : null,
      total ? h('div', { class: 'tiny dim' }, S.learnedCount(n, total)) : null),
    h('span', { class: 'ico' }, '→'));
}

function openMode(mode) {
  const st = stagesOf(mode);
  ctx.nav.push(st.length === 1 ? { id: 'levels', mode, stage: st[0] } : { id: 'stages', mode });
}

// ---------------------------------------------------------------- Stufen
export function stages({ mode }) {
  const S = ctx.S, r = ctx.repo;
  return scaffold({ title: S.modeTitle(mode), actions: h('button', { class: 'icon-btn', onclick: () => infoDialog(S.rulesTitle, S.rules(mode)), 'aria-label': S.rulesTitle }, 'ⓘ') },
    h('div', { class: 'stack' }, practiceCard(mode), h('p', { class: 'muted' }, S.chooseStage),
      stagesOf(mode).map((st) => {
        const n = r.levelCount(mode, st), passed = ctx.passedCount(mode, st), count = r.stageItems(mode, st).length;
        return h('button', { class: 'card clickable', onclick: () => ctx.nav.push({ id: 'levels', mode, stage: st }) },
          h('div', { class: 'grow left' }, h('div', { class: 'card-title' }, S.stageName(st)),
            h('div', { class: 'small muted' }, `${S.itemsCount(mode, count)} · ${S.levelsPassed(passed, n)}`), progress(n ? passed / n : 0, 'thin')),
          h('span', { class: 'ico' }, '→'));
      }),
      extraButtons(mode)));
}

/** Karte „Aus dem Kurs üben“: gemischte Runde mit allem, was der Kurs freigeschaltet hat */
function practiceCard(mode) {
  const S = ctx.S;
  const n = learnedItems(ctx.repo, mode, ctx.learned()).length;
  return h('button', { class: 'card clickable accent', disabled: !n, onclick: () => n && ctx.startPractice(mode) },
    h('div', { class: 'grow left' }, h('div', { class: 'card-title' }, '▶ ' + S.practiceCourse), h('div', { class: 'small' }, n ? S.practiceCourseDesc(n) : S.nothingLearned)),
    h('span', { class: 'ico' }, '→'));
}

function extraButtons(mode) {
  const S = ctx.S;
  const errCount = errorItems(mode).length;
  return h('div', { class: 'row-gap' },
    MODES[mode].hasMarathon ? btn('⏱ ' + S.marathon, () => ctx.nav.push({ id: 'marathonsetup', mode }), { kind: 'outline', cls: 'grow' }) : null,
    btn(`⚠ ${S.errors} · ${errCount}`, () => ctx.nav.push({ id: 'errors', mode }), { kind: 'outline', cls: 'grow' }));
}

export function errorItems(mode) {
  const r = ctx.repo;
  return [...store.errors(mode, ctx.hard)].map((id) => r.item(id)).filter(Boolean).sort((a, b) => a.id - b.id);
}

// ---------------------------------------------------------------- Level
export function levels({ mode, stage }) {
  const S = ctx.S, r = ctx.repo;
  const n = r.levelCount(mode, stage);
  const single = stagesOf(mode).length === 1;
  const tiles = [];
  const L = ctx.learned();
  for (let l = 1; l <= n; l++) {
    const passed = ctx.isPassed(mode, stage, l);
    const items = r.levelItems(mode, stage, l);
    const known = learnedItems(r, mode, L).length ? items.filter((it) => (mode === 'CHARS' || mode === 'WRITE' ? L.chars : mode === 'RADICALS' ? L.radicals : L.words).has(it.id)).length : 0;
    const first = (r.levelItems(mode, stage, l)[0] || {}).hz || '';
    tiles.push(h('button', { class: 'tile' + (passed ? ' passed' : ''), onclick: () => ctx.nav.push({ id: 'preview', mode, stage, level: l }) },
      h('b', null, l), h('span', { class: 'small' }, [...first].slice(0, 3).join('')), known ? h('span', { class: 'tiny' }, `${known}/${items.length}`) : null));
  }
  return scaffold({ title: single ? S.modeTitle(mode) : `${S.modeTitle(mode)} · ${S.stageName(stage)}`,
    actions: h('button', { class: 'icon-btn', onclick: () => infoDialog(S.rulesTitle, S.rules(mode)), 'aria-label': S.rulesTitle }, 'ⓘ') },
  h('div', { class: 'stack' }, single ? practiceCard(mode) : null, h('p', { class: 'muted' }, S.levelsPassed(ctx.passedCount(mode, stage), n)),
    h('div', { class: 'tiles' }, tiles), single ? extraButtons(mode) : null));
}

// ---------------------------------------------------------------- Vorschau
export function preview({ mode, stage, level }) {
  const S = ctx.S, r = ctx.repo;
  const items = r.levelItems(mode, stage, level);
  return scaffold({ title: S.levelTitle(stage, level), bottom: btn(mode === 'WRITE' ? S.startWriting : S.startLevel, () => ctx.startLevel(mode, stage, level), { cls: 'wide' }) },
    h('div', { class: 'stack' }, h('p', { class: 'muted small' }, S.previewHint), h('div', { class: 'list' }, items.map(itemRow))));
}

// ---------------------------------------------------------------- Zeichen im Detail
export function charDetail({ charId }) {
  const S = ctx.S, r = ctx.repo, lang = ctx.lang;
  const c = r.charById.get(charId);
  const box = h('div', { class: 'stroke-box' });
  let canvas = null;
  loadStrokes(c.c).then((st) => {
    if (!st) return;
    canvas = new StrokeCanvas(st, { showOutline: true });
    box.appendChild(canvas.el); canvas.fit();
    canvas.animate();
  });
  Speaker.speak(c.c);
  const comps = componentsOf(c);
  const compList = [...comps, ...(c.rad && !comps.includes(c.rad) ? [c.rad] : [])];
  return scaffold({ title: c.c, themeToggle: false },
    h('div', { class: 'stack' },
      h('div', { class: 'row-gap center' }, h('div', { class: 'grow' }, h('div', { class: 'big-py' }, pinyinText(pinyinOf(c))), h('div', { class: 'big-meaning' }, meaning(c, lang)),
        h('div', { class: 'muted small' }, `HSK ${c.hsk} · ${S.strokesN(c.n)}`)), speakBtn(c.c, true)),
      box,
      btn(`${S.strokeOrder} · ${S.play}`, () => canvas && canvas.animate(), { kind: 'outline' }),
      compList.length ? h('h3', null, S.components) : null,
      h('div', { class: 'chips' }, compList.map((comp) => {
        const asChar = r.charByC.get(comp);
        const mean = r.radicalByR.get(comp) ? meaning(r.radicalByR.get(comp), lang) : asChar ? meaning(asChar, lang) : '';
        const can = asChar && asChar.id !== c.id;
        return h('button', { class: 'comp', disabled: !can, onclick: () => ctx.nav.push({ id: 'chardetail', charId: asChar.id }) },
          h('span', { class: 'comp-hz' }, comp), mean ? h('span', { class: 'small' }, mean.slice(0, 24)) : null,
          comp === c.rad ? h('span', { class: 'tiny primary-text' }, '· ' + S.radical) : null);
      })),
      c.ety ? [h('h3', null, S.origin), h('p', { class: 'muted' }, c.ety)] : null,
      r.wordsWithChar(c.c).length ? [h('h3', null, S.examples), h('div', { class: 'list' }, r.wordsWithChar(c.c).map(itemRow))] : null));
}

// ---------------------------------------------------------------- Ergebnisse
export function learnResult({ mode, stage, level, passed, errors, wrong }) {
  const S = ctx.S;
  const next = ctx.repo.nextLevel(mode, stage, level);
  return scaffold({ title: S.levelTitle(stage, level), onBack: () => ctx.nav.backToLevels(mode, stage) },
    h('div', { class: 'stack center-text' },
      h('div', { class: 'emoji' }, passed ? '🎉' : '😕'),
      h('h2', null, passed ? S.levelPassed : S.levelFailed),
      h('p', { class: 'muted' }, S.errorsCount(errors)),
      wrong.length ? h('div', { class: 'card left-text' }, h('b', null, S.wrongTitle), h('div', { class: 'list' }, wrong.map(itemRow))) : null,
      passed && next ? btn(S.nextLevel, () => ctx.openNextLevel(mode, stage, level)) : null,
      passed ? btn(S.playAgain, () => ctx.startLevel(mode, stage, level), { kind: 'outline' }) : btn(S.tryAgain, () => ctx.startLevel(mode, stage, level)),
      btn(S.toLevels, () => ctx.nav.backToLevels(mode, stage), { kind: 'outline' })));
}

// ---------------------------------------------------------------- Marathon
export function marathonSetup(screen) {
  const { mode } = screen;
  const S = ctx.S, r = ctx.repo;
  const saved = store.marathon(mode, ctx.hard);
  const selected = new Set();
  const learnedIds = new Set(learnedItems(r, mode, ctx.learned()).map((x) => x.id));
  screen.onlyLearned ??= learnedIds.size > 0;
  const stageIds = (st) => r.stageItems(mode, st).filter((x) => !screen.onlyLearned || learnedIds.has(x.id));
  const wrap = h('div', { class: 'stack' });
  const draw = () => {
    wrap.replaceChildren(h('p', { class: 'muted' }, S.marathonDesc(mode)));
    if (saved) {
      wrap.appendChild(h('div', { class: 'card col' },
        h('b', { class: 'card-title' }, S.savedMarathon),
        h('div', null, S.stagesLabel(saved.stages.map((s) => S.stageName(s)).join(', '))),
        h('div', null, S.marathonPos(saved.round, saved.pos, saved.order.length)),
        btn(S.continueBtn, () => ctx.continueMarathon(mode)),
        btn(S.resetProgress, () => confirmDialog(S.resetTitle, S.resetText, S.resetConfirm, () => { store.saveMarathon(ctx.slot(mode), null, true); ctx.nav.refresh(); }), { kind: 'outline' })));
    } else {
      wrap.appendChild(h('b', null, S.chooseStages));
      wrap.appendChild(h('div', { class: 'chips' }, stagesOf(mode).map((st) =>
        h('button', { class: 'chip big' + (selected.has(st) ? ' on' : ''), onclick: () => { selected.has(st) ? selected.delete(st) : selected.add(st); draw(); } }, `${S.stageName(st)} · ${stageIds(st).length}`))));
      wrap.appendChild(h('label', { class: 'switch-row' }, h('span', { class: 'grow' }, h('span', { class: 'sw-title' }, S.onlyLearned)), h('input', { type: 'checkbox', class: 'switch', checked: screen.onlyLearned, onchange: (e) => { screen.onlyLearned = e.target.checked; draw(); } })));
      const count = [...selected].reduce((n, st) => n + stageIds(st).length, 0);
      wrap.appendChild(h('p', { class: 'muted' }, S.inMarathon(count)));
      wrap.appendChild(btn(S.start, () => ctx.startMarathon(mode, stagesOf(mode).filter((s) => selected.has(s)), screen.onlyLearned ? learnedIds : null), { disabled: !count }));
    }
  };
  draw();
  return scaffold({ title: `${S.marathon} · ${S.modeTitle(mode)}` }, wrap);
}

export function marathonResult({ mode, total, firstRoundErrors, rounds }) {
  const S = ctx.S;
  return scaffold({ title: S.marathon, onBack: () => ctx.nav.goHome() },
    h('div', { class: 'stack center-text' }, h('div', { class: 'emoji' }, '🏁'), h('h2', null, S.marathonDone),
      h('p', null, S.itemsDone(total)), h('p', null, S.firstRoundErrors(firstRoundErrors)), h('p', { class: 'muted' }, S.reviewRounds(rounds - 1)),
      btn(S.restart, () => ctx.nav.openMarathonSetup(mode)), btn(S.home, () => ctx.nav.goHome(), { kind: 'outline' })));
}

// ---------------------------------------------------------------- Fehler
export function errors({ mode }) {
  const S = ctx.S;
  const items = errorItems(mode);
  return scaffold({ title: `${S.errors} · ${S.modeTitle(mode)} · ${items.length}`, bottom: items.length ? btn(S.start, () => ctx.startErrors(mode), { cls: 'wide' }) : null },
    h('div', { class: 'stack' }, h('p', { class: 'muted' }, S.errorsDesc),
      items.length ? h('div', { class: 'list' }, items.map(itemRow))
        : h('div', { class: 'center-text' }, h('div', { class: 'emoji' }, '🎉'), h('h2', null, S.noErrors))));
}

export function errorsResult({ mode, total, removed, left }) {
  const S = ctx.S;
  return scaffold({ title: S.errors, onBack: () => ctx.nav.openErrorsHome(mode) },
    h('div', { class: 'stack center-text' }, h('div', { class: 'emoji' }, left === 0 ? '🎉' : '💪'), h('h2', null, left === 0 ? S.allFixed : S.roundDone),
      h('p', null, S.removedOf(removed, total)), h('p', { class: 'muted' }, S.left(left)),
      left > 0 ? btn(S.anotherRound, () => ctx.startErrors(mode)) : null, btn(S.home, () => ctx.nav.goHome(), { kind: 'outline' })));
}

export function practiceResult({ mode, errors, wrong }) {
  const S = ctx.S;
  return scaffold({ title: S.practiceCourse, onBack: () => ctx.nav.goHome() },
    h('div', { class: 'stack center-text' }, h('div', { class: 'emoji' }, errors < 3 ? '🎉' : '💪'),
      h('h2', null, S.roundDone), h('p', { class: 'muted' }, S.errorsCount(errors)),
      wrong.length ? h('div', { class: 'card left-text' }, h('b', null, S.wrongTitle), h('div', { class: 'list' }, wrong.map(itemRow))) : null,
      btn(S.playAgain, () => ctx.startPractice(mode)), btn(S.home, () => ctx.nav.goHome(), { kind: 'outline' })));
}
