// Erinnerungen der Android-App. Die App plant die Meldung selbst; hier nur Einstellung und Stand.
import { h } from './util.js';
import { ctx } from './ctx.js';
import { store } from './store.js';
import { pathStore, dayKey } from './core/state.js';
import { bridge, isApp, ask } from './platform.js';

function push() {
  if (!bridge?.setReminder) return;
  const days = Object.keys(pathStore.state.days).sort();
  const today = pathStore.today();
  const next = ctx.path?.nextLesson(pathStore.state, store.settings.stage0Skipped);
  bridge.setReminder(JSON.stringify({
    enabled: !!store.settings.reminder,
    time: store.settings.reminderTime,
    learnedToday: today.seconds >= 240 ? dayKey() : '',
    lastLearned: days[days.length - 1] || '',
    due: pathStore.due().length,
    topic: next?.chapter?.title || 'Grundlagen',
    minutes: store.settings.minutes,
  }));
}

let timer = null;
const later = () => { clearTimeout(timer); timer = setTimeout(push, 1500); };

export function initReminders() {
  if (!isApp) return;
  ctx.reminderUi = (reopen) => {
    const on = h('input', { type: 'checkbox', class: 'switch', checked: !!store.settings.reminder, onchange: async (e) => {
      if (e.target.checked) {
        const granted = await ask('requestNotifications').catch(() => false);
        if (!granted || granted === 'false') { e.target.checked = false; return; }
      }
      store.set('reminder', e.target.checked);
      push();
      reopen();
    } });
    return h('div', { class: 'seg-row' },
      h('label', { class: 'switch-row' }, h('span', { class: 'grow' }, h('span', { class: 'sw-title' }, 'Tägliche Erinnerung'),
        h('span', { class: 'sw-desc' }, 'Höchstens eine am Tag, nicht wenn du schon gelernt hast. Nach 7 Tagen Pause ist Ruhe.')), on),
      store.settings.reminder ? h('input', { type: 'time', class: 'select', value: store.settings.reminderTime, onchange: (e) => { store.set('reminderTime', e.target.value); push(); } }) : null);
  };
  pathStore.onChange(later);
  store.on(later); // z. B. geändertes Tagesziel
  push();
}
