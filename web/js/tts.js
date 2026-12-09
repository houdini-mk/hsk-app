// Sprachausgabe und Spracherkennung: im Browser über die Web-Speech-API, in der Android-App über die Brücke.
import { bridge, isApp, ask } from './platform.js';

let voice = null;
let rate = parseFloat(localStorage.getItem('hsk.rate') || '0.85');
/** App: geschätztes Ende der Ansage (die Gerätestimme meldet es nicht) */
let speakUntil = 0;
const synth = () => 'speechSynthesis' in window;

function pickVoice() {
  if (!synth()) return null;
  const vs = speechSynthesis.getVoices();
  const zh = vs.filter((v) => /^zh/i.test(v.lang));
  voice = zh.find((v) => /zh[-_]CN/i.test(v.lang) && /Natural|Online|Google/i.test(v.name))
    || zh.find((v) => /zh[-_]CN/i.test(v.lang)) || zh[0] || null;
  return voice;
}

function utterance(text) {
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'zh-CN';
  if (voice || pickVoice()) u.voice = voice;
  u.rate = rate;
  return u;
}

export const Speaker = {
  available() { return isApp || synth(); },
  hasVoice() { return isApp ? !!bridge.hasVoice?.() : !!(voice || pickVoice()); },
  get rate() { return rate; },
  set rate(v) { rate = v; try { localStorage.setItem('hsk.rate', String(v)); } catch {} },
  init() {
    if (isApp || !synth()) return;
    pickVoice();
    speechSynthesis.addEventListener('voiceschanged', pickVoice);
  },
  speak(text) { if (text) this.speakAll([text]); },
  /** Mehrere Sätze nacheinander; bricht Laufendes ab */
  speakAll(texts) {
    if (isApp) {
      speakUntil = this.hasVoice() ? Date.now() + texts.reduce((ms, t) => ms + 450 + ([...t].length * 230) / rate, 0) : 0;
      return bridge.speak?.(JSON.stringify(texts), rate);
    }
    if (!synth()) return;
    speechSynthesis.cancel();
    texts.forEach((t) => speechSynthesis.speak(utterance(t)));
  },
  busy() { return isApp ? Date.now() < speakUntil : synth() && (speechSynthesis.speaking || speechSynthesis.pending); },
  stop() {
    speakUntil = 0;
    if (isApp) return bridge.stopSpeaking?.();
    if (synth()) speechSynthesis.cancel();
  },
};

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const Recognizer = {
  available: () => (isApp ? !!bridge.canRecognize?.() : !!SR),
  /** Liefert mögliche Erkennungen oder wirft einen Fehler (z. B. 'not-allowed', 'no-speech'). */
  listen() {
    if (isApp) return ask('recognize').then((payload) => JSON.parse(payload));
    return new Promise((resolve, reject) => {
      if (!SR) return reject(new Error('unsupported'));
      const r = new SR();
      r.lang = 'zh-CN'; r.interimResults = false; r.maxAlternatives = 3;
      let done = false;
      r.onresult = (e) => { done = true; resolve([...e.results[0]].map((a) => a.transcript)); };
      r.onerror = (e) => { if (!done) { done = true; reject(new Error(e.error || 'error')); } };
      r.onend = () => { if (!done) { done = true; reject(new Error('no-speech')); } };
      try { r.start(); } catch (e) { reject(e); }
    });
  },
};
