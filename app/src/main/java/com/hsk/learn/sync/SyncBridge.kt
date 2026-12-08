package com.hsk.learn.sync

import android.util.Log
import androidx.activity.ComponentActivity
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.lifecycle.lifecycleScope
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.OAuthProvider
import com.google.firebase.firestore.DocumentReference
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/**
 * Anmeldung und Datenbank für die Web-Oberfläche. Das Zusammenführen passiert dort;
 * hier gilt nur die Regel: nie über einen Stand schreiben, den die Oberfläche noch nicht gesehen hat.
 *
 * 'progress' = users/{uid}/data/progress, alle anderen Namen = users/{uid}/v2/{name}.
 */
class SyncBridge(private val activity: ComponentActivity, private val emit: (event: String, payload: String) -> Unit) {

    private val names = listOf("meta") + (0..7).map { "cards$it" }
    private var auth: FirebaseAuth? = null
    private var db: FirebaseFirestore? = null
    private var uid: String? = null
    private var webClientId: String? = null
    private var signingIn = false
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
        webClientId = o["webClientId"] as? String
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
        authListener = FirebaseAuth.AuthStateListener { fa -> onUser(fa.currentUser?.uid, fa.currentUser?.let { u -> u.displayName?.ifBlank { null } ?: u.email?.ifBlank { null } }) }
        a.addAuthStateListener(authListener!!)
        // Hat Android die App während der Anmeldung im Browser beendet, liegt das Ergebnis noch bereit
        a.pendingAuthResult?.addOnFailureListener { signInFailed(it) }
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

    /** done(null) = gespeichert oder neuerer Stand geliefert, sonst die Fehlermeldung */
    fun write(name: String, json: String, done: (error: String?) -> Unit) {
        val user = uid ?: return done("signed-out")
        if (name != "progress" && name !in names) return done("unknown document")
        val data = runCatching { Json.readObject(json) }.getOrNull() ?: return done("invalid data")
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
            if (uid != user) return@addOnSuccessListener done("signed-out")
            // Hat sich in der Zwischenzeit etwas geändert, mischt die Oberfläche zuerst und schreibt erneut
            if (result.done) seen[name] = Json.canonical(data) else deliver(name, result.remote)
            done(null)
        }.addOnFailureListener { e ->
            Log.w(TAG, "write $name", e)
            done(message(e))
        }
    }

    private data class Written(val done: Boolean, val remote: Map<String, Any?>?)

    private fun message(e: Throwable) = (e.message ?: e.javaClass.simpleName).take(200)

    private fun fail(e: Throwable) {
        Log.w(TAG, "listen", e)
        emit("syncError", message(e))
    }

    private fun signInFailed(e: Throwable) {
        Log.w(TAG, "signIn", e)
        emit("auth", Json.write(mapOf("error" to message(e))))
    }

    /** Anmeldung mit dem Google-Konto des Geräts; klappt das nicht (z. B. ohne Play-Dienste), über den Browser. */
    fun signIn() {
        val a = auth ?: return
        val client = webClientId ?: return signInWithBrowser(a)
        if (signingIn) return
        signingIn = true
        activity.lifecycleScope.launch {
            try {
                val request = GetCredentialRequest.Builder().addCredentialOption(GetSignInWithGoogleOption.Builder(client).build()).build()
                val credential = CredentialManager.create(activity).getCredential(activity, request).credential
                val token = GoogleIdTokenCredential.createFrom(credential.data).idToken
                a.signInWithCredential(GoogleAuthProvider.getCredential(token, null)).addOnFailureListener { signInFailed(it) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w(TAG, "native signIn", e)
                // "[16] Account reauth failed" ist eine Störung, obwohl Google sie als Abbruch meldet
                val byUser = e is GetCredentialCancellationException && e.message?.contains("reauth", ignoreCase = true) != true
                if (!byUser) signInWithBrowser(a)
            } finally {
                signingIn = false
            }
        }
    }

    private fun signInWithBrowser(a: FirebaseAuth) {
        a.startActivityForSignInWithProvider(activity, OAuthProvider.newBuilder("google.com").build())
            .addOnFailureListener { signInFailed(it) }
    }

    fun signOut() { auth?.signOut() }

    private companion object {
        const val TAG = "SyncBridge"
    }
}
