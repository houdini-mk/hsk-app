package com.hsk.learn.sync

import android.app.Activity
import android.app.Application
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.OAuthProvider
import com.google.firebase.firestore.DocumentReference
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import com.hsk.learn.data.ProgressStore
import com.hsk.learn.logic.SyncDoc
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

enum class SyncState { UNAVAILABLE, SIGNED_OUT, BUSY, SYNCED, ERROR }

/**
 * Gleicht den Fortschritt mit Firestore ab (derselbe Stand wie in der Web-App).
 * Ohne Datei assets/firebase.json bleibt die App rein lokal ([SyncState.UNAVAILABLE]).
 */
class SyncManager(app: Application, private val store: ProgressStore, private val scope: CoroutineScope) {

    private val _state = MutableStateFlow(SyncState.UNAVAILABLE)
    val state: StateFlow<SyncState> = _state
    private val _user = MutableStateFlow<String?>(null)
    /** Anzeigename oder E-Mail des angemeldeten Kontos. */
    val user: StateFlow<String?> = _user
    private val _error = MutableStateFlow("")
    val error: StateFlow<String> = _error

    private var auth: FirebaseAuth? = null
    private var db: FirebaseFirestore? = null
    private var docRef: DocumentReference? = null
    private var listener: ListenerRegistration? = null
    private var uploadJob: Job? = null

    init {
        val ok = runCatching { initFirebase(app) }.getOrDefault(false)
        if (ok) {
            _state.value = SyncState.SIGNED_OUT
            auth!!.addAuthStateListener { fa -> onUser(fa.currentUser?.let { it.displayName ?: it.email }, fa.currentUser?.uid) }
            // Lokale Änderungen kurz sammeln und dann hochladen
            scope.launch { store.doc.debounce(2500).collect { if (docRef != null) upload() } }
        }
    }

    private fun initFirebase(app: Application): Boolean {
        val text = runCatching { app.assets.open("firebase.json").bufferedReader().use { it.readText() } }.getOrNull() ?: return false
        val o: JsonObject = Json.parseToJsonElement(text).jsonObject
        val apiKey = o["apiKey"]?.jsonPrimitive?.content ?: return false
        val appId = o["appId"]?.jsonPrimitive?.content ?: return false
        val projectId = o["projectId"]?.jsonPrimitive?.content ?: return false
        if (FirebaseApp.getApps(app).isEmpty()) {
            FirebaseApp.initializeApp(app, FirebaseOptions.Builder().setApiKey(apiKey).setApplicationId(appId).setProjectId(projectId).build())
        }
        auth = FirebaseAuth.getInstance()
        db = FirebaseFirestore.getInstance()
        return true
    }

    private fun onUser(name: String?, uid: String?) {
        listener?.remove(); listener = null; docRef = null
        _user.value = name
        if (uid == null) { _state.value = SyncState.SIGNED_OUT; return }
        val ref = db!!.collection("users").document(uid).collection("data").document("progress")
        docRef = ref
        _state.value = SyncState.BUSY
        listener = ref.addSnapshotListener { snap, e ->
            if (e != null) { fail(e); return@addSnapshotListener }
            val remote = SyncDoc.fromMap(snap?.data)
            val pendingLocalWrite = snap?.metadata?.hasPendingWrites() == true
            scope.launch {
                val needUpload = store.importDoc(remote)
                if (needUpload && !pendingLocalWrite) scheduleUpload(300) else _state.value = SyncState.SYNCED
            }
        }
    }

    private fun scheduleUpload(afterMs: Long) {
        uploadJob?.cancel()
        _state.value = SyncState.BUSY
        uploadJob = scope.launch { delay(afterMs); upload() }
    }

    private suspend fun upload() {
        val ref = docRef ?: return
        val firestore = db ?: return
        _state.value = SyncState.BUSY
        try {
            val local = store.exportDoc()
            firestore.runTransaction { tx ->
                val remote = SyncDoc.fromMap(tx.get(ref).data)
                tx.set(ref, SyncDoc.merge(local, remote).toMap())
                null
            }.await()
            _state.value = SyncState.SYNCED
        } catch (e: Exception) { fail(e) }
    }

    private fun fail(e: Throwable) { _error.value = e.message.orEmpty().take(120); _state.value = SyncState.ERROR }

    /** Anmeldung mit Google über den Browser-Dialog von Firebase. */
    fun signIn(activity: Activity) {
        val a = auth ?: return
        _error.value = ""
        a.startActivityForSignInWithProvider(activity, OAuthProvider.newBuilder("google.com").build())
            .addOnFailureListener { fail(it) }
    }

    fun signOut() { auth?.signOut() }
}
