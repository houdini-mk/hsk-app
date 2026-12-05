package com.hsk.learn.tts

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import java.util.Locale

/** Vorlesen auf Hochchinesisch mit der Sprachausgabe von Android (offline, wenn die Stimme installiert ist). */
class Speaker(context: Context) {

    @Volatile var ready = false
        private set

    private val main = Handler(Looper.getMainLooper())
    private var tts: TextToSpeech? = null
    private var pending: Pair<List<String>, Float>? = null

    init {
        tts = runCatching { TextToSpeech(context.applicationContext) { result -> main.post { onInit(result) } } }.getOrNull()
    }

    private fun onInit(result: Int) {
        val t = tts
        if (result != TextToSpeech.SUCCESS || t == null) return
        ready = listOf(Locale.SIMPLIFIED_CHINESE, Locale.CHINA, Locale.forLanguageTag("zh-CN"), Locale.CHINESE).any { loc ->
            if (t.isLanguageAvailable(loc) >= TextToSpeech.LANG_AVAILABLE) {
                val r = t.setLanguage(loc)
                r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED
            } else false
        }
        pending?.let { (texts, rate) -> speak(texts, rate) }
        pending = null
    }

    /** Sätze nacheinander vorlesen; bricht Laufendes ab. */
    fun speak(texts: List<String>, rate: Float) {
        val t = tts ?: return
        if (!ready) {
            pending = texts to rate
            return
        }
        t.setSpeechRate(rate)
        texts.forEachIndexed { i, s ->
            t.speak(s, if (i == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD, null, "u$i")
            if (i < texts.lastIndex) t.playSilentUtterance(450, TextToSpeech.QUEUE_ADD, "p$i")
        }
    }

    fun stop() {
        pending = null
        tts?.stop()
    }

    fun shutdown() {
        tts?.stop()
        tts?.shutdown()
        tts = null
    }
}
