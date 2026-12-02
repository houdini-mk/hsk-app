// Synchronisation über Firebase (Google-Anmeldung + Firestore).
// Ohne Konfiguration (firebase-config.js) bleibt die App rein lokal.
import { store } from './store.js';
import { ctx } from './ctx.js';
import { h } from './util.js';
import { toRemote, fromRemote, mergeDocs } from './merge.js';

const V = '10.12.2';
const CDN = `https://www.gstatic.com/firebasejs/${V}/`;

export const sync = { status: 'nocfg', user: null, error: '', signIn: null, signOut: null };
let fb = null, unsub = null, timer = null, docRef = null;

const setStatus = (s, err = '') => { sync.status = s; sync.error = err; window.dispatchEvent(new Event('hsk-sync')); };

export async function initSync() {
  ctx.syncUi = syncUi;
  let cfg = null;
  try { cfg = (await import('../firebase-config.js')).firebaseConfig; } catch { /* keine Konfiguration */ }
  if (!cfg) return setStatus('nocfg');
  setStatus('off');
  try {
    const [app, auth, fs] = await Promise.all([import(CDN + 'firebase-app.js'), import(CDN + 'firebase-auth.js'), import(CDN + 'firebase-firestore.js')]);
    const a = app.initializeApp(cfg);
    fb = { auth: auth.getAuth(a), db: fs.getFirestore(a), authMod: auth, fs };
  } catch (e) { return setStatus('error', String(e.message || e)); }

  sync.signIn = async () => {
    try { await fb.authMod.signInWithPopup(fb.auth, new fb.authMod.GoogleAuthProvider()); }
    catch (e) { if (e.code !== 'auth/popup-closed-by-user') setStatus('error', e.code || String(e)); }
  };
  sync.signOut = async () => { await fb.authMod.signOut(fb.auth); };

  fb.authMod.onAuthStateChanged(fb.auth, (user) => {
    if (unsub) { unsub(); unsub = null; }
    sync.user = user;
    if (!user) { docRef = null; return setStatus('off'); }
    docRef = fb.fs.doc(fb.db, 'users', user.uid, 'data', 'progress');
    setStatus('busy');
    unsub = fb.fs.onSnapshot(docRef, (snap) => {
      const remote = snap.exists() ? fromRemote(snap.data()) : fromRemote(null);
      const needUpload = store.applyRemote(remote);
      if (needUpload && !snap.metadata.hasPendingWrites) scheduleUpload(300);
      else setStatus('idle');
    }, (e) => setStatus('error', e.code || String(e)));
  });

  store.onData(() => { if (docRef) scheduleUpload(2500); });
}

function scheduleUpload(ms) {
  clearTimeout(timer);
  setStatus('busy');
  timer = setTimeout(upload, ms);
}

async function upload() {
  if (!docRef) return;
  try {
    await fb.fs.runTransaction(fb.db, async (tx) => {
      const snap = await tx.get(docRef);
      const merged = snap.exists() ? mergeDocs(store.doc, fromRemote(snap.data())) : store.doc;
      tx.set(docRef, toRemote(merged));
    });
    setStatus('idle');
  } catch (e) { setStatus('error', e.code || String(e)); }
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
          h('div', { class: 'small' }, S.syncOn(sync.user.displayName || sync.user.email || '')),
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
