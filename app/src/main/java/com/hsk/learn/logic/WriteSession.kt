package com.hsk.learn.logic

import com.hsk.learn.data.Hanzi

enum class StrokeResult { CORRECT, WRONG, CHAR_DONE }

/**
 * Schreibübung für ein Level: Zeichen für Zeichen, Strich für Strich in der richtigen Reihenfolge.
 *
 * Heller Modus: Vorlage sichtbar (nachzeichnen). Dunkler Modus: aus dem Gedächtnis.
 * Ein Zeichen gilt als Fehler, wenn 3 oder mehr Striche danebengingen oder ein Hinweis
 * (Animation / Vorlage) benutzt wurde. Ab 3 fehlerhaften Zeichen ist das Level nicht bestanden,
 * es wird aber zu Ende geschrieben.
 */
class WriteSession(val items: List<Hanzi>, val fromMemory: Boolean) {

    companion object {
        const val MISTAKES_PER_CHAR = 3
        const val MAX_ERRORS = 3
        /** Nach so vielen Fehlversuchen am selben Strich wird er automatisch gezeigt. */
        const val AUTO_HINT_AFTER = 3
    }

    var index = 0; private set
    var stroke = 0; private set
    var mistakesOnStroke = 0; private set
    var mistakesOnChar = 0; private set
    var hintUsed = false; private set
    var charFinished = false; private set
    var status = SessionStatus.IN_PROGRESS; private set
    val wrongItems = mutableListOf<Hanzi>()

    val current: Hanzi get() = items[index]
    val total: Int get() = items.size
    val errors: Int get() = wrongItems.size
    val doomed: Boolean get() = errors >= MAX_ERRORS
    /** Der aktuelle Strich soll hervorgehoben werden (nach mehreren Fehlversuchen). */
    val showStrokeHint: Boolean get() = mistakesOnStroke >= AUTO_HINT_AFTER

    fun onStroke(user: List<Pt>, strokes: CharStrokes): StrokeResult {
        if (charFinished || status != SessionStatus.IN_PROGRESS) return StrokeResult.CHAR_DONE
        val median = strokes.medians.getOrNull(stroke) ?: return StrokeResult.CHAR_DONE
        // nach mehreren Fehlversuchen etwas großzügiger prüfen
        val leniency = if (mistakesOnStroke >= 2) 1.35f else 1f
        return if (StrokeMatcher.matches(user, median, leniency)) {
            stroke++
            mistakesOnStroke = 0
            if (stroke >= strokes.count) { finishChar(); StrokeResult.CHAR_DONE } else StrokeResult.CORRECT
        } else {
            mistakesOnStroke++
            mistakesOnChar++
            StrokeResult.WRONG
        }
    }

    /** Animation oder Vorlage angesehen (zählt im dunklen Modus als Hilfe). */
    fun useHint() {
        if (fromMemory) hintUsed = true
    }

    private fun finishChar() {
        charFinished = true
        if (mistakesOnChar >= MISTAKES_PER_CHAR || hintUsed) {
            if (wrongItems.none { it.id == current.id }) wrongItems += current
        }
    }

    /** Zeichen war fehlerhaft (für die Anzeige nach dem Schreiben). */
    val currentWasWrong: Boolean get() = wrongItems.any { it.id == current.id }

    fun next() {
        if (!charFinished) return
        if (index + 1 >= items.size) {
            status = if (errors >= MAX_ERRORS) SessionStatus.FAILED else SessionStatus.PASSED
            return
        }
        index++
        stroke = 0
        mistakesOnStroke = 0
        mistakesOnChar = 0
        hintUsed = false
        charFinished = false
    }

    /** Aktuelles Zeichen neu beginnen (Fehler bleiben gezählt). */
    fun restartChar() {
        stroke = 0
        mistakesOnStroke = 0
        charFinished = false
        wrongItems.removeAll { it.id == current.id }
    }
}
