// Sprachausgabe und Spracherkennung über die Web-Speech-API.
let voice = null;
let rate = parseFloat(localStorage.getItem('hsk.rate') || '0.85');

function pickVoice() {
  const vs = speechSynthesis.getVoices();
  const zh = vs.filter((v) => /^zh/i.test(v.lang));
  voice = zh.find((v) => /zh[-_]CN/i.test(v.lang) && /Natural|Online|Google/i.test(v.name))
    || zh.find((v) => /zh[-_]CN/i.test(v.lang)) || zh[0] || null;
  return voice;
}

export const Speaker = {
  available() { return 'speechSynthesis' in window; },
  hasVoice() { return !!(voice || pickVoice()); },
  get rate() { return rate; },
  set rate(v) { rate = v; try { localStorage.setItem('hsk.rate', String(v)); } catch {} },
  init() {
    if (!this.available()) return;
    pickVoice();
    speechSynthesis.addEventListener('voiceschanged', pickVoice);
  },
  speak(text) {
    if (!this.available() || !text) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN';
    if (voice || pickVoice()) u.voice = voice;
    u.rate = rate;
    speechSynthesis.speak(u);
  },
  /** Mehrere Sätze nacheinander */
  speakAll(texts) {
    if (!this.available()) return;
    speechSynthesis.cancel();
    texts.forEach((t) => {
      const u = new SpeechSynthesisUtterance(t);
      u.lang = 'zh-CN'; if (voice || pickVoice()) u.voice = voice; u.rate = rate;
      speechSynthesis.speak(u);
    });
  },
  stop() { if (this.available()) speechSynthesis.cancel(); },
};

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const Recognizer = {
  available: () => !!SR,
  /** Liefert die erkannte Zeichenkette oder wirft einen Fehler (z. B. 'not-allowed', 'no-speech'). */
  listen() {
    return new Promise((resolve, reject) => {
      if (!SR) return reject(new Error('unsupported'));
      const r = new SR();
      r.lang = 'zh-CN'; r.interimResults = false; r.maxAlternatives = 3;
      let done = false;
      r.onresult = (e) => {
        done = true;
        const alts = [...e.results[0]].map((a) => a.transcript);
        resolve(alts);
      };
      r.onerror = (e) => { if (!done) { done = true; reject(new Error(e.error || 'error')); } };
      r.onend = () => { if (!done) { done = true; reject(new Error('no-speech')); } };
      try { r.start(); } catch (e) { reject(e); }
    });
  },
};
