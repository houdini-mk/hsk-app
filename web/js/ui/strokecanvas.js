// Zeichenfläche für Strichfolge und Schreiben (Canvas 2D, Pointer-Events für Maus, Stift und Finger).
import { h } from '../util.js';

const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#888';
const SPACE = 1024;

export class StrokeCanvas {
  /**
   * @param strokes {paths, medians(y nach unten), count}
   * @param opts {showOutline, onStroke(points) → void}
   */
  constructor(strokes, opts = {}) {
    this.strokes = strokes;
    this.paths = strokes.paths.map((d) => new Path2D(d));
    this.showOutline = opts.showOutline ?? true;
    this.onStroke = opts.onStroke || null;
    this.doneStrokes = opts.doneStrokes ?? 0;
    this.hintStroke = null;
    this.anim = null;
    this.userPts = null;
    this.flashPts = null;
    this.canvas = h('canvas', { class: 'stroke-canvas', 'aria-label': 'Strichfolge' });
    this.el = h('div', { class: 'stroke-wrap' }, this.canvas);
    this.size = 300;
    this.ro = new ResizeObserver(() => this.fit());
    this.ro.observe(this.el);
    if (this.onStroke) this.bind();
    this.fit();
  }

  fit() {
    const w = Math.max(160, Math.min(440, this.el.clientWidth || 300));
    if (w === this.size && this.canvas.width) return this.draw();
    this.size = w;
    const dpr = window.devicePixelRatio || 1;
    this.canvas.style.width = w + 'px'; this.canvas.style.height = w + 'px';
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(w * dpr);
    this.dpr = dpr;
    this.draw();
  }

  set(p) { Object.assign(this, p); this.draw(); }
  destroy() { this.ro.disconnect(); cancelAnimationFrame(this.raf); }

  // ---- Zeichnen
  draw() {
    const c = this.canvas.getContext('2d');
    const px = this.size * (this.dpr || 1);
    const sc = px / SPACE;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, px, px);
    const ink = cssVar('--ink'), outline = cssVar('--stroke-outline'), grid = cssVar('--stroke-grid'), hint = cssVar('--stroke-hint'), wrong = cssVar('--wrong-border');

    // Raster
    c.lineWidth = Math.max(1, px / 300);
    c.strokeStyle = grid; c.setLineDash([px / 60, px / 60]);
    c.strokeRect(0.5, 0.5, px - 1, px - 1);
    c.beginPath(); c.moveTo(px / 2, 0); c.lineTo(px / 2, px); c.moveTo(0, px / 2); c.lineTo(px, px / 2); c.stroke();
    c.setLineDash([]);

    // Quellkoordinaten: y nach oben, Grundlinie 900
    const toScreen = () => c.setTransform(sc, 0, 0, -sc, 0, 900 * sc);
    const fill = (i, color) => { toScreen(); c.fillStyle = color; c.fill(this.paths[i]); };

    if (this.showOutline) for (let i = 0; i < this.paths.length; i++) fill(i, outline);

    const total = this.paths.length;
    if (this.anim) {
      for (let i = 0; i < this.anim.i && i < total; i++) fill(i, ink);
      if (this.anim.i < total) this.partial(c, sc, this.anim.i, this.anim.t, ink);
    } else {
      const n = Math.min(this.doneStrokes, total);
      for (let i = 0; i < n; i++) fill(i, ink);
      if (this.hintStroke !== null && this.hintStroke < total) fill(this.hintStroke, hint);
    }

    c.setTransform(1, 0, 0, 1, 0, 0);
    // Gezeichnete Linie des Nutzers
    const line = (pts, color) => {
      if (!pts || pts.length < 2) return;
      c.setTransform(sc, 0, 0, sc, 0, 0);
      c.strokeStyle = color; c.lineWidth = 56; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(pts[0].x, pts[0].y); for (const p of pts) c.lineTo(p.x, p.y); c.stroke();
      c.setTransform(1, 0, 0, 1, 0, 0);
    };
    line(this.userPts, ink);
    line(this.flashPts, wrong);
  }

  /** Strich i bis zum Anteil t entlang der Mittellinie füllen (Umriss als Maske). */
  partial(c, sc, i, t, color) {
    const m = this.strokes.medians[i];
    if (!m || m.length < 2) return;
    let len = 0; const seg = [];
    for (let k = 1; k < m.length; k++) { const d = Math.hypot(m[k].x - m[k - 1].x, m[k].y - m[k - 1].y); seg.push(d); len += d; }
    let want = len * t;
    c.save();
    c.setTransform(sc, 0, 0, -sc, 0, 900 * sc);
    c.clip(this.paths[i]);
    c.setTransform(sc, 0, 0, sc, 0, 0);
    c.strokeStyle = color; c.lineWidth = 150; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(m[0].x, m[0].y);
    for (let k = 1; k < m.length; k++) {
      if (want >= seg[k - 1]) { c.lineTo(m[k].x, m[k].y); want -= seg[k - 1]; }
      else { const f = want / seg[k - 1]; c.lineTo(m[k - 1].x + (m[k].x - m[k - 1].x) * f, m[k - 1].y + (m[k].y - m[k - 1].y) * f); break; }
    }
    c.stroke();
    c.restore();
  }

  animate() {
    cancelAnimationFrame(this.raf);
    this.anim = { i: 0, t: 0 };
    const n = this.paths.length;
    const dur = (i) => {
      const m = this.strokes.medians[i] || []; let len = 0;
      for (let k = 1; k < m.length; k++) len += Math.hypot(m[k].x - m[k - 1].x, m[k].y - m[k - 1].y);
      return Math.max(350, Math.min(900, len * 1.1));
    };
    let last = performance.now();
    const step = (now) => {
      if (!this.anim) return;
      this.anim.t += (now - last) / dur(this.anim.i); last = now;
      if (this.anim.t >= 1) { this.anim.i++; this.anim.t = 0; if (this.anim.i >= n) { this.anim = null; this.draw(); return; } }
      this.draw();
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
  stopAnimation() { cancelAnimationFrame(this.raf); this.anim = null; this.draw(); }

  // ---- Eingabe
  point(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * SPACE, y: ((e.clientY - r.top) / r.height) * SPACE };
  }
  bind() {
    const cv = this.canvas;
    cv.style.touchAction = 'none';
    cv.addEventListener('pointerdown', (e) => {
      if (this.anim) this.stopAnimation();
      cv.setPointerCapture(e.pointerId);
      this.userPts = [this.point(e)]; this.flashPts = null; this.draw();
    });
    cv.addEventListener('pointermove', (e) => {
      if (!this.userPts) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of (evs.length ? evs : [e])) this.userPts.push(this.point(ev));
      this.draw();
    });
    const end = (e) => {
      if (!this.userPts) return;
      const pts = this.userPts; this.userPts = null;
      this.draw();
      if (pts.length >= 3) this.onStroke(pts, this);
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', () => { this.userPts = null; this.draw(); });
  }

  /** Falschen Strich kurz rot zeigen. */
  flash(pts) {
    this.flashPts = pts; this.draw();
    clearTimeout(this.ft);
    this.ft = setTimeout(() => { this.flashPts = null; this.draw(); }, 450);
  }
}
