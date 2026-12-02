// Gemeinsame Oberflächenbausteine.
import { h } from '../util.js';
import { ctx } from '../ctx.js';
import { store } from '../store.js';
import { Speaker } from '../tts.js';
import { Pinyin, meaning, pinyinOf, posText } from '../data.js';

export const icon = (name) => h('span', { class: 'ico', 'aria-hidden': 'true' }, { back: '←', close: '✕', gear: '⚙', info: 'ⓘ', sun: '☀', moon: '☾', sound: '🔊', mic: '🎤', play: '▶', check: '✓', refresh: '↻', eye: '👁', timer: '⏱', err: '⚠', forward: '→', heart: '♥', heartEmpty: '♡', school: '🎓' }[name] || name);

// ---------------------------------------------------------------- Pinyin
export function pinyinSyls(syls) {
  return h('span', { class: 'py' }, syls.map((s) => h('span', { class: 'tone' + Pinyin.toneOf(s) }, s)));
}
/** Pinyin aus Text ("hǎo / hào"): Silben nach Ton einfärben */
export function pinyinText(text) {
  if (!text) return h('span');
  const parts = text.split(/(\s+|\/)/);
  return h('span', { class: 'py' }, parts.map((p) => (/^(\s+|\/)$/.test(p) || !p) ? p : h('span', { class: 'tone' + Pinyin.toneOf(p) }, p)));
}
export const pinyinWord = (w) => (w.syl && w.syl.length ? pinyinSyls(w.syl) : pinyinText(w.py));

// ---------------------------------------------------------------- Knöpfe
export function speakBtn(text, big = false) {
  return h('button', { class: 'icon-btn' + (big ? ' big' : ''), 'aria-label': ctx.S.speak, onclick: (e) => { e.stopPropagation(); Speaker.speak(text); } }, '🔊');
}
export const bigPlay = (text) => speakBtn(text, true);

export function btn(label, onclick, opts = {}) {
  return h('button', { class: 'btn ' + (opts.kind || 'primary') + (opts.cls ? ' ' + opts.cls : ''), disabled: opts.disabled, onclick }, label);
}

export function progress(frac, cls = '') {
  return h('div', { class: 'bar ' + cls }, h('div', { class: 'bar-fill', style: { width: Math.max(0, Math.min(1, frac)) * 100 + '%' } }));
}

// ---------------------------------------------------------------- Dialoge
export function modal({ title, body, buttons }) {
  const close = () => back.remove();
  const back = h('div', { class: 'modal-back', onclick: (e) => { if (e.target === back) close(); } },
    h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' },
      title ? h('h2', null, title) : null,
      h('div', { class: 'modal-body' }, body),
      h('div', { class: 'modal-actions' }, (buttons || [{ label: ctx.S.ok }]).map((b) =>
        h('button', { class: 'btn ' + (b.kind || 'text'), onclick: () => { close(); b.onclick?.(); } }, b.label)))));
  document.body.appendChild(back);
  return { close };
}

export function confirmDialog(title, text, confirmLabel, onConfirm, cancelLabel) {
  modal({ title, body: h('p', { style: { whiteSpace: 'pre-line' } }, text),
    buttons: [{ label: cancelLabel || ctx.S.cancel }, { label: confirmLabel, kind: 'primary', onclick: onConfirm }] });
}
export const infoDialog = (title, text) => modal({ title, body: h('p', { style: { whiteSpace: 'pre-line' } }, text) });

// ---------------------------------------------------------------- Einstellungen
export function toggleHard() {
  const S = ctx.S;
  if (!ctx.hard && !store.settings.hardIntroShown) {
    modal({ title: S.darkIntroTitle, body: h('p', { style: { whiteSpace: 'pre-line' } }, S.darkIntro),
      buttons: [{ label: S.cancel }, { label: S.ok, kind: 'primary', onclick: () => { store.set('hardIntroShown', true); store.set('hard', true); } }] });
    return;
  }
  store.set('hard', !ctx.hard);
}

function switchRow(label, desc, checked, onchange) {
  return h('label', { class: 'switch-row' },
    h('span', { class: 'grow' }, h('span', { class: 'sw-title' }, label), desc ? h('span', { class: 'sw-desc' }, desc) : null),
    h('input', { type: 'checkbox', checked, onchange: (e) => onchange(e.target.checked), class: 'switch' }));
}

export function settingsDialog() {
  const S = ctx.S;
  const body = h('div', { class: 'settings' },
    h('div', { class: 'seg-row' }, h('span', { class: 'sw-title' }, S.language),
      h('div', { class: 'seg' }, ['de', 'en'].map((l) => h('button', { class: 'seg-btn' + (ctx.lang === l ? ' on' : ''), onclick: () => { store.set('lang', l); m.close(); settingsDialog(); } }, l === 'de' ? '🇩🇪 Deutsch' : '🇬🇧 English')))),
    switchRow(S.darkModeLabel, null, ctx.dark, (v) => store.set('dark', v)),
    switchRow(S.hardLabel, S.hardDesc, ctx.hard, () => { m.close(); toggleHard(); }),
    switchRow(S.showPinyin, S.showPinyinDesc, ctx.showPinyin, (v) => store.set('showPinyin', v)),
    switchRow(S.showTrad, S.showTradDesc, ctx.showTrad, (v) => store.set('showTrad', v)),
    Speaker.available() ? h('div', { class: 'seg-row' }, h('span', { class: 'sw-title' }, S.speed),
      h('input', { type: 'range', min: 0.5, max: 1.2, step: 0.05, value: Speaker.rate, oninput: (e) => { Speaker.rate = parseFloat(e.target.value); } })) : null,
    ctx.syncUi ? ctx.syncUi() : null,
    h('button', { class: 'btn text', onclick: () => infoDialog(S.about, S.aboutText) }, S.about));
  const m = modal({ title: S.settings, body, buttons: [{ label: S.ok, kind: 'primary' }] });
  return m;
}

// ---------------------------------------------------------------- Rahmen
/** Seitenrahmen mit Kopfzeile. opts: title, onBack, left, actions, bottom, hardChip, themeToggle */
export function scaffold(opts, ...content) {
  const S = ctx.S;
  const left = opts.left !== undefined ? opts.left
    : (opts.onBack || ctx.nav.canBack()) ? h('button', { class: 'icon-btn', 'aria-label': S.back, onclick: opts.onBack || (() => ctx.nav.back()) }, '←') : null;
  const head = h('header', { class: 'topbar' },
    left, h('h1', { class: 'title' }, opts.title || ''),
    h('div', { class: 'actions' },
      opts.actions,
      opts.hardChip === false ? null : h('button', { class: 'chip' + (ctx.hard ? ' on' : ''), onclick: toggleHard, title: S.hardDesc }, S.hardShort),
      opts.themeToggle === false ? null : h('button', { class: 'icon-btn', 'aria-label': S.darkModeLabel, onclick: () => store.set('dark', !ctx.dark) }, ctx.dark ? '☀' : '☾')));
  return h('div', { class: 'page' }, head,
    h('main', { class: 'content' + (opts.wide ? ' wide' : ''), id: 'content' }, ...content),
    opts.bottom ? h('div', { class: 'bottom' }, opts.bottom) : null);
}

// ---------------------------------------------------------------- Wort-/Zeichenzeile
export function itemRow(item) {
  const S = ctx.S, lang = ctx.lang, r = ctx.repo;
  const open = () => {
    if (item.kind === 'word') Speaker.speak(item.hz);
    else if (item.kind === 'char') ctx.nav.push({ id: 'chardetail', charId: item.id });
    else { const c = r.charByC.get(item.r); if (c) ctx.nav.push({ id: 'chardetail', charId: c.id }); }
  };
  let info;
  if (item.kind === 'word') {
    info = h('div', { class: 'grow' },
      h('div', null, pinyinWord(item), item.pos ? h('span', { class: 'muted small', style: { marginLeft: '8px' } }, posText(item, lang)) : null),
      h('div', null, meaning(item, lang)),
      ctx.showTrad && item.tr ? h('div', { class: 'muted small' }, `${S.traditional}: ${item.tr}`) : null);
  } else if (item.kind === 'char') {
    info = h('div', { class: 'grow' }, h('div', null, pinyinText(pinyinOf(item))), h('div', null, meaning(item, lang)), h('div', { class: 'muted small' }, S.strokesN(item.n)));
  } else {
    const ex = (item.chars || []).slice(0, 8).map((id) => r.charById.get(id)?.c).filter(Boolean).join(' ');
    info = h('div', { class: 'grow' }, h('div', { class: 'medium' }, meaning(item, lang)), item.name ? h('div', { class: 'muted small' }, item.name) : null, h('div', { class: 'primary-text big-ex' }, ex));
  }
  return h('div', { class: 'row-item', onclick: open },
    h('div', { class: 'hz-cell' + ([...item.hz].length > 3 ? ' small' : '') }, item.hz), info, item.kind === 'word' ? speakBtn(item.hz) : null);
}

/** Satz als Wortblöcke (Pinyin über den Zeichen), Wörter anklickbar. */
export function sentenceView(sentence, o = {}) {
  const showPy = o.showPinyin ?? ctx.showPinyin;
  const size = o.size || 24;
  return h('div', { class: 'sentence', style: { fontSize: size + 'px' } },
    sentence.toks.map((t, i) => {
      const isBlank = i === o.blank;
      const word = !t.punct ? ctx.repo.wordByHz.get(t.hz) : null;
      const click = word && !isBlank ? () => wordInfo(word) : null;
      return h('span', { class: 'tok' + (click ? ' tap' : ''), onclick: click },
        showPy ? h('span', { class: 'tok-py', style: { fontSize: size * 0.5 + 'px' } }, t.punct ? ' ' : (isBlank && o.blankText == null ? ' ' : t.py)) : null,
        isBlank
          ? h('span', { class: 'blank ' + (o.blankClass || '') }, o.blankText ?? '＿＿')
          : h('span', { class: 'tok-hz' + (i === o.highlight ? ' hl' : '') }, t.hz));
    }));
}

export function wordInfo(w) {
  const S = ctx.S;
  modal({ title: w.hz, body: h('div', null, h('div', { class: 'big-py' }, pinyinWord(w)), h('div', { class: 'big-meaning' }, meaning(w, ctx.lang)),
    w.pos ? h('div', { class: 'muted small' }, `${posText(w, ctx.lang)} · HSK ${w.hsk}`) : null,
    h('div', { style: { marginTop: '8px' } }, speakBtn(w.hz))) });
}
