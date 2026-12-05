// Tonhöhe aus dem Mikrofon (YIN), wie in tools/build_audio.py. Die Aufnahme bleibt auf dem Gerät.
export const RATE = 16000;

export function yin(x, { rate = RATE, fmin = 70, fmax = 500, frame = 640, hop = 160, threshold = 0.15, fallback = 0.45 } = {}) {
  const tauMin = Math.floor(rate / fmax), tauMax = Math.floor(rate / fmin);
  let peak = 0;
  for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
  peak ||= 1;
  const out = [];
  const d = new Float64Array(tauMax + 1), norm = new Float64Array(tauMax + 1);
  for (let start = 0; start < x.length - frame - tauMax; start += hop) {
    let e = 0;
    for (let i = 0; i < frame; i++) e += x[start + i] * x[start + i];
    if (Math.sqrt(e / frame) < Math.max(0.025 * peak, 0.008)) { out.push(0); continue; }
    for (let t = 1; t <= tauMax; t++) {
      let s = 0;
      for (let i = 0; i < frame; i++) { const v = x[start + i] - x[start + i + t]; s += v * v; }
      d[t] = s;
    }
    let cum = 0;
    norm[0] = 1;
    for (let t = 1; t <= tauMax; t++) { cum += d[t]; norm[t] = cum ? (d[t] * t) / cum : 1; }
    let tau = 0;
    for (let t = tauMin; t <= tauMax; t++) {
      if (norm[t] < threshold) {
        while (t + 1 <= tauMax && norm[t + 1] < norm[t]) t++;
        tau = t;
        break;
      }
    }
    if (!tau) {
      let best = tauMin;
      for (let t = tauMin; t <= tauMax; t++) if (norm[t] < norm[best]) best = t;
      if (norm[best] >= fallback) { out.push(0); continue; }
      tau = best;
    }
    let refined = tau;
    if (tau >= 1 && tau < tauMax) {
      const a = norm[tau - 1], b = norm[tau], c = norm[tau + 1], den = a - 2 * b + c;
      if (den) refined = tau + (0.5 * (a - c)) / den;
    }
    out.push(rate / refined);
  }
  return out;
}

const median = (a) => { const s = a.slice().sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Stimmhafter Teil als Halbtöne relativ zum Median, auf feste Punktzahl; null wenn zu kurz */
export function contour(x, points = 20) {
  const f0 = yin(x);
  const voiced = f0.map((f, i) => [i, f]).filter(([, f]) => f > 0);
  if (voiced.length < 5) return null;
  let values = voiced.map(([, f]) => 12 * Math.log2(f));
  const med = median(values);
  values = values.map((v) => (v - med > 9 ? v - 12 : med - v > 9.5 ? v + 12 : v));
  const smooth = values.map((_, i) => median(values.slice(Math.max(0, i - 2), i + 3)));
  const ref = median(smooth);
  const first = voiced[0][0], last = voiced[voiced.length - 1][0];
  const out = [];
  for (let p = 0; p < points; p++) {
    const pos = first + ((last - first) * p) / (points - 1);
    let k = voiced.findIndex(([i]) => i >= pos);
    if (k < 0) k = voiced.length - 1;
    const [i1] = voiced[k], [i0] = voiced[Math.max(0, k - 1)];
    const v = i1 === i0 ? smooth[k] : smooth[Math.max(0, k - 1)] + ((smooth[k] - smooth[Math.max(0, k - 1)]) * (pos - i0)) / (i1 - i0);
    out.push(Math.round((v - ref) * 10) / 10);
  }
  return { points: out, hz: 2 ** (ref / 12) };
}

/**
 * Ähnlichkeit zweier Verläufe (0…1) und eine kurze deutsche Rückmeldung.
 * Verglichen wird die Form, nicht die absolute Höhe. Nur ein Anhaltspunkt, keine Prüfung.
 */
export function compare(reference, own, tone) {
  const n = Math.min(reference.length, own.length);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += Math.abs(reference[i] - own[i]);
  const diff = sum / n;
  const score = Math.max(0, Math.min(1, 1 - (diff - 0.8) / 4));
  const part = (a, from, to) => { const s = a.slice(Math.floor(a.length * from), Math.ceil(a.length * to)); return s.reduce((x, y) => x + y, 0) / s.length; };
  const change = (a) => part(a, 0.8, 1) - part(a, 0, 0.2);
  const range = (a) => Math.max(...a) - Math.min(...a);
  let hint = '';
  if (tone === 1 && range(own) > 3) hint = 'Halte die Höhe gleich – nicht steigen und nicht fallen.';
  else if (tone === 2 && change(own) < 1.5) hint = 'Gleich nach oben steigen, wie eine erstaunte Frage.';
  else if (tone === 3 && part(own, 0.3, 0.7) > part(own, 0, 0.2) - 0.5) hint = 'Bleib in der Mitte wirklich tief.';
  else if (tone === 4 && change(own) > -3) hint = 'Höher anfangen und entschieden ganz nach unten.';
  else if (score < 0.6) hint = 'Hör noch einmal hin und mach die Melodie nach.';
  return { score, hint };
}

// ---------------------------------------------------------------- Aufnahme
export const micAvailable = () => !!navigator.mediaDevices?.getUserMedia && (window.AudioContext || window.webkitAudioContext);

/** Nimmt bis zu maxMs auf (stop() beendet früher) und liefert 16-kHz-Samples */
export async function record(maxMs = 3000) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true } });
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const audio = new Ctx();
  const source = audio.createMediaStreamSource(stream);
  const node = audio.createScriptProcessor(4096, 1, 1);
  const chunks = [];
  node.onaudioprocess = (e) => chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
  source.connect(node);
  node.connect(audio.destination);
  let finish;
  const done = new Promise((resolve) => { finish = resolve; });
  const stop = async () => {
    clearTimeout(timer);
    node.disconnect(); source.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    const length = chunks.reduce((n, c) => n + c.length, 0);
    const all = new Float32Array(length);
    let off = 0;
    for (const c of chunks) { all.set(c, off); off += c.length; }
    const rate = audio.sampleRate;
    await audio.close();
    finish(resample(all, rate, RATE));
  };
  const timer = setTimeout(stop, maxMs);
  return { stop, result: done };
}

export function resample(x, from, to) {
  if (from === to) return x;
  const n = Math.floor((x.length * to) / from);
  const out = new Float32Array(n);
  const step = from / to;
  for (let i = 0; i < n; i++) {
    // Mittelwert als einfacher Tiefpass gegen Spiegelfrequenzen
    const a = Math.floor(i * step), b = Math.min(x.length, Math.floor((i + 1) * step));
    let s = 0;
    for (let k = a; k < b; k++) s += x[k];
    out[i] = b > a ? s / (b - a) : x[a] || 0;
  }
  return out;
}
