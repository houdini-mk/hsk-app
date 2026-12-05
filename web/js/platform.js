// Brücke zur Android-App (window.AndroidBridge). Im normalen Browser ist bridge = null.
export const bridge = window.AndroidBridge || null;
export const isApp = !!bridge;

const waiting = new Map();
let counter = 0;

/** Aufruf mit Antwort: die App ruft window.hskCallback(id, json) auf */
export function ask(method, ...args) {
  return new Promise((resolve, reject) => {
    if (!bridge || !bridge[method]) return reject(new Error('unsupported'));
    const id = 'cb' + (++counter);
    waiting.set(id, { resolve, reject });
    bridge[method](id, ...args);
  });
}

window.hskCallback = (id, ok, payload) => {
  const w = waiting.get(id);
  if (!w) return;
  waiting.delete(id);
  if (ok) w.resolve(payload); else w.reject(new Error(payload || 'error'));
};

/** Ereignisse der App (z. B. Anmeldestatus, entfernte Daten) */
const listeners = new Map();
export function onAppEvent(name, fn) { listeners.set(name, fn); }
window.hskEvent = (name, payload) => listeners.get(name)?.(payload);
