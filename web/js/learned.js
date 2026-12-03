// Gelernter Stoff – wird allein aus dem Kurs abgeleitet (erledigte Lektionen und Grammatik).
// Es wird nichts zusätzlich gespeichert: alter Fortschritt bleibt unverändert, der Lernstand folgt dem Kurs.
import { componentsOf } from './data.js';

let introCache = null;

/**
 * Pro Lektion: welche Zeichen und Bausteine dort zum ersten Mal vorkommen (in Kursreihenfolge).
 * Map lessonId → { chars: [Zeichen], radicals: [Baustein] }
 */
export function introduced(repo) {
  if (introCache && introCache.repo === repo) return introCache.map;
  const map = new Map();
  const seenChars = new Set(), seenRadicals = new Set();
  for (const lesson of repo.course.lessons) {
    const chars = [], radicals = [];
    for (const id of lesson.wordIds) {
      const w = repo.wordById.get(id);
      if (!w) continue;
      for (const ch of [...w.hz]) {
        const c = repo.charByC.get(ch);
        if (c && !seenChars.has(c.id)) { seenChars.add(c.id); chars.push(c); }
      }
    }
    for (const c of chars) {
      for (const comp of radicalsOf(repo, c)) {
        if (!seenRadicals.has(comp.id)) { seenRadicals.add(comp.id); radicals.push(comp); }
      }
    }
    map.set(lesson.id, { chars, radicals });
  }
  introCache = { repo, map };
  return map;
}

/** Bausteine eines Zeichens, die in der Bausteinliste vorkommen (Radikal + Zerlegung) */
export function radicalsOf(repo, c) {
  const out = [], seen = new Set();
  const add = (r) => { const x = repo.radicalByR.get(r); if (x && !seen.has(x.id)) { seen.add(x.id); out.push(x); } };
  if (c.rad) add(c.rad);
  componentsOf(c).forEach(add);
  add(c.c);
  return out;
}

/** Lernstand aus dem Kurs: Mengen von Wort-, Zeichen- und Baustein-IDs sowie Grammatik-IDs */
export function learnedState(repo, lessonsDone, grammarDone) {
  const words = new Set(), chars = new Set(), radicals = new Set(), grammar = new Set(grammarDone);
  const intro = introduced(repo);
  for (const lesson of repo.course.lessons) {
    if (!lessonsDone.has(lesson.id)) continue;
    lesson.wordIds.forEach((id) => words.add(id));
    lesson.grammarIds.forEach((g) => grammar.add(g));
    const i = intro.get(lesson.id);
    i.chars.forEach((c) => chars.add(c.id));
    i.radicals.forEach((r) => radicals.add(r.id));
  }
  // Zeichen anderer Wörter derselben Lektionen sind durch `introduced` bereits abgedeckt
  return { words, chars, radicals, grammar };
}

/** Gelernte Einträge eines Trainer-Modus (aus dem Kurs) */
export function learnedItems(repo, mode, L) {
  switch (mode) {
    case 'WORDS': return repo.words.filter((w) => L.words.has(w.id));
    case 'TONES': return repo.tonesWords.filter((w) => L.words.has(w.id));
    case 'CHARS': return repo.chars.filter((c) => L.chars.has(c.id));
    case 'WRITE': return repo.chars.filter((c) => L.chars.has(c.id) && c.n > 0);
    default: return repo.radicals.filter((r) => L.radicals.has(r.id));
  }
}
