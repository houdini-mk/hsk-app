// Abgleich über Firebase (Google-Anmeldung + Firestore).
// 'progress'            = bisheriger Fortschritt (users/{uid}/data/progress), Format unverändert
// 'meta', 'cards0…7'    = neuer Lernweg (users/{uid}/v2/…); ältere App-Versionen fassen diese nicht an
// Im Browser spricht dieses Modul direkt mit Firebase, in der Android-App über die Brücke.
import { store } from './store.js';
import { ctx } from './ctx.js';
import { h } from './util.js';
import { toRemote, fromRemote, mergeDocs, emptyDoc } from './merge.js';
import { pathStore, toDocs, fromDoc, mergeStates, SHARDS } from './core/state.js';
import { ask, bridge, isApp, onAppEvent } from './platform.js';

const V = '10.12.2';
const CDN = `https://www.gstatic.com/firebasejs/${V}/`;
const V2 = ['meta', ...Array.from({ length: SHARDS }, (_, i) => 'cards' + i)];

export const sync = { status: 'nocfg', user: null, error: '', signIn: null, signOut: null };
let backend = null, rerender = () => {};
const timers = new Map();
let pending = 0;
/** Dokumente, deren Hochladen gescheitert ist (z. B. ohne Netz) */
const failed = new Set();
const RETRY_MS = 30000;

const setStatus = (s, err = '') => { sync.status = s; sync.error = err; window.dispatchEvent(new Event('hsk-sync')); };

/** Reihenfolge-unabhängiger Vergleich */
const canonical = (x) => JSON.stringify(x, (_, v) => (v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));

/** Entferntes Dokument einmischen; lädt hoch, wenn lokal mehr oder Neueres vorliegt */
function receive(name, data) {
  if (name === 'progress') {
    if (store.applyRemote(fromRemote(data))) schedule(name, 300);
    return;
  }
  const before = canonical(toDocs(pathStore.state)[name]);
  pathStore.merge(fromDoc(name, data));
  const local = toDocs(pathStore.state)[name];
  const hasContent = name === 'meta' ? Object.keys(local.lessons).length || Object.keys(local.days).length || Object.keys(local.tones).length : Object.keys(local.c).length;
  if (data ? canonical(local) !== canonical(data) : hasContent) schedule(name, 600);
  if (before !== canonical(local)) rerender();
}

function schedule(name, ms) {
  if (!sync.user) return;
  clearTimeout(timers.get(name));
  setStatus('busy');
  timers.set(name, setTimeout(async () => {
    timers.delete(name);
    pending++;
    try { await backend.write(name); failed.delete(name); pending--; settle(); }
    catch (e) { failed.add(name); pending--; setStatus('error', e.code || String(e.message || e)); }
  }, ms));
}

/** „Abgeglichen“ erst melden, wenn nichts mehr läuft oder aussteht */
function settle() { if (!pending && !timers.size && !failed.size) setStatus('idle'); }

function retryFailed() {
  if (!sync.user || document.hidden) return;
  for (const name of failed) if (!timers.has(name)) schedule(name, 500);
}

function onUser(user) {
  sync.user = user;
  failed.clear(); // nach der Anmeldung wird ohnehin alles verglichen
  setStatus(user ? 'busy' : 'off');
}

/** Lokale Änderungen kurz sammeln und hochladen */
function watchLocal() {
  store.onData(() => schedule('progress', 2500));
  pathStore.onChange(() => {
    for (const name of pathStore.dirty) schedule(name, 4000);
    pathStore.dirty.clear();
  });
  window.addEventListener('online', retryFailed);
  document.addEventListener('visibilitychange', retryFailed);
  setInterval(retryFailed, RETRY_MS);
}

// ---------------------------------------------------------------- Browser
async function webBackend(cfg) {
  const [app, auth, fs] = await Promise.all([import(CDN + 'firebase-app.js'), import(CDN + 'firebase-auth.js'), import(CDN + 'firebase-firestore.js')]);
  const a = app.initializeApp(cfg);
  const au = auth.getAuth(a), db = fs.getFirestore(a);
  let uid = null, stops = [];
  const ref = (name) => (name === 'progress' ? fs.doc(db, 'users', uid, 'data', 'progress') : fs.doc(db, 'users', uid, 'v2', name));

  auth.onAuthStateChanged(au, (user) => {
    stops.forEach((s) => s()); stops = [];
    uid = user?.uid || null;
    onUser(user ? { name: user.displayName || user.email || '' } : null);
    if (!user) return;
    const fail = (e) => setStatus('error', e.code || String(e));
    stops.push(fs.onSnapshot(ref('progress'), (snap) => {
      if (snap.metadata.hasPendingWrites) return;
      receive('progress', snap.exists() ? snap.data() : null);
      settle();
    }, fail));
    let first = true;
    stops.push(fs.onSnapshot(fs.collection(db, 'users', user.uid, 'v2'), (snap) => {
      if (snap.metadata.hasPendingWrites) return;
      if (first) {
        first = false;
        const remote = new Map(snap.docs.map((d) => [d.id, d.data()]));
        V2.forEach((name) => receive(name, remote.get(name) || null));
      } else snap.docChanges().forEach((c) => { if (V2.includes(c.doc.id) && c.type !== 'removed') receive(c.doc.id, c.doc.data()); });
      settle();
    }, fail));
  });

  sync.signIn = async () => {
    try { await auth.signInWithPopup(au, new auth.GoogleAuthProvider()); }
    catch (e) { if (e.code !== 'auth/popup-closed-by-user') setStatus('error', e.code || String(e)); }
  };
  sync.signOut = () => auth.signOut(au);

  return {
    async write(name) {
      if (!uid) return;
      await fs.runTransaction(db, async (tx) => {
        const snap = await tx.get(ref(name));
        const remote = snap.exists() ? snap.data() : null;
        if (name === 'progress') tx.set(ref(name), toRemote(remote ? mergeDocs(store.doc, fromRemote(remote)) : store.doc));
        else tx.set(ref(name), toDocs(mergeStates(pathStore.state, fromDoc(name, remote)))[name]);
      });
    },
  };
}

// ---------------------------------------------------------------- Android-App
function appBackend() {
  onAppEvent('auth', (payload) => {
    const o = JSON.parse(payload);
    if (o.error) return setStatus('error', o.error);
    onUser(o.name ? { name: o.name } : null);
  });
  onAppEvent('doc', (payload) => {
    const o = JSON.parse(payload);
    receive(o.name, o.data);
    settle();
  });
  onAppEvent('syncError', (message) => setStatus('error', message));
  sync.signIn = () => bridge.signIn();
  sync.signOut = () => bridge.signOut();
  return {
    // Die App hat zuvor den entfernten Stand geliefert (receive hat gemischt), daher genügt Schreiben
    async write(name) {
      const data = name === 'progress' ? toRemote(store.doc ?? emptyDoc()) : toDocs(pathStore.state)[name];
      await ask('writeDoc', name, JSON.stringify(data));
    },
  };
}

export async function initSync(onRemoteChange = () => {}) {
  rerender = onRemoteChange;
  ctx.syncUi = syncUi;
  if (isApp) {
    // Fortschritt der früheren App-Versionen (liegt auf dem Gerät) einmalig übernehmen
    try { const legacy = bridge.legacyProgress?.(); if (legacy) store.applyRemote(fromRemote(JSON.parse(legacy))); } catch { /* nichts zu übernehmen */ }
    if (!bridge.syncAvailable?.()) return setStatus('nocfg');
    setStatus('off');
    backend = appBackend();
    watchLocal();
    bridge.syncStart();
    return;
  }
  let cfg = null;
  try { cfg = (await import('../firebase-config.js')).firebaseConfig; } catch { /* keine Konfiguration */ }
  if (!cfg) return setStatus('nocfg');
  setStatus('off');
  try { backend = await webBackend(cfg); watchLocal(); } catch (e) { setStatus('error', String(e.message || e)); }
}

// ---------------------------------------------------------------- Oberfläche (Einstellungen)
function syncUi() {
  const S = ctx.S;
  const box = h('div', { class: 'sync-box' });
  const draw = () => {
    const st = sync.status;
    const label = S.syncState[st] || '';
    box.replaceChildren(
      h('div', { class: 'sw-title' }, S.account),
      st === 'nocfg' ? h('div', { class: 'muted small' }, S.syncState.nocfg)
        : sync.user ? h('div', { class: 'col' },
          h('div', { class: 'small' }, S.syncOn(sync.user.name)),
          h('div', { class: 'small ' + (st === 'error' ? 'bad-text' : 'muted') }, label + (sync.error ? ` (${sync.error})` : '')),
          h('button', { class: 'btn outline', onclick: () => sync.signOut() }, S.signOut))
          : h('div', { class: 'col' }, h('div', { class: 'muted small' }, S.syncDesc),
            h('button', { class: 'btn primary', onclick: () => sync.signIn() }, S.signIn),
            st === 'error' ? h('div', { class: 'small bad-text' }, sync.error) : null));
  };
  draw();
  const on = () => { if (box.isConnected) draw(); else window.removeEventListener('hsk-sync', on); };
  window.addEventListener('hsk-sync', on);
  return box;
}
