// Chinesisch in deutschen Erklärtexten: Pinyin über die Zeichen, beim ersten Auftreten die Bedeutung dahinter.
import { h } from '../util.js';
import { ctx } from '../ctx.js';
import { meaning } from '../data.js';
import { pathStore } from '../core/state.js';
import { openToken } from './tap.js';

const HAN = /[\u3400-\u9fff\uf900-\ufaff]+/g;
const MAX_WORD = 4;

/** Zeichenfolge in Wörter des Wortschatzes zerlegen (längster Treffer zuerst) */
export function segment(run, readings) {
  const chars = [...run], out = [];
  for (let i = 0; i < chars.length;) {
    let len = Math.min(MAX_WORD, chars.length - i);
    while (len > 1 && !ctx.repo.wordByHz.has(chars.slice(i, i + len).join(''))) len--;
    const hz = chars.slice(i, i + len).join('');
    // Mehrfachlesungen (只 zhī/zhǐ): die Lesung aus den Beispielsätzen gilt
    const py = readings?.get(hz);
    out.push({ hz, word: (py && ctx.repo.words.find((w) => w.hz === hz && w.py === py)) || ctx.repo.wordByHz.get(hz) || null });
    i += len;
  }
  return out;
}

/** Pinyin je Zeichen */
export function syllablesOf(hz, word = ctx.repo.wordByHz.get(hz)) {
  const chars = [...hz];
  if (word?.syl?.length === chars.length) return word.syl;
  if (word && chars.length === 1) return [word.py];
  return chars.map((c) => ctx.repo.wordByHz.get(c)?.py || ctx.repo.charByC.get(c)?.py?.[0] || '');
}

/** Pinyin einer beliebigen Zeichenfolge, z. B. für Antwortknöpfe */
export const pinyinOfText = (text) => String(text).split(/([\u3400-\u9fff]+)/).map((part) =>
  /[\u3400-\u9fff]/.test(part) ? segment(part).map((s) => syllablesOf(s.hz, s.word).join('')).join(' ') : part.trim()).filter(Boolean).join(' ');

/** Lesungen aus Beispielsätzen [[Zeichen, Pinyin], …] */
export const readingsFrom = (sentences = []) => new Map(sentences.flatMap((s) => s.t.filter((x) => x[1]).map((x) => [x[0], x[1]])));

const shortMeaning = (w) => {
  const m = meaning(w, ctx.lang).split(/[;；]/)[0].trim().replace(/^\((.*)\)$/, '$1').replace(/\bZW\b/g, 'Zählwort').replace(/\s*\(([^)]*)\)/g, ', $1');
  return m.length > 42 ? m.slice(0, 40).replace(/[ ,]+\S*$/, '') + ' …' : m;
};

/**
 * Text mit Zeichen als Knoten. opts.gloss: Bedeutung bei noch nicht gelernten Wörtern nennen,
 * opts.seen: gemeinsames Set, damit sie in einer Erklärung nur beim ersten Mal steht.
 */
export function annotate(text, { gloss = false, seen = new Set(), readings } = {}) {
  if (!text) return [];
  const learned = gloss ? ctx.path.learned(pathStore.state).words : null;
  const out = [];
  let last = 0;
  for (const m of String(text).matchAll(HAN)) {
    out.push(text.slice(last, m.index));
    const parts = segment(m[0], readings);
    for (const p of parts) {
      const syl = syllablesOf(p.hz, p.word);
      out.push(h('ruby', { class: 'hz-ruby', onclick: (e) => { e.stopPropagation(); openToken(p.hz, p.word?.py); } },
        [...p.hz].flatMap((c, i) => [c, h('rt', null, syl[i] || '')])));
    }
    last = m.index + m[0].length;
    // Bedeutung nur für ein einzelnes Wort, nur einmal, nicht wenn der Text sie schon in Klammern nennt
    const w = parts.length === 1 ? parts[0].word : null;
    const explained = /^\s*[(（]/.test(text.slice(last));
    if (gloss && w && !seen.has(w.hz) && !explained && !learned.has(w.id)) out.push(` (${shortMeaning(w)})`);
    parts.forEach((p) => seen.add(p.hz));
  }
  out.push(text.slice(last));
  return out.filter((x) => x !== '');
}
