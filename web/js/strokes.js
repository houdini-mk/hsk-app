// Strichprüfung und Schreib-Sitzung – Port von Strokes.kt und WriteSession.kt.
// Zeichenraum 1024×1024, y nach unten (Mittellinien sind bereits umgerechnet, siehe data.js).

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const StrokeMatcher = {
  AVG_DIST: 115,
  END_DIST: 230,

  length(pts) { let s = 0; for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]); return s; },

  resample(pts, n) {
    if (!pts.length) return [];
    if (pts.length === 1) return Array(n).fill(pts[0]);
    const total = StrokeMatcher.length(pts);
    if (total === 0) return Array(n).fill(pts[0]);
    const step = total / (n - 1);
    const out = [pts[0]];
    let acc = 0, i = 1, prev = pts[0];
    while (out.length < n - 1 && i < pts.length) {
      const cur = pts[i];
      const seg = dist(prev, cur);
      if (acc + seg >= step && seg > 0) {
        const t = (step - acc) / seg;
        const np = { x: prev.x + (cur.x - prev.x) * t, y: prev.y + (cur.y - prev.y) * t };
        out.push(np); prev = np; acc = 0;
      } else { acc += seg; prev = cur; i++; }
    }
    while (out.length < n) out.push(pts[pts.length - 1]);
    return out;
  },

  matches(user, median, leniency = 1) {
    if (!user.length || !median.length) return false;
    const u = StrokeMatcher.resample(user, 24);
    const m = StrokeMatcher.resample(median, 48);
    let sum = 0;
    for (const p of u) sum += Math.min(...m.map((q) => dist(q, p)));
    const avg = sum / u.length;
    if (avg > StrokeMatcher.AVG_DIST * leniency) return false;
    const start = dist(u[0], m[0]);
    const end = dist(u[u.length - 1], m[m.length - 1]);
    if (start > StrokeMatcher.END_DIST * leniency || end > StrokeMatcher.END_DIST * leniency) return false;
    const lu = StrokeMatcher.length(u), lm = StrokeMatcher.length(m);
    if (lm > 120) {
      const ratio = lu / lm;
      if (ratio < 0.35 / leniency || ratio > 2.6 * leniency) return false;
      if (dist(u[0], m[0]) > dist(u[0], m[m.length - 1])) return false;
    }
    return true;
  },
};

export class WriteSession {
  static MISTAKES_PER_CHAR = 3;
  static MAX_ERRORS = 3;
  static AUTO_HINT_AFTER = 3;

  constructor(items, fromMemory) {
    this.items = items; this.fromMemory = fromMemory;
    this.index = 0; this.stroke = 0; this.mistakesOnStroke = 0; this.mistakesOnChar = 0;
    this.hintUsed = false; this.charFinished = false; this.status = 'IN_PROGRESS'; this.wrongItems = [];
  }
  get current() { return this.items[this.index]; }
  get total() { return this.items.length; }
  get errors() { return this.wrongItems.length; }
  get doomed() { return this.errors >= WriteSession.MAX_ERRORS; }
  get showStrokeHint() { return this.mistakesOnStroke >= WriteSession.AUTO_HINT_AFTER; }
  get currentWasWrong() { return this.wrongItems.some((x) => x.id === this.current.id); }

  /** 'CORRECT' | 'WRONG' | 'CHAR_DONE' */
  onStroke(user, strokes) {
    if (this.charFinished || this.status !== 'IN_PROGRESS') return 'CHAR_DONE';
    const median = strokes.medians[this.stroke];
    if (!median) return 'CHAR_DONE';
    const leniency = this.mistakesOnStroke >= 2 ? 1.35 : 1;
    if (StrokeMatcher.matches(user, median, leniency)) {
      this.stroke++; this.mistakesOnStroke = 0;
      if (this.stroke >= strokes.count) { this.finishChar(); return 'CHAR_DONE'; }
      return 'CORRECT';
    }
    this.mistakesOnStroke++; this.mistakesOnChar++;
    return 'WRONG';
  }
  useHint() { if (this.fromMemory) this.hintUsed = true; }
  finishChar() {
    this.charFinished = true;
    if (this.mistakesOnChar >= WriteSession.MISTAKES_PER_CHAR || this.hintUsed) {
      if (!this.wrongItems.some((x) => x.id === this.current.id)) this.wrongItems.push(this.current);
    }
  }
  next() {
    if (!this.charFinished) return;
    if (this.index + 1 >= this.items.length) { this.status = this.errors >= WriteSession.MAX_ERRORS ? 'FAILED' : 'PASSED'; return; }
    this.index++; this.stroke = 0; this.mistakesOnStroke = 0; this.mistakesOnChar = 0; this.hintUsed = false; this.charFinished = false;
  }
  restartChar() {
    this.stroke = 0; this.mistakesOnStroke = 0; this.charFinished = false;
    this.wrongItems = this.wrongItems.filter((x) => x.id !== this.current.id);
  }
}
