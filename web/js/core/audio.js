// Wiedergabe: echte Aufnahmen (audio-cmn, CC BY-SA), sonst Gerätestimme.
import { Speaker } from '../tts.js';

let index = null, loading = null;
const BASE = 'data/audio/';

export function loadAudioIndex() {
  if (index) return Promise.resolve(index);
  loading ||= fetch(BASE + 'index.json').then((r) => r.json()).then((j) => (index = j)).catch(() => (index = { s: {}, w: {} }));
  return loading;
}

const fileOfWord = (hz) => [...hz].map((c) => c.codePointAt(0).toString(16)).join('-');

let current = null;
function playFile(url, rate = 1) {
  stop();
  const a = new Audio(url);
  a.playbackRate = rate;
  current = a;
  return a.play().catch(() => {});
}
export function stop() {
  if (current) { current.pause(); current = null; }
  Speaker.stop();
}

export const Sound = {
  /** Einzelsilbe wie 'ma3' */
  async syllable(key, rate = 1) {
    const idx = await loadAudioIndex();
    if (key in idx.s) return playFile(`${BASE}s/${key}.mp3`, rate);
    return null;
  },
  /** Wort oder Zeichen; Gerätestimme, wenn keine Aufnahme vorhanden ist */
  async word(hz, rate = 1) {
    const idx = await loadAudioIndex();
    if (hz in idx.w) return playFile(`${BASE}w/${fileOfWord(hz)}.mp3`, rate);
    stop(); Speaker.speak(hz);
    return null;
  },
  /** Satz: immer Gerätestimme */
  text(text) { stop(); Speaker.speak(text); },
  all(texts) { stop(); Speaker.speakAll(texts); },
  async hasWord(hz) { return hz in (await loadAudioIndex()).w; },
  async hasSyllable(key) { return key in (await loadAudioIndex()).s; },
  /** Tonhöhenverlauf (Halbtöne) einer Aufnahme oder null */
  async contour(key, isWord = false) {
    const idx = await loadAudioIndex();
    return (isWord ? idx.w[key] : idx.s[key]) || null;
  },
};
