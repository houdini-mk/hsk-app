// Alles antippbar: Wort → Silben → Zeichen → Bausteine, mit Bedeutung, Ton und Aussprache.
import { h } from '../util.js';
import { ctx } from '../ctx.js';
import { store } from '../store.js';
import { meaning, Pinyin, posText, componentsOf } from '../data.js';
import { Sound } from '../core/audio.js';
import { sylKey, sandhiHint } from '../core/syllable.js';
import { pathStore } from '../core/state.js';
import { modal } from './common.js';

const TONE_NAMES = ['', '1. Ton: hoch und gleich', '2. Ton: steigend', '3. Ton: tief', '4. Ton: fallend', 'neutraler Ton: kurz, unbetont'];
export const toneName = (t) => TONE_NAMES[t] || '';

export const coloredSyl = (syl) => h('span', { class: 'tone' + Pinyin.toneOf(syl) }, syl);

/** Ton-Verlaufszeichen (Chao-Linien) als kleines SVG */
export function toneShape(tone) {
  const path = { 1: 'M2 4 L30 4', 2: 'M2 18 L30 4', 3: 'M2 14 Q10 26 17 24 T30 10', 4: 'M2 3 L30 22', 5: 'M13 16 a2.5 2.5 0 1 0 5 0 a2.5 2.5 0 1 0 -5 0' }[tone];
  const span = h('span', { class: 'tone-shape tone' + tone });
  span.innerHTML = `<svg viewBox="0 0 32 28" width="32" height="28" aria-hidden="true"><path d="${path}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`;
  return span;
}

/** Soll Pinyin über diesem Wort stehen? (Einstellung: immer / nur Neues / aus) */
export function showPinyinFor(hz) {
  const mode = store.settings.pinyinMode;
  if (mode === 'off') return false;
  if (mode === 'all') return true;
  const w = ctx.repo.wordByHz.get(hz);
  if (!w) return true;
  const s = pathStore.stageOf(`w:${w.id}:u`);
  return s === 'new' || s === 'learning';
}

/**
 * Satz aus Tokens [[Zeichen, Pinyin, Fokus?]] mit Pinyin über den Zeichen, jedes Wort antippbar.
 * opts: size, highlightFocus, blank:[idx], blankText, blankClass, pinyin (true/false erzwingen)
 */
export function sentence(tokens, opts = {}) {
  const size = opts.size || 24;
  const box = h('div', { class: 'sentence', style: { fontSize: size + 'px' } });
  let blankShown = false;
  tokens.forEach((tk, i) => {
    const [hz, py, focus] = tk;
    const punct = !py && !/[0-9]/.test(hz);
    const isBlank = opts.blank?.includes(i);
    const show = opts.pinyin ?? (!punct && showPinyinFor(hz));
    const pyEl = h('span', { class: 'tok-py', style: { fontSize: Math.max(11, size * 0.5) + 'px' } }, show && !punct && !(isBlank && opts.blankText == null) ? py : ' ');
    let body;
    if (isBlank) {
      const text = opts.blankText == null ? '＿＿' : (blankShown ? '' : opts.blankText);
      body = h('span', { class: 'blank ' + (opts.blankClass || '') }, text || '＿');
      blankShown = true;
    } else body = h('span', { class: 'tok-hz' + (focus && opts.highlightFocus ? ' hl' : '') }, hz);
    const tappable = !punct && !isBlank;
    const tok = h('span', { class: 'tok' + (tappable ? ' tap' : ''), onclick: tappable ? (e) => { e.stopPropagation(); openToken(hz, py); } : null }, pyEl, body);
    // Satzzeichen bleiben beim Wort davor und rutschen nie allein in die nächste Zeile
    const prev = box.lastChild;
    if (punct && prev && '，。？！、：；,.?!'.includes(hz[0])) {
      const group = prev.classList.contains('tok-group') ? prev : h('span', { class: 'tok-group' });
      if (group !== prev) { box.replaceChild(group, prev); group.appendChild(prev); }
      group.appendChild(tok);
    } else box.appendChild(tok);
  });
  return box;
}

/** Zeichen eines Wortes als antippbare Silbenkarten */
export function syllableRow(hz, syls) {
  const chars = [...hz];
  return h('div', { class: 'syl-row' }, chars.map((ch, i) => {
    const syl = syls[i] || '';
    const c = ctx.repo.charByC.get(ch);
    return h('button', { class: 'syl-card', onclick: (e) => { e.stopPropagation(); openChar(ch, syl); } },
      syl ? h('span', { class: 'syl-py' }, coloredSyl(syl)) : null,
      h('span', { class: 'syl-hz' }, ch),
      c ? h('span', { class: 'syl-de' }, meaning(c, ctx.lang).split(/[,;(]/)[0]) : null);
  }));
}

export function playSyllableOr(ch, syl) {
  Sound.syllable(sylKey(syl)).then((r) => { if (r === null) Sound.word(ch); });
}

export function openToken(hz, py) {
  const w = ctx.repo.words.find((x) => x.hz === hz && (!py || x.py === py)) || ctx.repo.wordByHz.get(hz);
  if (w) return openWord(w);
  if ([...hz].length === 1 && ctx.repo.charByC.has(hz)) return openChar(hz, py);
  Sound.word(hz);
  modal({ title: hz, body: h('div', null, h('div', { class: 'big-py' }, py || ''), h('p', { class: 'muted' }, 'Name oder Zahl'),
    syllableRow(hz, splitPinyin(hz, py))) });
}

const splitPinyin = (hz, py) => {
  const chars = [...hz];
  if (chars.length === 1) return [py];
  return chars.map((c) => ctx.repo.charByC.get(c)?.py?.[0] || '');
};

export function openWord(w) {
  Sound.word(w.hz);
  const syls = w.syl?.length === [...w.hz].length ? w.syl : splitPinyin(w.hz, w.py);
  const hint = sandhiHint(syls, [...w.hz]);
  const stageLabel = { new: 'noch nicht gelernt', learning: 'lernst du gerade', solid: 'sitzt schon gut', secure: 'sicher gelernt' }[pathStore.stageOf(`w:${w.id}:u`)];
  const m = modal({
    title: null,
    body: h('div', { class: 'sheet' },
      h('div', { class: 'row-gap center' }, h('div', { class: 'sheet-hz' }, w.hz), h('button', { class: 'icon-btn', 'aria-label': 'Anhören', onclick: () => Sound.word(w.hz) }, '🔊'),
        h('button', { class: 'chip', onclick: () => Sound.word(w.hz, 0.7) }, 'langsam')),
      h('div', { class: 'big-py' }, w.syl?.length ? w.syl.map(coloredSyl) : w.py),
      h('div', { class: 'big-meaning' }, meaning(w, ctx.lang)),
      h('div', { class: 'muted small' }, [posText(w, ctx.lang), `HSK ${w.hsk}`, stageLabel].filter(Boolean).join(' · ')),
      hint ? h('div', { class: 'tip-box' }, hint) : null,
      h('div', { class: 'sheet-label' }, [...w.hz].length > 1 ? 'Die Silben einzeln (antippen)' : 'Das Zeichen (antippen)'),
      syllableRow(w.hz, syls),
      store.settings.showTrad && w.tr ? h('div', { class: 'muted small' }, `Langzeichen: ${w.tr}`) : null),
  });
  return m;
}

export function openChar(ch, syl) {
  const c = ctx.repo.charByC.get(ch);
  const py = syl || c?.py?.[0] || '';
  const tone = py ? Pinyin.toneOf(py) : 5;
  playSyllableOr(ch, py);
  const comps = c ? componentsOf(c).filter((x) => x !== ch) : [];
  const words = ctx.repo.wordsWithChar(ch, 6);
  const m = modal({
    title: null,
    body: h('div', { class: 'sheet' },
      h('div', { class: 'row-gap center' }, h('div', { class: 'sheet-hz' }, ch),
        h('button', { class: 'icon-btn', 'aria-label': 'Anhören', onclick: () => playSyllableOr(ch, py) }, '🔊'),
        h('button', { class: 'chip', onclick: () => Sound.syllable(sylKey(py), 0.7) }, 'langsam')),
      py ? h('div', { class: 'row-gap center' }, toneShape(tone), h('div', null, h('div', { class: 'big-py' }, coloredSyl(py)), h('div', { class: 'muted small' }, toneName(tone)))) : null,
      c ? h('div', { class: 'big-meaning' }, meaning(c, ctx.lang)) : h('div', { class: 'muted' }, 'Keine Einzelbedeutung hinterlegt'),
      comps.length ? [h('div', { class: 'sheet-label' }, 'Bausteine'), h('div', { class: 'chips' }, comps.map((x) => {
        const r = ctx.repo.radicalByR.get(x) || ctx.repo.charByC.get(x);
        return h('span', { class: 'comp' }, h('span', { class: 'comp-hz' }, x), r ? h('span', { class: 'small' }, meaning(r, ctx.lang).slice(0, 24)) : null);
      }))] : null,
      words.length ? [h('div', { class: 'sheet-label' }, 'Kommt vor in'), h('div', { class: 'list' }, words.map((w) =>
        h('button', { class: 'row-item', onclick: () => { m.close(); openWord(w); } }, h('span', { class: 'hz-cell small' }, w.hz),
          h('span', { class: 'grow left' }, h('div', null, w.py), h('div', { class: 'small muted' }, meaning(w, ctx.lang))))))] : null,
      c ? h('button', { class: 'btn outline', onclick: () => { m.close(); ctx.nav.push({ id: 'chardetail', charId: c.id }); } }, 'Strichfolge ansehen') : null),
  });
  return m;
}
