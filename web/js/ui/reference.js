// Nachschlagen: alle Erklärungen des Kurses nach Themen, dazu Gelerntes, mit gemeinsamer Suche.
import { h, take } from '../util.js';
import { ctx } from '../ctx.js';
import { meaning } from '../data.js';
import { pathStore } from '../core/state.js';
import { Sound } from '../core/audio.js';
import { markKey } from '../core/tones.js';
import { scaffold, btn } from './common.js';
import { openWord, openChar, sentence } from './tap.js';
import { infoParts, dialogView } from './runner.js';

/** Themen der Grundlagen; lessons = Lektionen der Stufe 0, aus denen die Karten stammen */
export const TOPICS = [
  { id: 'tones', glyph: '声', title: 'Die vier Töne', sub: 'Wie sie klingen, mit Hörbeispielen', lessons: ['0-02', '0-03', '0-04', '0-05'], compare: true },
  { id: 'sandhi', glyph: '变', title: 'Wenn Töne sich ändern', sub: 'Zwei 3. Töne, 不 und 一', lessons: ['0-11'] },
  { id: 'initials', glyph: '拼', title: 'Pinyin: Anlaute', sub: 'b/p, z/c/s, zh/ch/sh/r, j/q/x', lessons: ['0-06', '0-07', '0-08', '0-09'] },
  { id: 'finals', glyph: '韵', title: 'Pinyin: Vokale', sub: 'e, ei, ie, ian, iu, ui, un', lessons: ['0-10'] },
  { id: 'basics', glyph: '汉', title: 'Wie Chinesisch funktioniert', sub: 'Silben, Zeichen, Lautschrift', lessons: ['0-01'] },
  { id: 'strokes', glyph: '写', title: 'Striche und Bausteine', sub: 'Strichfolge, Aufbau der Zeichen', lessons: ['0-12', '0-13'] },
];
export const SOUND_TOPICS = ['tones', 'sandhi', 'initials', 'finals'];
const topicById = (id) => TOPICS.find((t) => t.id === id);

const cardsOf = (topic) => topic.lessons.flatMap((id) => ctx.path.stage0.lessons.find((l) => l.id === id)?.cards || []);
function infosOf(topic) {
  const infos = cardsOf(topic).filter((c) => c.t === 'info');
  // Im Kurs kommen die Töne nach Schwierigkeit, zum Nachschlagen der Reihe nach
  return [...infos.filter((c) => c.tone).sort((a, b) => a.tone - b.tone), ...infos.filter((c) => !c.tone)];
}

const row = (glyph, title, sub, onclick) => h('button', { class: 'row-item', onclick },
  glyph ? h('span', { class: 'hz-cell' + ([...glyph].length > 3 ? ' small' : '') }, glyph) : null,
  h('span', { class: 'grow left' }, h('div', { class: 'medium' }, title), sub ? h('div', { class: 'small muted' }, sub) : null), h('span', { class: 'ico' }, '→'));
const label = (text) => h('div', { class: 'sheet-label' }, text);
const textOf = (s) => s.t.map((x) => x[0]).join('');
const pinyinOfSentence = (s) => s.t.map((x) => x[1]).filter(Boolean).join(' ');

export const topicRows = (ids = TOPICS.map((t) => t.id)) => h('div', { class: 'list' },
  ids.map(topicById).map((t) => row(t.glyph, t.title, t.sub, () => ctx.nav.push({ id: 'topic', topic: t.id }))));

const sentenceCard = (s) => h('div', { class: 'card tint row-gap center' },
  h('div', { class: 'grow' }, sentence(s.t, { size: 22, pinyin: true }), h('div', { class: 'muted small' }, s.de)),
  h('button', { class: 'icon-btn', 'aria-label': 'Anhören', onclick: () => Sound.text(textOf(s)) }, '🔊'));

// ---------------------------------------------------------------- Gelerntes
const learnedDialogs = () => Object.keys(pathStore.state.lessons).map((id) => ctx.path.lessonById.get(id)).filter((l) => l?.type === 'dialog');
const learnedGrammar = (L) => [...L.grammar].map((id) => ctx.path.lessonById.get(id)).filter(Boolean);

/** Beispielsätze der gelernten Wörter: [{w, s}] */
async function learnedSentences(L) {
  const out = [];
  for (const id of L.words) {
    const level = ctx.path.chapterOfWord.get(id)?.level;
    const s = level && (await ctx.path.level(level)).sentences[id];
    if (s) out.push({ w: ctx.repo.wordById.get(id), s });
  }
  return out;
}

const openDialog = (l) => ctx.nav.push({ id: 'dialogread', lesson: l.id });
const openGrammar = (l) => ctx.nav.push({ id: 'grammar', lesson: l.id });
const place = (l) => `HSK ${l.level} · ${l.chapter.title}`;

// ---------------------------------------------------------------- Suche
/** Ohne Tonzeichen und Leerzeichen vergleichen: „nihao“ findet nǐ hǎo */
const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '');
const MAX = 20;

function searchResults(q, L, sentences) {
  const needle = plain(q);
  const hit = (...parts) => parts.some((p) => plain(p).includes(needle));
  const groups = [
    ['Grundlagen', TOPICS.flatMap((t) => infosOf(t).filter((c) => hit(c.h, c.text, ...(c.play || []).map((p) => p[1]))).map((c) => row(t.glyph, c.h, t.title, () => ctx.nav.push({ id: 'topic', topic: t.id, card: c.h }))))],
    ['Wörter', ctx.repo.words.filter((w) => L.words.has(w.id) && hit(w.hz, w.py, w.de, w.en, w.tr)).map((w) => row(w.hz, w.py, meaning(w, ctx.lang), () => openWord(w)))],
    ['Zeichen', ctx.repo.chars.filter((c) => L.chars.has(c.id) && hit(c.c, (c.py || []).join(' '), c.de, c.en)).map((c) => row(c.c, (c.py || []).join(' / '), meaning(c, ctx.lang), () => openChar(c.c)))],
    ['Bausteine', ctx.repo.radicals.filter((r) => L.radicals.has(r.id) && hit(r.r, r.de, r.en)).map((r) => row(r.r, meaning(r, ctx.lang), '', () => openChar(r.r)))],
    ['Grammatik', learnedGrammar(L).filter((l) => hit(l.title)).map((l) => row('', l.title, place(l), () => openGrammar(l)))],
    ['Dialoge', learnedDialogs().filter((l) => hit(l.title)).map((l) => row('', l.title, place(l), () => openDialog(l)))],
    ['Beispielsätze', sentences.filter(({ s }) => hit(textOf(s), pinyinOfSentence(s), s.de)).map(({ s }) => sentenceCard(s))],
  ].filter(([, rows]) => rows.length);
  if (!groups.length) return [h('p', { class: 'muted center-text' }, 'Nichts gefunden. Wörter, Grammatik und Dialoge erscheinen hier, sobald du sie gelernt hast.')];
  return groups.flatMap(([name, rows]) => [label(rows.length > MAX ? `${name} · ${MAX} von ${rows.length}` : name), h('div', { class: 'list' }, rows.slice(0, MAX))]);
}

// ---------------------------------------------------------------- Bildschirme
export function reference(screen) {
  screen.q ??= '';
  const L = ctx.path.learned(pathStore.state);
  let sentences = [];
  const body = h('div', { class: 'stack' });
  const lib = (tab) => () => ctx.nav.push({ id: 'library', tab });
  const draw = () => {
    if (screen.q.trim()) return body.replaceChildren(...searchResults(screen.q, L, sentences));
    body.replaceChildren(label('Grundlagen'), topicRows(), label('Im Kurs gelernt'), h('div', { class: 'list' },
      row('词', 'Wörter', `${L.words.size} gelernt`, lib('words')),
      row('字', 'Zeichen', `${L.chars.size} gelernt`, lib('chars')),
      row('部', 'Bausteine', `${L.radicals.size} gelernt`, lib('comps')),
      row('法', 'Grammatik', `${L.grammar.size} gelernt`, lib('grammar')),
      row('话', 'Dialoge', `${learnedDialogs().length} gelernt`, () => ctx.nav.push({ id: 'dialogs' })),
      row('句', 'Beispielsätze', 'Zu jedem gelernten Wort', () => ctx.nav.push({ id: 'sentences' }))));
  };
  draw();
  learnedSentences(L).then((list) => { sentences = list; if (screen.q.trim()) draw(); }).catch(() => {});
  return scaffold({ title: 'Nachschlagen', hardChip: false }, h('div', { class: 'stack' },
    h('input', { class: 'search', type: 'search', placeholder: 'Suchen: Deutsch, Pinyin oder Zeichen', value: screen.q, oninput: (e) => { screen.q = e.target.value; draw(); } }), body));
}

/** Vier Töne derselben Silbe, gesprochen von derselben Stimme */
function compareTable() {
  const bases = take(['tang', 'shi', 'yi', 'bao', 'qi', 'wu', ...ctx.tones.bases].filter((b, i, all) => all.indexOf(b) === i && ctx.tones.usable(b, [1, 2, 3, 4])), 5);
  return [label('Alle vier Töne im Vergleich (antippen)'), ...bases.map((b) => h('div', { class: 'tone-grid' }, [1, 2, 3, 4].map((t) =>
    h('button', { class: 'chip big tone' + t, 'aria-label': `${markKey(b + t)} anhören`, onclick: () => Sound.syllable(b + t) }, markKey(b + t)))))];
}

export function topicScreen(screen) {
  const topic = topicById(screen.topic);
  const cards = cardsOf(topic);
  const chars = (kind) => [...new Set(cards.filter((c) => c.t === kind).flatMap((c) => c.chars))];
  const charRows = (list, open) => h('div', { class: 'chips' }, list.map((ch) => {
    const x = ctx.repo.radicalByR.get(ch) || ctx.repo.charByC.get(ch);
    return h('button', { class: 'comp', onclick: () => open(ch) }, h('span', { class: 'comp-hz' }, ch), h('span', { class: 'small' }, x ? meaning(x, ctx.lang).split(/[,;(]/)[0] : ''));
  }));
  const written = chars('write').filter((ch) => ctx.repo.charByC.has(ch)), comps = chars('components');
  const infos = infosOf(topic).map((c) => h('div', { class: 'card col', 'data-card': c.h }, infoParts(c)));
  const pairs = cards.filter((c) => c.t === 'sounds').flatMap((c) => c.pairs);
  if (screen.card) requestAnimationFrame(() => { infos.find((el) => el.dataset.card === screen.card)?.scrollIntoView({ block: 'center' }); screen.card = null; });
  return scaffold({ title: topic.title, hardChip: false, bottom: topic.compare ? btn('Töne üben', () => ctx.nav.push({ id: 'tonelab' }), { cls: 'wide' }) : null },
    h('div', { class: 'stack' }, infos,
      topic.compare ? compareTable() : null,
      pairs.length ? [label('Ähnliche Laute im Vergleich'), ...pairs.map((p) => h('div', { class: 'chips' }, p.map((k) => h('button', { class: 'chip big', onclick: () => Sound.syllable(k) }, '🔊 ' + markKey(k)))))] : null,
      written.length ? [label('Strichfolge ansehen'), charRows(written, (ch) => ctx.nav.push({ id: 'chardetail', charId: ctx.repo.charByC.get(ch).id }))] : null,
      comps.length ? [label('Die ersten Bausteine'), charRows(comps, (ch) => openChar(ch))] : null));
}

export function dialogList() {
  const list = learnedDialogs();
  return scaffold({ title: 'Dialoge', hardChip: false }, list.length
    ? h('div', { class: 'list' }, list.map((l) => row('', l.title, place(l), () => openDialog(l))))
    : h('p', { class: 'muted center-text' }, 'Hier erscheinen die Dialoge, die du im Kurs abgeschlossen hast.'));
}

export function dialogScreen({ lesson }) {
  const info = ctx.path.lessonById.get(lesson);
  const body = h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'Lädt …'));
  ctx.path.level(info.level).then((content) => body.replaceChildren(dialogView(content.dialogs[lesson])));
  return scaffold({ title: 'Dialog', hardChip: false, bottom: btn('Üben', () => ctx.startLesson(lesson), { cls: 'wide' }) }, body);
}

const PAGE = 100;
export function sentenceList(screen) {
  screen.q ??= '';
  const list = h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'Lädt …'));
  let all = [];
  const draw = () => {
    const needle = plain(screen.q);
    const found = all.filter(({ w, s }) => !needle || [w.hz, textOf(s), pinyinOfSentence(s), s.de].some((p) => plain(p).includes(needle)));
    list.replaceChildren(...found.slice(0, PAGE).map(({ s }) => sentenceCard(s)),
      found.length > PAGE ? h('p', { class: 'muted center-text' }, `${PAGE} von ${found.length} Sätzen. Grenze die Auswahl mit der Suche ein.`) : '',
      found.length ? '' : h('p', { class: 'muted center-text' }, all.length ? 'Nichts gefunden' : 'Hier erscheinen die Beispielsätze zu gelernten Wörtern.'));
  };
  learnedSentences(ctx.path.learned(pathStore.state)).then((x) => { all = x.reverse(); draw(); });
  return scaffold({ title: 'Beispielsätze', hardChip: false }, h('div', { class: 'stack' },
    h('input', { class: 'search', type: 'search', placeholder: 'Suchen …', value: screen.q, oninput: (e) => { screen.q = e.target.value; draw(); } }), list));
}
