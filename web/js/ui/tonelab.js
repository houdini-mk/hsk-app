// Töne & Aussprache: Einstufung, Hörtraining je Kontrast, Tonpaare, Sprechen mit Tonkurve.
import { h, rnd, shuffle, take } from '../util.js';
import { ctx } from '../ctx.js';
import { store } from '../store.js';
import { pathStore } from '../core/state.js';
import { CONTRASTS, keyOf, mastered, allMastered, markKey } from '../core/tones.js';
import { Sound } from '../core/audio.js';
import { sylKey, spokenTones } from '../core/syllable.js';
import { record, contour, compare, micAvailable } from '../core/pitch.js';
import { meaning } from '../data.js';
import { scaffold, btn, progress } from './common.js';
import { toneShape } from './tap.js';
import { topicRows, SOUND_TOPICS } from './reference.js';

const pct = (v) => (v === null ? '–' : Math.round(v * 100) + ' %');

export function tonelab() {
  const st = pathStore.state;
  const last = st.baseline[st.baseline.length - 1];
  const first = st.baseline[0];
  const weeksSince = last ? (Date.now() - last.t) / (7 * 86400000) : 99;
  const start = (title, steps) => ctx.nav.push({ id: 'runner', title, kind: 'tones', steps: [...steps, { t: 'lessonEnd', lesson: { type: 'tones' } }] });
  return scaffold({ title: 'Töne & Aussprache', hardChip: false },
    h('div', { class: 'stack' },
      h('div', { class: 'sheet-label' }, 'Nachlesen und anhören'),
      topicRows(SOUND_TOPICS),
      h('div', { class: 'card col' },
        h('b', { class: 'card-title' }, 'Wie gut hörst du die Töne?'),
        last ? h('div', null, `Zuletzt ${last.ok} von ${last.n} richtig`, first !== last ? ` (am Anfang ${first.ok} von ${first.n})` : '') : h('div', { class: 'muted' }, 'Noch nicht gemessen. 32 kurze Fragen, etwa 3 Minuten.'),
        st.baseline.length > 1 ? h('div', { class: 'spark' }, st.baseline.slice(-12).map((b) => h('span', { class: 'spark-bar', style: { height: Math.max(6, (b.ok / b.n) * 40) + 'px' }, title: `${b.ok}/${b.n}` }))) : null,
        btn(last ? (weeksSince >= 4 ? 'Wieder messen (ein Monat ist um)' : 'Erneut messen') : 'Einstufung starten', () => start('Ton-Einstufung', ctx.tones.baseline()), { kind: last && weeksSince < 4 ? 'outline' : 'primary' })),
      h('div', { class: 'sheet-label' }, 'Hörtraining – leichteste Paare zuerst'),
      h('div', { class: 'list' }, CONTRASTS.map((c) => h('button', { class: 'row-item', onclick: () => start(`${c[0]}. und ${c[1]}. Ton`, take(Array.from({ length: 12 }, (_, i) => ctx.tones.syllableItem(c, null, mastered(st, c) && i >= 6)), 12)) },
        h('span', { class: 'tone-pair' }, toneShape(c[0]), toneShape(c[1])),
        h('span', { class: 'grow left' }, `${c[0]}. gegen ${c[1]}. Ton`, h('div', { class: 'small muted' }, `Trefferquote zuletzt: ${pct(pathStore.toneAccuracy(keyOf(c)))}`)),
        h('span', { class: 'stage-badge ' + (mastered(st, c) ? 'secure' : '') }, mastered(st, c) ? 'sitzt' : 'üben')))),
      btn('Alle vier Töne gemischt', () => start('Alle vier Töne', Array.from({ length: 16 }, () => ctx.tones.syllableItem([1, 2, 3, 4]))), { kind: 'outline' }),
      btn(allMastered(st) ? 'Tonpaare mit echten Wörtern' : 'Tonpaare (empfohlen, wenn alle sechs sitzen)', () => start('Tonpaare', Array.from({ length: 12 }, () => ctx.tones.pairItem(st)).filter(Boolean)), { kind: allMastered(st) ? 'primary' : 'outline' }),
      h('div', { class: 'sheet-label' }, 'Selbst sprechen'),
      h('p', { class: 'muted small' }, 'Sprich nach und vergleiche deine Tonkurve mit der Aufnahme. Das ist nur eine Hilfe, keine Prüfung. Deine Aufnahme bleibt auf diesem Gerät.'),
      btn('🎤 Aussprache üben', () => ctx.nav.push({ id: 'speaklab' }), { disabled: !store.settings.mic }),
      !store.settings.mic ? h('p', { class: 'muted small' }, 'Das Mikrofon ist in den Einstellungen ausgeschaltet.') : null));
}

/** Auswahl der Sprechbeispiele: erst Einzelsilben aller Töne, dann gelernte Wörter */
function speakItems() {
  const L = ctx.path.learned(pathStore.state);
  const basics = ['tang', 'shi', 'bao', 'yi', 'wu', 'da', 'ma'].filter((b) => ctx.tones.usable(b, [1, 2, 3, 4]));
  const base = rnd.pick(basics);
  const singles = [1, 2, 3, 4].map((t) => ({ key: base + t, tones: [t], label: markKey(base + t) }));
  const words = [...L.words].map((id) => ctx.repo.wordById.get(id)).filter((w) => w && [...w.hz].length <= 2);
  const own = take(shuffle(words), 6).map((w) => ({ word: w, tones: spokenTones(w.syl?.length ? w.syl : [w.py], [...w.hz]).map((x) => x.spoken), label: w.py }));
  return [...singles, ...own];
}

export function speakLab(screen) {
  screen.items ??= speakItems();
  screen.i ??= 0;
  const body = h('div', { class: 'stack' }), bottom = h('div');
  let recorder = null;
  screen.dispose = () => recorder?.stop();

  const draw = async () => {
    const item = screen.items[screen.i];
    if (!item) { screen.items = speakItems(); screen.i = 0; return draw(); }
    const isWord = !!item.word;
    const refKey = isWord ? item.word.hz : item.key;
    const reference = await Sound.contour(refKey, isWord);
    const play = (rate = 1) => (isWord ? Sound.word(item.word.hz, rate) : Sound.syllable(item.key, rate));
    const canvas = h('canvas', { class: 'pitch-canvas', width: 640, height: 260, 'aria-label': 'Tonkurve' });
    const result = h('div', { class: 'center-text' });
    drawCurves(canvas, reference, null);
    const micBtn = h('button', { class: 'icon-btn huge', 'aria-label': 'Aufnehmen' }, '🎤');
    const micLabel = h('div', { class: 'small' }, 'Tippen, sprechen, nochmal tippen');
    micBtn.onclick = async () => {
      if (recorder) { recorder.stop(); return; }
      if (!micAvailable()) { result.textContent = 'Hier ist kein Mikrofon verfügbar.'; return; }
      Sound.text('');
      try { recorder = await record(isWord ? 4000 : 2500); } catch { result.textContent = 'Bitte erlaube den Zugriff auf das Mikrofon.'; return; }
      micBtn.classList.add('rec');
      micLabel.textContent = 'Ich höre …';
      const samples = await recorder.result;
      recorder = null;
      micBtn.classList.remove('rec');
      micLabel.textContent = 'Nochmal aufnehmen';
      const own = contour(samples, reference ? reference.length : 20);
      if (!own) { result.replaceChildren(h('div', { class: 'feedback neutral' }, 'Ich habe zu wenig gehört – sprich etwas lauter und länger.')); return; }
      drawCurves(canvas, reference, own.points);
      if (!reference) return;
      const c = compare(reference, own.points, item.tones.length === 1 ? item.tones[0] : null);
      result.replaceChildren(h('div', { class: 'feedback ' + (c.score >= 0.7 ? 'good' : 'neutral') },
        h('b', null, c.score >= 0.85 ? 'Sehr nah an der Vorlage!' : c.score >= 0.7 ? 'Gut erkennbar' : 'Noch etwas anders'),
        c.hint ? h('div', null, c.hint) : null));
    };
    body.replaceChildren(
      h('div', { class: 'muted' }, `${screen.i + 1} von ${screen.items.length}`), progress(screen.i / screen.items.length),
      h('div', { class: 'prompt-card' }, isWord ? h('div', { class: 'prompt-hz' }, item.word.hz) : null, h('div', { class: 'prompt-py big' }, item.label),
        isWord ? h('div', { class: 'small dim' }, meaning(item.word, ctx.lang)) : h('div', { class: 'tone-big' }, toneShape(item.tones[0]), h('span', null, `${item.tones[0]}. Ton`)),
        h('div', { class: 'row-gap center' }, h('button', { class: 'icon-btn big', onclick: () => play() }, '🔊'), h('button', { class: 'chip', onclick: () => play(0.65) }, 'langsam'))),
      canvas, h('div', { class: 'legend small' }, h('span', { class: 'legend-ref' }, '— Vorlage'), h('span', { class: 'legend-own' }, '— du')),
      h('div', { class: 'col center' }, micBtn, micLabel), result);
    bottom.replaceChildren(btn('Weiter', () => { screen.i++; draw(); }, { cls: 'wide' }));
    setTimeout(() => play(), 200);
  };
  draw();
  return scaffold({ title: 'Aussprache', hardChip: false, bottom }, body);
}

/** Zwei Verläufe (Halbtöne) übereinander zeichnen; y: ±10 Halbtöne */
export function drawCurves(canvas, reference, own) {
  const c = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  c.clearRect(0, 0, W, H);
  c.strokeStyle = css('--outline-v'); c.lineWidth = 1;
  for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(0, (H * i) / 5); c.lineTo(W, (H * i) / 5); c.stroke(); }
  const line = (values, color, width) => {
    if (!values?.length) return;
    c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath();
    values.forEach((v, i) => {
      const x = 20 + ((W - 40) * i) / (values.length - 1);
      const y = H / 2 - (Math.max(-10, Math.min(10, v)) / 10) * (H / 2 - 16);
      if (i) c.lineTo(x, y); else c.moveTo(x, y);
    });
    c.stroke();
  };
  line(reference, css('--ink-dim'), 12);
  line(own, css('--primary'), 6);
}
