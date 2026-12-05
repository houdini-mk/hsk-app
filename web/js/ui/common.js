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

const LICENCES = 'Aufnahmen: audio-cmn (hugolpz), Silben gesprochen von Chen Wang, Wörter von Yue Tan, CC BY-SA.\n\nSchriftzeichen, Zerlegung, Strichfolge: Make Me a Hanzi (LGPL) und hanzi-writer-data (Arphic Public License).\n\nWiederholungsplan: FSRS-6 (open-spaced-repetition, MIT).\n\nWortschatz und Kapitel: HSK-Prüfungslehrplan 11/2025 (Rechte bei CLEC/CTI); englische Bedeutungen CC-CEDICT über bezlant/hsk-3-vocabulary (CC BY-SA 4.0).\n\nBeispielsätze, Dialoge, Erklärungen und deutsche Übersetzungen: für diese App von einer KI geschrieben und automatisch sowie durch eine zweite KI geprüft – nicht von Muttersprachlern. Fehler sind möglich.';

/** Auswahlleiste: Werte mit Beschriftung */
function segment(label, options, value, onPick, desc) {
  return h('div', { class: 'seg-row' }, h('span', { class: 'sw-title' }, label), desc ? h('span', { class: 'sw-desc' }, desc) : null,
    h('div', { class: 'seg' }, options.map(([v, text]) => h('button', { class: 'seg-btn' + (value === v ? ' on' : ''), onclick: () => onPick(v) }, text))));
}

export function settingsDialog() {
  const S = ctx.S;
  const reopen = () => { m.close(); settingsDialog(); };
  const set = (k, v) => { store.set(k, v); reopen(); };
  const st = store.settings;
  const body = h('div', { class: 'settings' },
    segment('Tagesziel (Minuten)', [5, 10, 15, 20, 30, 45].map((v) => [v, String(v)]), st.minutes, (v) => set('minutes', v), 'Danach richten sich neue Wörter und Wiederholungen.'),
    segment('Pinyin über den Zeichen', [['all', 'immer'], ['new', 'nur Neues'], ['off', 'aus']], st.pinyinMode, (v) => set('pinyinMode', v)),
    switchRow('Mikrofon benutzen', 'Zum Nachsprechen und für die Tonkurve. Aufnahmen bleiben auf dem Gerät.', st.mic, (v) => store.set('mic', v)),
    switchRow('Auch alle Prüfungszeichen schreiben', 'Sonst nur Grundzeichen und Bausteine.', st.writeAll, (v) => store.set('writeAll', v)),
    ctx.reminderUi ? ctx.reminderUi(reopen) : calendarReminder(),
    switchRow(S.darkModeLabel, null, ctx.dark, (v) => store.set('dark', v)),
    switchRow(S.showTrad, S.showTradDesc, ctx.showTrad, (v) => store.set('showTrad', v)),
    Speaker.available() ? h('div', { class: 'seg-row' }, h('span', { class: 'sw-title' }, S.speed),
      h('input', { type: 'range', min: 0.5, max: 1.2, step: 0.05, value: Speaker.rate, oninput: (e) => { Speaker.rate = parseFloat(e.target.value); } })) : null,
    ctx.syncUi ? ctx.syncUi() : null,
    h('div', { class: 'sheet-label' }, 'Freie Trainer'),
    switchRow(S.hardLabel, S.hardDesc, ctx.hard, () => { m.close(); toggleHard(); }),
    segment(S.language + ' (Freie Trainer, Bedeutungen)', [['de', '🇩🇪 Deutsch'], ['en', '🇬🇧 English']], ctx.lang, (v) => set('lang', v)),
    h('button', { class: 'btn text', onclick: () => infoDialog('Quellen und Lizenzen', LICENCES) }, 'Quellen und Lizenzen'));
  const m = modal({ title: S.settings, body, buttons: [{ label: S.ok, kind: 'primary' }] });
  return m;
}

/** Web: kein zuverlässiges Erinnern möglich – Kalendereintrag zum Herunterladen */
function calendarReminder() {
  const time = h('input', { type: 'time', class: 'select', value: store.settings.reminderTime, onchange: (e) => store.set('reminderTime', e.target.value) });
  return h('div', { class: 'seg-row' }, h('span', { class: 'sw-title' }, 'Erinnerung'), h('span', { class: 'sw-desc' }, 'Die Android-App kann dich selbst erinnern. Am Computer: täglichen Kalendereintrag speichern.'),
    h('div', { class: 'row-gap' }, time, h('button', { class: 'btn outline', onclick: () => downloadIcs(time.value || '19:00') }, 'Kalendereintrag')));
}

function downloadIcs(hhmm) {
  const [h2, min] = hhmm.split(':');
  const d = new Date();
  const day = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HSK Mandarin//DE', 'BEGIN:VEVENT', 'UID:hsk-mandarin-daily@local',
    `DTSTART:${day}T${h2}${min}00`, 'DURATION:PT15M', 'RRULE:FREQ=DAILY', 'SUMMARY:Chinesisch lernen', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Chinesisch lernen', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = h('a', { href: URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })), download: 'chinesisch-lernen.ics' });
  document.body.appendChild(a); a.click(); a.remove();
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
