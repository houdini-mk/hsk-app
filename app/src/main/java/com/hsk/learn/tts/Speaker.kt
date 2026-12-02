package com.hsk.learn.tts

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.util.Locale

enum class TtsStatus { INITIALIZING, READY, NO_ENGINE, NO_CHINESE }

/** Vorlesen auf Hochchinesisch mit der Sprachausgabe von Android (offline, wenn die Stimme installiert ist). */
class Speaker(context: Context) {

    var status by mutableStateOf(TtsStatus.INITIALIZING)
        private set

    val isReady: Boolean get() = status == TtsStatus.READY

    /** Sprechtempo: langsamer ist für Anfänger besser hörbar (Töne!). */
    var rate: Float = 0.8f
        set(v) { field = v; tts?.setSpeechRate(v) }

    private val main = Handler(Looper.getMainLooper())
    private var tts: TextToSpeech? = null

    init {
        tts = try {
            TextToSpeech(context.applicationContext) { result -> main.post { onInit(result) } }
        } catch (e: Exception) {
            status = TtsStatus.NO_ENGINE
            null
        }
    }

    private fun onInit(result: Int) {
        val t = tts
        if (result != TextToSpeech.SUCCESS || t == null) { status = TtsStatus.NO_ENGINE; return }
        val ok = listOf(Locale.SIMPLIFIED_CHINESE, Locale.CHINA, Locale.forLanguageTag("zh-CN"), Locale.CHINESE).any { loc ->
            if (t.isLanguageAvailable(loc) >= TextToSpeech.LANG_AVAILABLE) {
                val r = t.setLanguage(loc)
                r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED
            } else false
        }
        t.setSpeechRate(rate)
        status = if (ok) TtsStatus.READY else TtsStatus.NO_CHINESE
    }

    fun speak(text: String): Boolean {
        val t = tts
        if (!isReady || t == null) return false
        return t.speak(text, TextToSpeech.QUEUE_FLUSH, null, text) == TextToSpeech.SUCCESS
    }

    /** Mehrere Sätze nacheinander vorlesen (z. B. ganzer Dialog). */
    fun speakAll(texts: List<String>): Boolean {
        val t = tts
        if (!isReady || t == null || texts.isEmpty()) return false
        texts.forEachIndexed { i, s ->
            t.speak(s, if (i == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD, null, "$i:$s")
            t.playSilentUtterance(450, TextToSpeech.QUEUE_ADD, "pause$i")
        }
        return true
    }

    fun stop() { tts?.stop() }

    fun shutdown() {
        tts?.stop()
        tts?.shutdown()
        tts = null
    }
}
