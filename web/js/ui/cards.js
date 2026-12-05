// Karteikasten: Gelerntes umdrehen und selbst bewerten. Fällige Karten zählen für die Wiederholung,
// freies Üben verändert den Plan nicht.
import { h, shuffle, take } from '../util.js';
import { ctx } from '../ctx.js';
import { meaning, pinyinOf } from '../data.js';
import { pathStore, endOfDay } from '../core/state.js';
import { Rating } from '../core/fsrs.js';
import { Sound } from '../core/audio.js';
import { scaffold, btn, progress, pinyinText } from './common.js';
import { sentence, openWord, openChar, syllableRow } from './tap.js';

const DECKS = [['words', 'Wörter'], ['chars', 'Zeichen'], ['radicals', 'Bausteine'], ['grammar', 'Grammatiksätze']];
const SOURCES = [['due', 'Fällige'], ['all', 'Alle gelernten'], ['hard', 'Schwierige']];

function deckKeys(deck) {
  const cards = pathStore.state.cards;
  const L = ctx.path.learned(pathStore.state);
  if (deck === 'words') return [...L.words].map((id) => `w:${id}:u`);
  if (deck === 'chars') return [...L.chars].map((id) => (cards[`c:${id}:w`] ? `c:${id}:w` : `zi:${id}`));
  if (deck === 'radicals') return [...L.radicals].map((id) => `r:${id}:u`);
  return [...L.grammar].map((id) => `g:${id}`);
}

function selectKeys(deck, source) {
  const limit = endOfDay();
  const keys = deckKeys(deck);
  const card = (k) => pathStore.card(k);
  if (source === 'due') return keys.filter((k) => card(k) && card(k).due <= limit);
  if (source === 'hard') return keys.filter((k) => card(k) && (card(k).lapses >= 1 || card(k).d >= 7));
  return keys;
}

export function cardsScreen(screen) {
  screen.deck ??= 'words'; screen.source ??= 'due'; screen.reverse ??= false;
  const body = h('div', { class: 'stack' });
  const draw = () => {
    const n = selectKeys(screen.deck, screen.source).length;
    body.replaceChildren(
      h('p', { class: 'muted' }, 'Wähle, was du abfragen willst. Karte antippen zum Umdrehen, dann ehrlich bewerten.'),
      h('div', { class: 'sheet-label' }, 'Stapel'),
      h('div', { class: 'chips' }, DECKS.map(([id, label]) => h('button', { class: 'chip big' + (screen.deck === id ? ' on' : ''), onclick: () => { screen.deck = id; draw(); } }, `${label} · ${deckKeys(id).length}`))),
      h('div', { class: 'sheet-label' }, 'Auswahl'),
      h('div', { class: 'chips' }, SOURCES.map(([id, label]) => h('button', { class: 'chip big' + (screen.source === id ? ' on' : ''), onclick: () => { screen.source = id; draw(); } }, `${label} · ${selectKeys(screen.deck, id).length}`))),
      screen.deck === 'words' ? h('label', { class: 'switch-row' }, h('span', { class: 'grow' }, h('span', { class: 'sw-title' }, 'Deutsch → Chinesisch'), h('span', { class: 'sw-desc' }, 'Schwerer: das Chinesische selbst abrufen')),
        h('input', { type: 'checkbox', class: 'switch', checked: screen.reverse, onchange: (e) => { screen.reverse = e.target.checked; } })) : null,
      btn(n ? `Start (${Math.min(n, 30)} Karten)` : 'Hier ist nichts zu tun', () => ctx.nav.push({ id: 'flip', keys: take(shuffle(selectKeys(screen.deck, screen.source)), 30), reverse: screen.reverse && screen.deck === 'words', counts: screen.source === 'due' }), { disabled: !n }),
      screen.source !== 'due' ? h('p', { class: 'muted small' }, 'Freies Üben: ändert deinen Wiederholungsplan nicht.') : null);
  };
  draw();
  return scaffold({ title: 'Karteikasten', hardChip: false }, body);
}

/** Vorder- und Rückseite einer Karte */
function faces(key, reverse) {
  const [kind, id] = key.split(':');
  const r = ctx.repo;
  if (kind === 'w') {
    const w = r.wordById.get(Number(id));
    const zh = [h('div', { class: 'prompt-hz' }, w.hz)];
    const back = [h('div', { class: 'prompt-hz' }, w.hz), h('div', { class: 'prompt-py' }, w.py), h('div', { class: 'prompt-meaning' }, meaning(w, ctx.lang)),
      syllableRow(w.hz, w.syl?.length === [...w.hz].length ? w.syl : [...w.hz].map((c) => r.charByC.get(c)?.py?.[0] || '')),
      h('button', { class: 'btn text', onclick: (e) => { e.stopPropagation(); openWord(w); } }, 'Mehr zum Wort')];
    return { front: reverse ? [h('div', { class: 'prompt-meaning' }, meaning(w, ctx.lang))] : zh, back, say: () => Sound.word(w.hz), sayFront: !reverse };
  }
  if (kind === 'c' || kind === 'zi') {
    const c = r.charById.get(Number(id));
    return { front: [h('div', { class: 'prompt-hz big' }, c.c)], say: () => Sound.word(c.c), sayFront: false,
      back: [h('div', { class: 'prompt-hz' }, c.c), h('div', { class: 'prompt-py' }, pinyinText(pinyinOf(c))), h('div', { class: 'prompt-meaning' }, meaning(c, ctx.lang)),
        h('button', { class: 'btn text', onclick: (e) => { e.stopPropagation(); openChar(c.c); } }, 'Bausteine & Wörter')] };
  }
  if (kind === 'r') {
    const x = r.radicalById.get(Number(id));
    return { front: [h('div', { class: 'prompt-hz big' }, x.r)], say: () => Sound.word(x.r), sayFront: false,
      back: [h('div', { class: 'prompt-hz' }, x.r), h('div', { class: 'prompt-meaning' }, meaning(x, ctx.lang)), x.name ? h('div', { class: 'small dim' }, x.name) : null] };
  }
  return null;
}

export function flipScreen(screen) {
  screen.i ??= 0; screen.knew ??= 0;
  const body = h('div', { class: 'stack' }), bottom = h('div');
  const draw = async () => {
    const key = screen.keys[screen.i];
    if (!key) {
      body.replaceChildren(h('div', { class: 'center-text stack' }, h('div', { class: 'emoji' }, '🎉'), h('h2', null, 'Stapel geschafft'), h('p', null, `${screen.knew} von ${screen.keys.length} gewusst`)));
      bottom.replaceChildren(btn('Fertig', () => ctx.nav.back(), { cls: 'wide' }));
      return;
    }
    let f = faces(key, screen.reverse);
    if (!f) {
      // Grammatik: Deutsch → Chinesisch mit einem Beispielsatz
      const lid = key.slice(2);
      const g = (await ctx.path.level(ctx.path.lessonById.get(lid).level)).grammar[lid];
      const s = g.examples[Math.floor(Math.random() * g.examples.length)];
      const text = s.t.map((x) => x[0]).join('');
      f = { front: [h('div', { class: 'small dim' }, g.title), h('div', { class: 'prompt-meaning' }, s.de)], back: [sentence(s.t, { size: 26, pinyin: true }), h('div', { class: 'small' }, s.de), h('div', { class: 'small dim' }, g.pattern)], say: () => Sound.text(text), sayFront: false };
    }
    let flipped = false;
    const card = h('div', { class: 'flip-card prompt-card', role: 'button', tabindex: 0 }, ...f.front, h('div', { class: 'small dim' }, 'Antippen zum Umdrehen'));
    const flip = () => {
      if (flipped) return;
      flipped = true;
      card.replaceChildren(...f.back);
      card.classList.add('back');
      f.say();
      const rate = (rating) => {
        // nur echte, fällige Karten zählen ("zi:" = Zeichen ohne eigene Karte, kommt hier nie vor)
        if (screen.counts && !key.startsWith('zi:')) { ctx.flow.rateReview(key, rating > 1, rating === Rating.HARD); pathStore.addActivity({ reviews: 1, seconds: 8 }); }
        if (rating > 1) screen.knew++;
        screen.i++;
        draw();
      };
      bottom.replaceChildren(h('div', { class: 'row-gap' },
        btn('Nicht gewusst', () => rate(Rating.AGAIN), { kind: 'outline', cls: 'grow' }),
        btn('Schwer', () => rate(Rating.HARD), { kind: 'outline', cls: 'grow' }),
        btn('Gewusst', () => rate(Rating.GOOD), { cls: 'grow' })));
    };
    card.onclick = flip;
    card.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } };
    if (f.sayFront) f.say();
    body.replaceChildren(h('div', { class: 'muted' }, `Karte ${screen.i + 1} von ${screen.keys.length}`), progress(screen.i / screen.keys.length), card);
    bottom.replaceChildren(btn('Umdrehen', flip, { cls: 'wide' }));
  };
  draw();
  return scaffold({ title: 'Karteikarten', hardChip: false, bottom }, body);
}
