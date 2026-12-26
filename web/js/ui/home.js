// Startseite „Heute“ und Lernweg.
import { h } from '../util.js';
import { ctx } from '../ctx.js';
import { store } from '../store.js';
import { pathStore } from '../core/state.js';
import { planDay, newWordsPerDay } from '../core/session.js';
import { scaffold, settingsDialog, progress, btn } from './common.js';

export function currentPlan() {
  return planDay(pathStore.state, ctx.path, {
    minutes: store.settings.minutes, stage0Skipped: store.settings.stage0Skipped, dueKeys: pathStore.due(), today: pathStore.today(),
  });
}

function todayCard() {
  const plan = currentPlan();
  const today = pathStore.today();
  const done = today.seconds / 60;
  const goal = store.settings.minutes;
  const finished = done >= goal * 0.8 && plan.reviews.length === 0;
  const parts = [];
  if (plan.tones) parts.push(`${plan.tones} Tonfragen`);
  if (plan.reviews.length) parts.push(`${plan.reviews.length} Wiederholungen`);
  for (const l of plan.lessons) parts.push(ctx.flow.lessonTitle(l));
  return h('div', { class: 'course-card' },
    h('div', { class: 'row-gap center' }, h('b', { class: 'card-title grow' }, finished ? 'Heute geschafft ✓' : 'Heute'), h('span', { class: 'small' }, `${Math.round(done)} / ${goal} Min.`)),
    progress(done / goal, 'light'),
    h('ul', { class: 'plan-list' }, parts.map((p) => h('li', null, p))),
    plan.backlog ? h('div', { class: 'small' }, 'Es hat sich etwas angesammelt – heute nur Wiederholung, nichts Neues.') : null,
    h('button', { class: 'btn invert wide', onclick: () => ctx.startDaily() }, ctx.pausedRun('daily') ? '▶ Weitermachen' : finished ? '▶ Noch weiterlernen' : '▶ Heute lernen'));
}

function pathCard() {
  const st = pathStore.state;
  const next = ctx.path.nextLesson(st, store.settings.stage0Skipped);
  const chapter = next?.chapter;
  const stage0 = next && !chapter;
  const lessons = stage0 ? ctx.path.stage0.lessons : chapter?.lessons || [];
  const doneCount = lessons.filter((l) => st.lessons[l.id] || (l.type === 'test' && chapter && st.chapters[chapter.id])).length;
  if (!next) return h('div', { class: 'card col' }, h('b', { class: 'card-title' }, 'Alle Kapitel geschafft!'), h('p', null, 'Bleib mit der täglichen Wiederholung dran.'));
  return h('button', { class: 'card col clickable', onclick: () => ctx.nav.push({ id: 'path' }) },
    h('div', { class: 'small muted' }, stage0 ? 'Dein Lernweg · Stufe 0' : `Dein Lernweg · HSK ${chapter.level}`),
    h('div', { class: 'card-title' }, stage0 ? ctx.path.stage0.title : chapter.title),
    h('div', { class: 'small muted' }, stage0 ? ctx.path.stage0.cando : chapter.cando),
    h('div', { class: 'dots' }, lessons.map((l) => h('span', { class: 'dot' + (st.lessons[l.id] ? ' done' : l.id === next.id ? ' now' : '') }))),
    h('div', { class: 'small' }, `${doneCount} von ${lessons.length} Schritten · als Nächstes: ${ctx.flow.lessonTitle(next)}`),
    h('div', { class: 'small primary-text' }, 'Ganzen Weg ansehen →'));
}

const tile = (glyph, title, sub, onclick, cls = '') => h('button', { class: 'mode-card ' + cls, onclick },
  h('div', { class: 'mode-icon' }, glyph), h('div', { class: 'grow' }, h('div', { class: 'mode-title' }, title), h('div', { class: 'small dim' }, sub)));

export function home() {
  const st = pathStore.state;
  const learned = ctx.path.learned(st);
  const streak = pathStore.streak();
  const due = pathStore.due().length;
  return scaffold({ title: 'HSK Mandarin', left: h('button', { class: 'icon-btn', 'aria-label': 'Einstellungen', onclick: settingsDialog }, '⚙'), hardChip: false },
    h('div', { class: 'stack' },
      h('div', { class: 'row-gap center wrap' },
        h('button', { class: 'chip', onclick: () => ctx.nav.push({ id: 'progress' }) }, `🔥 Serie ${streak.current}`),
        h('button', { class: 'chip', onclick: () => ctx.nav.push({ id: 'progress' }) }, `Lerntage ${streak.total}`),
        h('button', { class: 'chip', onclick: settingsDialog }, `Ziel ${store.settings.minutes} Min. · bis ${newWordsPerDay(store.settings.minutes)} neue Wörter`)),
      todayCard(),
      pathCard(),
      h('div', { class: 'section-label' }, 'Üben und nachschlagen'),
      h('div', { class: 'grid2' },
        tile('典', 'Nachschlagen', 'Alles aus dem Kurs, mit Suche', () => ctx.nav.push({ id: 'reference' }), 'collect'),
        tile('卡', 'Karteikasten', due ? `${due} Karten fällig` : 'Gelerntes abfragen', () => ctx.nav.push({ id: 'cards' }), 'lang'),
        tile('声', 'Töne & Aussprache', 'Hören, sprechen, vergleichen', () => ctx.nav.push({ id: 'tonelab' }), 'lang'),
        tile('集', 'Sammlung', `${learned.words.size} Wörter · ${learned.chars.size} Zeichen · ${learned.grammar.size} Grammatik`, () => ctx.nav.push({ id: 'library' }), 'collect'),
        tile('进', 'Fortschritt', 'Was du schon kannst', () => ctx.nav.push({ id: 'progress' }), 'collect'),
        tile('写', 'Schreiben üben', 'Gelernte Grundzeichen', () => ctx.startWritingPractice(), 'script'),
        tile('旧', 'Freie Trainer', 'Stufenlisten, Marathon, Fehler (bisheriger Fortschritt)', () => ctx.nav.push({ id: 'trainers' }), 'script'))));
}

// ---------------------------------------------------------------- Lernweg
export function pathScreen(screen) {
  const st = pathStore.state;
  const next = ctx.path.nextLesson(st, store.settings.stage0Skipped);
  const current = ctx.path.currentChapter(st);
  screen.open ??= next?.chapter ? next.chapter.id : 'stage0';
  screen.level ??= current?.level || 1;
  const body = h('div', { class: 'stack' });

  const lessonRow = (l, enabled) => {
    const done = st.lessons[l.id] || (l.type === 'test' && st.chapters[l.id.slice(0, -2)]);
    const isNext = next?.id === l.id;
    const icon = { words: '词', grammar: '法', dialog: '话', test: '考' }[l.type] || '学';
    return h('button', { class: 'lesson-row' + (isNext ? ' next' : ''), disabled: !enabled, onclick: () => ctx.startLesson(l.id) },
      h('span', { class: 'lesson-ico' + (done ? ' done' : isNext ? ' next' : '') }, done ? '✓' : icon),
      h('span', { class: 'grow left' }, ctx.flow.lessonTitle(ctx.path.lessonById.get(l.id)),
        l.type === 'words' ? h('div', { class: 'small muted' }, l.words.map((i) => (done ? ctx.repo.wordById.get(i)?.hz : '·')).join(' ')) : null),
      h('span', { class: 'ico' }, enabled ? '→' : '🔒'));
  };

  /** Lektionen eines Kapitels: erledigte und die nächste sind offen */
  const lessonList = (lessons, open) => {
    let reachable = open;
    return lessons.map((l) => {
      const done = !!st.lessons[l.id];
      const row = lessonRow(l, done || reachable);
      if (!done) reachable = false;
      return row;
    });
  };

  const chapterCard = ({ id, number, title, cando, lessons, open, passed, extra }) => h('div', { class: 'card col nopad' },
    h('button', { class: 'chapter-head', onclick: () => { screen.open = screen.open === id ? '' : id; draw(); } },
      h('span', { class: 'badge-circle' + (passed ? ' done' : open ? '' : ' locked') }, passed ? '✓' : open ? number : '🔒'),
      h('span', { class: 'grow left' }, h('div', { class: 'card-title' }, title), h('div', { class: 'small muted' }, cando))),
    screen.open === id ? [...lessonList(lessons, open), extra] : null);

  const draw = () => {
    const stage0Done = ctx.path.stage0Done(st, store.settings.stage0Skipped);
    const parts = [h('p', { class: 'muted' }, 'Der Weg führt Schritt für Schritt. Ein Kapitel öffnet sich, wenn der Test davor bestanden ist.')];
    parts.push(chapterCard({
      id: 'stage0', number: '0', title: ctx.path.stage0.title, cando: ctx.path.stage0.cando,
      lessons: ctx.path.stage0.lessons.map((l) => ({ ...l, type: 'intro' })), open: true,
      passed: ctx.path.stage0.lessons.every((l) => st.lessons[l.id]),
      extra: stage0Done ? null : h('button', { class: 'btn text', onclick: () => { store.set('stage0Skipped', true); draw(); } }, 'Grundlagen überspringen (ich kenne Pinyin und die Töne)'),
    }));
    parts.push(h('div', { class: 'seg tabs' }, ctx.path.levels.map((l) => h('button', { class: 'seg-btn' + (screen.level === l.level ? ' on' : ''), onclick: () => { screen.level = l.level; draw(); } }, `HSK ${l.level}`))));
    const level = ctx.path.levels.find((l) => l.level === screen.level);
    const passedCount = level.chapters.filter((c) => st.chapters[c.id]).length;
    parts.push(h('div', { class: 'small muted' }, `${passedCount} von ${level.chapters.length} Kapiteln bestanden`), progress(passedCount / level.chapters.length));
    level.chapters.forEach((c, i) => {
      const passed = !!st.chapters[c.id];
      const open = ctx.path.chapterOpen(st, c.id) && (stage0Done || passed);
      parts.push(chapterCard({
        id: c.id, number: i + 1, title: c.title, cando: c.cando, lessons: c.lessons, open, passed,
        extra: passed ? null : h('button', { class: 'btn text', onclick: () => ctx.startTestOut(c.id) }, 'Kann ich schon – Kapitel per Test überspringen'),
      }));
    });
    parts.push(btn(`Probetest HSK ${screen.level}`, () => ctx.startMockExam(screen.level), { kind: 'outline' }));
    body.replaceChildren(parts);
  };
  draw();
  return scaffold({ title: 'Lernweg', hardChip: false }, body);
}
