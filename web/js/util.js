// Kleine Hilfsfunktionen: Zufall, DOM-Bau, Zeit.

export const rnd = {
  int: (n) => Math.floor(Math.random() * n),
  bool: () => Math.random() < 0.5,
  pick: (a) => a[Math.floor(Math.random() * a.length)],
};

export function shuffle(a) {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

export const take = (a, n) => a.slice(0, n);
export const uniq = (a) => [...new Set(a)];
export const sum = (a, f = (x) => x) => a.reduce((s, x) => s + f(x), 0);

/** Tage seit 1970 (für die Wiederholungsplanung, wie LocalDate.toEpochDay). */
export function epochDay(d = new Date()) {
  return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
}

/** Hyperscript: h('div', {class:'x', onclick:fn}, 'Text', child, [children]) */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'html') el.innerHTML = v;
      else if (k in el && k !== 'list') { try { el[k] = v; } catch { el.setAttribute(k, v); } }
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  appendAll(el, children);
  return el;
}

function appendAll(el, children) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) appendAll(el, c);
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
}

// replaceChildren soll wie h() null/false ignorieren und Listen auflösen (sonst erscheint „null“ im Text)
const nativeReplace = Element.prototype.replaceChildren;
function flatKids(list, out = []) {
  for (const c of list) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) flatKids(c, out); else out.push(c);
  }
  return out;
}
Element.prototype.replaceChildren = function (...kids) { nativeReplace.apply(this, flatKids(kids)); };

export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
