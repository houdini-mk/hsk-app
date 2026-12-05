/** Gelernte Einträge eines freien Trainers (L = Lernstand aus dem Lernweg) */
export function learnedItems(repo, mode, L) {
  switch (mode) {
    case 'WORDS': return repo.words.filter((w) => L.words.has(w.id));
    case 'TONES': return repo.tonesWords.filter((w) => L.words.has(w.id));
    case 'CHARS': return repo.chars.filter((c) => L.chars.has(c.id));
    case 'WRITE': return repo.chars.filter((c) => L.chars.has(c.id) && c.n > 0);
    default: return repo.radicals.filter((r) => L.radicals.has(r.id));
  }
}
