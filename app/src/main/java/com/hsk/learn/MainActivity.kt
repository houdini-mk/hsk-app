package com.hsk.learn

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.speech.RecognizerIntent
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import com.hsk.learn.data.LegacyProgress
import com.hsk.learn.notify.Reminders
import com.hsk.learn.sync.Json
import com.hsk.learn.sync.SyncBridge
import com.hsk.learn.tts.Speaker
import kotlinx.coroutines.runBlocking
import org.json.JSONArray
import org.json.JSONObject

/** Die Oberfläche ist dieselbe wie im Web; hier kommt nur hinzu, was ein Browser nicht kann. */
class MainActivity : ComponentActivity() {

    private lateinit var web: WebView
    private lateinit var root: FrameLayout
    private lateinit var speaker: Speaker
    private lateinit var sync: SyncBridge

    private var recognizeCallback: String? = null
    private var notificationCallback: String? = null
    private var micRequest: PermissionRequest? = null

    private val recognizer = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val id = recognizeCallback ?: return@registerForActivityResult
        recognizeCallback = null
        val words = result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
        if (words.isNullOrEmpty()) callback(id, false, "no-speech")
        else callback(id, true, JSONArray(words.take(3)).toString())
    }

    private val notificationPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) {
        notificationCallback?.let { id -> callback(id, true, Reminders.allowed(this).toString()) }
        notificationCallback = null
    }

    private val micPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        micRequest?.let { if (granted) it.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) else it.deny() }
        micRequest = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        speaker = Speaker(this)
        sync = SyncBridge(this) { event, payload -> js("window.hskEvent && window.hskEvent(${quote(event)}, ${quote(payload)})") }

        web = WebView(this)
        root = FrameLayout(this).apply { addView(web) }
        setContentView(root)
        applyDark(true)
        // Platz für Statusleiste, Navigationsleiste und Tastatur lassen
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }

        val loader = WebViewAssetLoader.Builder().addPathHandler("/", AppFiles(assets)).build()
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)

            // Fremde Seiten nie in der App öffnen (dort gäbe es sonst Zugriff auf die Brücke)
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.host == HOST) return false
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, request.url)) }
                return true
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                recreate()
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                val own = request.origin.host == Uri.parse("https://$HOST/").host
                if (!own || request.resources.any { it != PermissionRequest.RESOURCE_AUDIO_CAPTURE }) return request.deny()
                if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(request.resources)
                } else {
                    micRequest = request
                    micPermission.launch(Manifest.permission.RECORD_AUDIO)
                }
            }
        }
        web.addJavascriptInterface(Bridge(), "AndroidBridge")

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                web.evaluateJavascript("!!(window.hskBack && window.hskBack())") { handled ->
                    if (handled != "true") moveTaskToBack(true)
                }
            }
        })

        web.loadUrl("https://$HOST/index.html")
        Reminders.schedule(this)
    }

    override fun onResume() {
        super.onResume()
        Reminders.cancelNotification(this)
    }

    override fun onStop() {
        speaker.stop()
        super.onStop()
    }

    override fun onDestroy() {
        sync.stop()
        speaker.shutdown()
        web.destroy()
        super.onDestroy()
    }

    private fun quote(s: String): String = JSONObject.quote(s)

    private fun js(code: String) = runOnUiThread { if (!isDestroyed) web.evaluateJavascript(code, null) }

    private fun callback(id: String, ok: Boolean, payload: String) =
        js("window.hskCallback && window.hskCallback(${quote(id)}, $ok, ${quote(payload)})")

    private fun applyDark(dark: Boolean) {
        val color = Color.parseColor(if (dark) "#15100f" else "#fffbf7")
        root.setBackgroundColor(color)
        web.setBackgroundColor(color)
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = !dark
            isAppearanceLightNavigationBars = !dark
        }
    }

    private fun recognizeIntent() = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "zh-CN")
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "zh-CN")
        .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
        .putExtra(RecognizerIntent.EXTRA_PROMPT, "Sprich auf Chinesisch")

    /** Von der Oberfläche aufrufbar. Die Methoden laufen nicht auf dem UI-Thread. */
    private inner class Bridge {
        @JavascriptInterface
        fun speak(json: String, rate: Float) {
            val a = runCatching { JSONArray(json) }.getOrNull() ?: return
            val texts = (0 until a.length()).map { a.getString(it) }.filter { it.isNotBlank() }
            runOnUiThread { speaker.speak(texts, rate) }
        }

        @JavascriptInterface
        fun stopSpeaking() = runOnUiThread { speaker.stop() }

        @JavascriptInterface
        fun hasVoice(): Boolean = speaker.ready

        @JavascriptInterface
        fun canRecognize(): Boolean = recognizeIntent().resolveActivity(packageManager) != null

        @JavascriptInterface
        fun recognize(id: String) = runOnUiThread {
            recognizeCallback = id
            runCatching { recognizer.launch(recognizeIntent()) }.onFailure {
                recognizeCallback = null
                callback(id, false, "unsupported")
            }
        }

        @JavascriptInterface
        fun legacyProgress(): String = runCatching { Json.write(runBlocking { LegacyProgress.read(applicationContext) }) }.getOrDefault("")

        @JavascriptInterface
        fun syncAvailable(): Boolean = sync.available

        @JavascriptInterface
        fun syncStart() = runOnUiThread { sync.start() }

        @JavascriptInterface
        fun signIn() = runOnUiThread { sync.signIn() }

        @JavascriptInterface
        fun signOut() = runOnUiThread { sync.signOut() }

        @JavascriptInterface
        fun writeDoc(id: String, name: String, json: String) = runOnUiThread { sync.write(name, json) { error -> callback(id, error == null, error.orEmpty()) } }

        @JavascriptInterface
        fun setReminder(json: String) = Reminders.update(applicationContext, json)

        @JavascriptInterface
        fun requestNotifications(id: String) = runOnUiThread {
            if (Build.VERSION.SDK_INT >= 33 && !Reminders.allowed(this@MainActivity)) {
                notificationCallback = id
                notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
            } else {
                callback(id, true, Reminders.allowed(this@MainActivity).toString())
            }
        }

        @JavascriptInterface
        fun setDark(dark: Boolean) = runOnUiThread { applyDark(dark) }
    }

    private companion object {
        const val HOST = WebViewAssetLoader.DEFAULT_DOMAIN
    }
}
