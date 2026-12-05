package com.hsk.learn.sync

import android.app.Activity
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.OAuthProvider
import com.google.firebase.firestore.DocumentReference
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration

/**
 * Anmeldung und Datenbank für die Web-Oberfläche. Das Zusammenführen passiert dort;
 * hier gilt nur die Regel: nie über einen Stand schreiben, den die Oberfläche noch nicht gesehen hat.
 *
 * 'progress' = users/{uid}/data/progress, alle anderen Namen = users/{uid}/v2/{name}.
 */
class SyncBridge(private val activity: Activity, private val emit: (event: String, payload: String) -> Unit) {

    private val names = listOf("meta") + (0..7).map { "cards$it" }
    private var auth: FirebaseAuth? = null
    private var db: FirebaseFirestore? = null
    private var uid: String? = null
    private val listeners = mutableListOf<ListenerRegistration>()
    private var authListener: FirebaseAuth.AuthStateListener? = null
    /** Zuletzt an die Oberfläche gemeldeter oder selbst geschriebener Stand je Dokument. */
    private val seen = HashMap<String, String>()

    val available: Boolean = runCatching { init() }.getOrDefault(false)

    private fun init(): Boolean {
        val text = runCatching { activity.assets.open("firebase.json").bufferedReader().use { it.readText() } }.getOrNull() ?: return false
        val o = Json.readObject(text)
        val apiKey = o["apiKey"] as? String ?: return false
        val appId = o["appId"] as? String ?: return false
        val projectId = o["projectId"] as? String ?: return false
        if (FirebaseApp.getApps(activity).isEmpty()) {
            FirebaseApp.initializeApp(activity.applicationContext, FirebaseOptions.Builder().setApiKey(apiKey).setApplicationId(appId).setProjectId(projectId).build())
        }
        auth = FirebaseAuth.getInstance()
        db = FirebaseFirestore.getInstance()
        return true
    }

    fun start() {
        val a = auth ?: return
        stop()
        authListener = FirebaseAuth.AuthStateListener { fa -> onUser(fa.currentUser?.uid, fa.currentUser?.let { it.displayName ?: it.email }) }
        a.addAuthStateListener(authListener!!)
    }

    fun stop() {
        authListener?.let { auth?.removeAuthStateListener(it) }
        authListener = null
        removeListeners()
        uid = null
    }

    private fun removeListeners() {
        listeners.forEach { it.remove() }
        listeners.clear()
        seen.clear()
    }

    private fun ref(user: String, name: String): DocumentReference {
        val doc = db!!.collection("users").document(user)
        return if (name == "progress") doc.collection("data").document("progress") else doc.collection("v2").document(name)
    }

    private fun onUser(newUid: String?, name: String?) {
        removeListeners()
        uid = newUid
        emit("auth", Json.write(mapOf("name" to if (newUid == null) null else (name ?: "Google-Konto"))))
        if (newUid == null) return
        listeners += ref(newUid, "progress").addSnapshotListener { snap, e ->
            if (e != null) return@addSnapshotListener fail(e)
            if (snap == null || snap.metadata.hasPendingWrites()) return@addSnapshotListener
            // Ein leerer Zwischenspeicher ohne Netz heißt nicht, dass nichts da ist
            if (!snap.exists() && snap.metadata.isFromCache) return@addSnapshotListener
            deliver("progress", snap.data)
        }
        var first = true
        listeners += db!!.collection("users").document(newUid).collection("v2").addSnapshotListener { snap, e ->
            if (e != null) return@addSnapshotListener fail(e)
            if (snap == null || snap.metadata.hasPendingWrites()) return@addSnapshotListener
            if (first) {
                if (snap.isEmpty && snap.metadata.isFromCache) return@addSnapshotListener
                first = false
                val remote: Map<String, DocumentSnapshot> = snap.documents.associateBy { it.id }
                names.forEach { deliver(it, remote[it]?.data) }
            } else {
                snap.documentChanges.forEach { c -> if (c.document.id in names) deliver(c.document.id, c.document.data) }
            }
        }
    }

    private fun deliver(name: String, data: Map<String, Any?>?) {
        seen[name] = Json.canonical(data)
        emit("doc", Json.write(mapOf("name" to name, "data" to data)))
    }

    fun write(name: String, json: String) {
        val user = uid ?: return
        if (name != "progress" && name !in names) return
        val data = runCatching { Json.readObject(json) }.getOrNull() ?: return
        val ref = ref(user, name)
        val expected = seen[name]
        db!!.runTransaction { tx ->
            val remote = tx.get(ref).data
            if (Json.canonical(remote) == expected) {
                tx.set(ref, data)
                Written(true, null)
            } else {
                Written(false, remote)
            }
        }.addOnSuccessListener { result ->
            if (uid != user) return@addOnSuccessListener
            // Hat sich in der Zwischenzeit etwas geändert, mischt die Oberfläche zuerst und schreibt erneut
            if (result.done) seen[name] = Json.canonical(data) else deliver(name, result.remote)
        }.addOnFailureListener { fail(it) }
    }

    private data class Written(val done: Boolean, val remote: Map<String, Any?>?)

    private fun fail(e: Throwable) = emit("syncError", e.message.orEmpty().take(120))

    /** Anmeldung mit Google über den Browser-Dialog von Firebase. */
    fun signIn() {
        val a = auth ?: return
        a.startActivityForSignInWithProvider(activity, OAuthProvider.newBuilder("google.com").build())
            .addOnFailureListener { e -> emit("auth", Json.write(mapOf("error" to e.message.orEmpty().take(120)))) }
    }

    fun signOut() { auth?.signOut() }
}
