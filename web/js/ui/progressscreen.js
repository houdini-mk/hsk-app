// Fortschritt: was du kannst – je HSK-Stufe, Töne, Lerntage, Prognose.
import { h } from '../util.js';
import { ctx } from '../ctx.js';
import { pathStore, dayKey } from '../core/state.js';
import { stage } from '../core/fsrs.js';
import { forecast } from '../core/session.js';
import { CONTRASTS, keyOf } from '../core/tones.js';
import { scaffold, progress, btn } from './common.js';

const isFirm = (card) => ['solid', 'secure'].includes(stage(card));

export function levelStats(level) {
  const st = pathStore.state, L = ctx.path.learned(st), r = ctx.repo;
  const words = r.words.filter((w) => w.hsk === level);
  const chars = r.chars.filter((c) => c.hsk === level);
  const writing = new Set(ctx.path.index.handwriting[String(level)] || []);
  const lessons = ctx.path.levels.find((l) => l.level === level).chapters.flatMap((c) => c.lessons.filter((x) => x.type === 'grammar'));
  return {
    words: { total: words.length, done: words.filter((w) => L.words.has(w.id)).length, firm: words.filter((w) => isFirm(st.cards[`w:${w.id}:u`])).length },
    chars: { total: chars.length, done: chars.filter((c) => L.chars.has(c.id)).length },
    writing: { total: writing.size, done: r.chars.filter((c) => writing.has(c.c) && st.cards[`c:${c.id}:w`]).length },
    grammar: { total: lessons.length, done: lessons.filter((l) => st.cards[`g:${l.id}`]).length },
  };
}

const meter = (label, done, total, extra) => h('div', { class: 'meter' },
  h('div', { class: 'row-gap' }, h('span', { class: 'grow' }, label), h('span', { class: 'small' }, `${done} / ${total}`)), progress(total ? done / total : 0, 'thin'),
  extra ? h('div', { class: 'tiny muted' }, extra) : null);

/** Kalender der letzten 8 Wochen */
function heatmap(days) {
  const cells = [];
  const today = new Date();
  const offset = (today.getDay() + 6) % 7; // Montag = 0
  for (let i = 55 + offset; i >= 0; i--) {
    const d = new Date(today); d.setDate(d.getDate() - i);
    const day = days[dayKey(d.getTime())];
    const m = day ? day.seconds / 60 : 0;
    cells.push(h('span', { class: 'heat l' + (m > 20 ? 3 : m > 8 ? 2 : day ? 1 : 0), title: `${d.toLocaleDateString('de-DE')}: ${Math.round(m)} Min.` }));
  }
  return h('div', { class: 'heatmap' }, cells);
}

export function progressScreen(screen) {
  const st = pathStore.state, L = ctx.path.learned(st);
  const streak = pathStore.streak();
  screen.level ??= ctx.path.currentChapter(st)?.level || 1;
  const body = h('div', { class: 'stack' });
  const cando = ctx.path.chapters.filter((c) => st.chapters[c.id]);

  const draw = () => {
    const s = levelStats(screen.level);
    const fc = forecast(st, ctx.repo.words.filter((w) => w.hsk <= screen.level).length, ctx.repo.words.filter((w) => w.hsk <= screen.level && L.words.has(w.id)).length);
    body.replaceChildren(
      h('div', { class: 'grid3' },
        h('div', { class: 'stat' }, h('b', null, streak.total), h('span', null, 'Lerntage')),
        h('div', { class: 'stat' }, h('b', null, streak.current), h('span', null, 'Serie')),
        h('div', { class: 'stat' }, h('b', null, L.words.size), h('span', null, 'Wörter'))),
      heatmap(st.days),
      h('div', { class: 'seg tabs' }, [1, 2, 3, 4, 5, 6].map((n) => h('button', { class: 'seg-btn' + (screen.level === n ? ' on' : ''), onclick: () => { screen.level = n; draw(); } }, 'HSK ' + n))),
      h('div', { class: 'card col' },
        meter('Wörter', s.words.done, s.words.total, `davon sicher im Gedächtnis: ${s.words.firm}`),
        meter('Zeichen lesen', s.chars.done, s.chars.total),
        s.writing.total ? meter('Zeichen schreiben (Prüfungsliste)', s.writing.done, s.writing.total) : null,
        meter('Grammatik', s.grammar.done, s.grammar.total),
        meter('Kapitel bestanden', ctx.path.levels.find((l) => l.level === screen.level).chapters.filter((c) => st.chapters[c.id]).length, ctx.path.levels.find((l) => l.level === screen.level).chapters.length)),
      h('div', { class: 'card tint col' }, fc
        ? [h('b', null, `Schätzung für den Wortschatz bis HSK ${screen.level}`), h('div', null, fc.high < 1 ? 'Fast geschafft!' : `bei deinem Tempo noch etwa ${fc.low}–${fc.high} Monate`), h('div', { class: 'tiny muted' }, `Grundlage: durchschnittlich ${fc.perDay.toFixed(1)} neue Wörter pro Tag. Eine Schätzung, kein Prüfungstermin.`)]
        : [h('b', null, 'Prognose'), h('div', { class: 'muted' }, 'Nach 14 Lerntagen schätze ich aus deinem echten Tempo, wie lange es noch dauert.')]),
      h('h3', null, 'Das kannst du jetzt'),
      cando.length ? h('ul', { class: 'cando' }, cando.slice(-12).reverse().map((c) => h('li', null, c.cando))) : h('p', { class: 'muted' }, 'Mit jedem bestandenen Kapitel kommt ein Satz dazu.'),
      h('h3', null, 'Töne hören'),
      h('div', { class: 'card col' }, CONTRASTS.map((c) => meter(`${c[0]}. gegen ${c[1]}. Ton`, Math.round((pathStore.toneAccuracy(keyOf(c)) || 0) * 100), 100))),
      st.baseline.length ? h('div', { class: 'small' }, 'Einstufungstests: ' + st.baseline.map((b) => `${new Date(b.t).toLocaleDateString('de-DE')}: ${b.ok}/${b.n}`).join(' · ')) : null,
      btn('Töne trainieren', () => ctx.nav.push({ id: 'tonelab' }), { kind: 'outline' }));
  };
  draw();
  return scaffold({ title: 'Fortschritt', hardChip: false }, body);
}
