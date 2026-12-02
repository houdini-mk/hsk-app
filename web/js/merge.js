// Zusammenführung des Fortschritts (Web und Android verwenden dasselbe Format).
//
// Dokument:
// {
//   passed:   { slot: [key, …] }                 Vereinigung
//   lessons:  [id, …]                            Vereinigung
//   grammar:  [id, …]                            Vereinigung
//   errors:   { slot: { t, ids: [int, …] } }     neuester Zeitstempel gewinnt
//   marathon: { slot: { t, s: "json" | null } }  neuester Zeitstempel gewinnt (null = zurückgesetzt)
//   srs:      { key: { box, due, t } }           je Schlüssel neuester Zeitstempel gewinnt
// }

export function emptyDoc() {
  return { passed: {}, lessons: [], grammar: [], errors: {}, marathon: {}, srs: {} };
}

const union = (a = [], b = []) => [...new Set([...a, ...b])];

export function mergeDocs(a, b) {
  const out = emptyDoc();
  for (const slot of new Set([...Object.keys(a.passed || {}), ...Object.keys(b.passed || {})])) {
    out.passed[slot] = union(a.passed?.[slot], b.passed?.[slot]);
  }
  out.lessons = union(a.lessons, b.lessons);
  out.grammar = union(a.grammar, b.grammar);
  for (const field of ['errors', 'marathon']) {
    for (const slot of new Set([...Object.keys(a[field] || {}), ...Object.keys(b[field] || {})])) {
      const x = a[field]?.[slot], y = b[field]?.[slot];
      out[field][slot] = !x ? y : !y ? x : (y.t > x.t ? y : x);
    }
  }
  for (const key of new Set([...Object.keys(a.srs || {}), ...Object.keys(b.srs || {})])) {
    const x = a.srs?.[key], y = b.srs?.[key];
    out.srs[key] = !x ? y : !y ? x : (y.t > x.t ? y : x);
  }
  return out;
}

/** Gleicher Inhalt? (Reihenfolge in Listen egal) */
export function sameDoc(a, b) {
  const canon = (d) => JSON.stringify({
    passed: Object.fromEntries(Object.entries(d.passed || {}).map(([k, v]) => [k, [...v].sort()]).filter(([, v]) => v.length).sort()),
    lessons: [...(d.lessons || [])].sort(), grammar: [...(d.grammar || [])].sort(),
    errors: Object.fromEntries(Object.entries(d.errors || {}).map(([k, v]) => [k, { t: v.t, ids: [...v.ids].sort((x, y) => x - y) }]).sort()),
    marathon: Object.fromEntries(Object.entries(d.marathon || {}).sort()),
    srs: Object.fromEntries(Object.entries(d.srs || {}).sort()),
  });
  return canon(a) === canon(b);
}

// ---- Umwandlung für Firestore: SRS als Liste "key|box|due|t" (Android speichert Mengen von Strings)
export function toRemote(doc) {
  return {
    v: 1,
    passed: Object.fromEntries(Object.entries(doc.passed).filter(([, v]) => v.length).map(([k, v]) => [k, [...v]])),
    lessons: [...doc.lessons],
    grammar: [...doc.grammar],
    errors: Object.fromEntries(Object.entries(doc.errors).map(([k, v]) => [k, { t: v.t, ids: [...v.ids] }])),
    marathon: Object.fromEntries(Object.entries(doc.marathon).map(([k, v]) => [k, { t: v.t, s: v.s ?? null }])),
    srs: Object.entries(doc.srs).map(([key, v]) => `${key}|${v.box}|${v.due}|${v.t}`),
  };
}

export function fromRemote(r) {
  const doc = emptyDoc();
  if (!r) return doc;
  doc.passed = r.passed || {};
  doc.lessons = r.lessons || [];
  doc.grammar = r.grammar || [];
  doc.errors = r.errors || {};
  doc.marathon = r.marathon || {};
  for (const s of r.srs || []) {
    const p = s.split('|');
    if (p.length < 3) continue;
    doc.srs[p[0]] = { box: parseInt(p[1], 10), due: parseInt(p[2], 10), t: p[3] ? parseInt(p[3], 10) : 0 };
  }
  return doc;
}
