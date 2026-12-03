// Sammlung: alles, was im Kurs gelernt wurde – Wörter, Zeichen, Bausteine, Grammatik.
import { h } from '../util.js';
import { ctx } from '../ctx.js';
import { meaning } from '../data.js';
import { scaffold, itemRow } from './common.js';

export function collection(screen) {
  const S = ctx.S, r = ctx.repo;
  const L = ctx.learned();
  screen.tab ??= 'words'; screen.q ??= ''; screen.hsk ??= 0;

  const data = {
    words: r.words.filter((w) => L.words.has(w.id)),
    chars: r.chars.filter((c) => L.chars.has(c.id)),
    comps: r.radicals.filter((x) => L.radicals.has(x.id)),
    grammar: r.course.grammar.filter((g) => L.grammar.has(g.id)),
  };
  const tabs = [['words', S.tabWords], ['chars', S.tabChars], ['comps', S.tabComponents], ['grammar', S.tabGrammar]];
  const body = h('div', { class: 'list' });
  const head = h('div', { class: 'stack' });

  const matches = (it, q) => {
    if (!q) return true;
    const t = q.toLowerCase();
    return [it.hz, it.py, ...(it.py && Array.isArray(it.py) ? it.py : []), it.tr, it.de, it.en, it.name, it.title].some((x) => x && String(x).toLowerCase().includes(t));
  };
  const hskOk = (it) => !screen.hsk || (it.hsk || 0) === screen.hsk;

  const draw = () => {
    head.replaceChildren(
      h('div', { class: 'seg tabs' }, tabs.map(([id, label]) => h('button', { class: 'seg-btn' + (screen.tab === id ? ' on' : ''), onclick: () => { screen.tab = id; draw(); } }, `${label} · ${data[id].length}`))),
      h('div', { class: 'row-gap' },
        h('input', { class: 'search', type: 'search', placeholder: S.search, value: screen.q, oninput: (e) => { screen.q = e.target.value; drawList(); } }),
        screen.tab !== 'grammar' && screen.tab !== 'comps' ? h('select', { class: 'select', onchange: (e) => { screen.hsk = parseInt(e.target.value, 10); drawList(); } },
          [0, 1, 2, 3, 4, 5, 6].map((n) => h('option', { value: n, selected: screen.hsk === n }, n ? 'HSK ' + n : S.allLevels))) : null));
    drawList();
  };

  const drawList = () => {
    let items = data[screen.tab].filter((it) => matches(it, screen.q) && hskOk(it));
    if (screen.tab === 'grammar') {
      body.replaceChildren(items.map((g) => h('button', { class: 'row-item', onclick: () => ctx.nav.push({ id: 'grammardetail', gid: g.id }) },
        h('span', { class: 'grow left' }, h('div', { class: 'medium' }, g.title), h('div', { class: 'small muted' }, g.pattern)))));
    } else body.replaceChildren(items.slice(0, 400).map(itemRow));
    if (!items.length) body.replaceChildren(h('p', { class: 'muted center-text' }, data[screen.tab].length ? '—' : S.emptyCollection));
  };

  draw();
  return scaffold({ title: S.collection }, h('div', { class: 'stack' }, h('p', { class: 'muted' }, S.collectionDesc), head, body));
}
