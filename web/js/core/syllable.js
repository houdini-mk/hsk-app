// Pinyin-Silben: Schlüssel für Aufnahmen, Tonnummern, Tonwechsel (3+3, 不, 一).
import { Pinyin } from '../data.js';

/** 'lǜ' → 'lv4', 'ma' → 'ma5' */
export function sylKey(syl) {
  const [base, tone] = Pinyin.split(syl);
  return base.toLowerCase().replace(/ü/g, 'v') + tone;
}

export const toneOf = (syl) => Pinyin.toneOf(syl);

/**
 * Gesprochene Töne eines Wortes oder Satzstücks.
 * @param syls  Pinyin-Silben in Reihenfolge
 * @param chars zugehörige Zeichen (für 不 und 一), gleiche Länge oder null
 * @returns [{written, spoken}] Tonnummern
 */
export function spokenTones(syls, chars = null) {
  const written = syls.map(toneOf);
  const spoken = written.slice();
  for (let i = written.length - 2; i >= 0; i--) {
    const c = chars?.[i];
    const next = spoken[i + 1] === 2 && written[i + 1] === 3 ? 3 : written[i + 1];
    if (c === '不' && written[i] === 4 && next === 4) spoken[i] = 2;
    else if (c === '一' && written[i] === 1) {
      if (next === 4) spoken[i] = 2;
      else if (next >= 1 && next <= 3) spoken[i] = 4;
    } else if (written[i] === 3 && written[i + 1] === 3) spoken[i] = 2;
  }
  return written.map((w, i) => ({ written: w, spoken: spoken[i] }));
}

/** Hinweistext, falls sich beim Sprechen ein Ton ändert, sonst '' */
export function sandhiHint(syls, chars) {
  const t = spokenTones(syls, chars);
  const changed = t.map((x, i) => (x.spoken !== x.written ? `${syls[i]} wie ${x.spoken}. Ton` : null)).filter(Boolean);
  return changed.length ? 'gesprochen: ' + changed.join(', ') : '';
}
