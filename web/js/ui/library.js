// Sammlung: alles Gelernte – Wörter, Zeichen, Bausteine, Grammatik.
import { h } from '../util.js';
import { ctx } from '../ctx.js';
import { meaning } from '../data.js';
import { pathStore } from '../core/state.js';
import { scaffold, btn, pinyinText } from './common.js';
import { openWord, openChar } from './tap.js';
import { ruleCard } from './runner.js';
import { sentence } from './tap.js';
import { Sound } from '../core/audio.js';

const STAGE = { new: ['neu', ''], learning: ['lernt', 'learning'], solid: ['fest', 'solid'], secure: ['sicher', 'secure'] };
const badge = (key) => { const [label, cls] = STAGE[pathStore.stageOf(key)]; return h('span', { class: 'stage-badge ' + cls }, label); };

export function library(screen) {
  const r = ctx.repo, L = ctx.path.learned(pathStore.state);
  screen.tab ??= 'words'; screen.q ??= ''; screen.hsk ??= 0;
  const grammarIds = [...L.grammar];
  const data = {
    words: r.words.filter((w) => L.words.has(w.id)),
    chars: r.chars.filter((c) => L.chars.has(c.id)),
    comps: r.radicals.filter((x) => L.radicals.has(x.id)),
    grammar: grammarIds.map((id) => ctx.path.lessonById.get(id)).filter(Boolean),
  };
  const tabs = [['words', 'Wörter'], ['chars', 'Zeichen'], ['comps', 'Bausteine'], ['grammar', 'Grammatik']];
  const head = h('div', { class: 'stack' }), list = h('div', { class: 'list' });

  const hit = (...parts) => !screen.q || parts.some((x) => x && String(x).toLowerCase().includes(screen.q.toLowerCase()));

  const row = (glyph, py, de, key, onclick) => h('button', { class: 'row-item', onclick },
    h('span', { class: 'hz-cell' + ([...glyph].length > 3 ? ' small' : '') }, glyph),
    h('span', { class: 'grow left' }, py ? h('div', null, pinyinText(py)) : null, h('div', { class: 'small' }, de)),
    key ? badge(key) : null);

  const drawList = () => {
    let rows = [];
    if (screen.tab === 'words') rows = data.words.filter((w) => (!screen.hsk || w.hsk === screen.hsk) && hit(w.hz, w.py, w.de, w.en, w.tr))
      .map((w) => row(w.hz, w.py, meaning(w, ctx.lang), `w:${w.id}:u`, () => openWord(w)));
    else if (screen.tab === 'chars') rows = data.chars.filter((c) => (!screen.hsk || c.hsk === screen.hsk) && hit(c.c, (c.py || []).join(' '), c.de, c.en))
      .map((c) => row(c.c, (c.py || []).join(' / '), meaning(c, ctx.lang), pathStore.card(`c:${c.id}:w`) ? `c:${c.id}:w` : null, () => openChar(c.c)));
    else if (screen.tab === 'comps') rows = data.comps.filter((x) => hit(x.r, x.name, x.de, x.en))
      .map((x) => row(x.r, '', meaning(x, ctx.lang), `r:${x.id}:u`, () => openChar(x.r)));
    else rows = data.grammar.filter((l) => hit(l.title)).map((l) => h('button', { class: 'row-item', onclick: () => ctx.nav.push({ id: 'grammar', lesson: l.id }) },
      h('span', { class: 'grow left' }, h('div', { class: 'medium' }, l.title), h('div', { class: 'small muted' }, `HSK ${l.level} · ${l.chapter.title}`)), badge(`g:${l.id}`)));
    list.replaceChildren(rows.length ? rows.slice(0, 500) : h('p', { class: 'muted center-text' }, data[screen.tab].length ? 'Nichts gefunden' : 'Hier erscheint, was du lernst.'));
  };

  const draw = () => {
    head.replaceChildren(
      h('div', { class: 'seg tabs' }, tabs.map(([id, label]) => h('button', { class: 'seg-btn' + (screen.tab === id ? ' on' : ''), onclick: () => { screen.tab = id; draw(); } }, `${label} · ${data[id].length}`))),
      h('div', { class: 'row-gap' },
        h('input', { class: 'search', type: 'search', placeholder: 'Suchen …', value: screen.q, oninput: (e) => { screen.q = e.target.value; drawList(); } }),
        screen.tab === 'words' || screen.tab === 'chars' ? h('select', { class: 'select', onchange: (e) => { screen.hsk = Number(e.target.value); drawList(); } },
          [0, 1, 2, 3, 4, 5, 6].map((n) => h('option', { value: n, selected: screen.hsk === n }, n ? 'HSK ' + n : 'Alle'))) : null),
      btn('Als Karteikarten üben', () => ctx.nav.push({ id: 'cards', deck: screen.tab === 'comps' ? 'radicals' : screen.tab, source: 'all' }), { kind: 'outline' }));
    drawList();
  };
  draw();
  return scaffold({ title: 'Sammlung', hardChip: false }, h('div', { class: 'stack' }, head, list));
}

/** Eine Grammatik-Einheit zum Nachlesen und Üben */
export function grammarScreen({ lesson }) {
  const info = ctx.path.lessonById.get(lesson);
  const body = h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'Lädt …'));
  ctx.path.level(info.level).then((content) => {
    const g = content.grammar[lesson];
    body.replaceChildren(ruleCard(g), h('div', { class: 'sheet-label' }, 'Beispiele'),
      ...g.examples.map((s) => h('div', { class: 'card tint row-gap center' }, h('div', { class: 'grow' }, sentence(s.t, { size: 22, pinyin: true, highlightFocus: true }), h('div', { class: 'muted small' }, s.de)),
        h('button', { class: 'icon-btn', 'aria-label': 'Anhören', onclick: () => Sound.text(s.t.map((x) => x[0]).join('')) }, '🔊'))));
  });
  return scaffold({ title: 'Grammatik', hardChip: false, bottom: btn('Üben', () => ctx.startLesson(lesson), { cls: 'wide' }) }, body);
}
