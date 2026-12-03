package com.hsk.learn.logic

/**
 * Ablauf einer Lektion (Busuu-Prinzip): Schritt für Schritt; falsch beantwortete
 * Übungen kommen am Ende noch einmal. Es gibt kein „nicht bestanden“.
 */
class LessonRun(steps: List<Step>) {
    val queue: MutableList<Step> = steps.toMutableList()
    var index = 0; private set
    var firstTryCorrect = 0; private set
    var firstTryTotal = 0; private set
    /** Ergebnis je Wiederholungs-Schlüssel beim ersten Versuch (für die Wiederholungsplanung). */
    val srsResults = LinkedHashMap<String, Boolean>()
    private val repeated = HashSet<Int>()     // Positionen, die schon wiederholt werden
    private val originalCount = steps.size

    val current: Step? get() = queue.getOrNull(index)
    val finished: Boolean get() = index >= queue.size
    val progress: Float get() = if (queue.isEmpty()) 1f else index.toFloat() / queue.size

    /** Antwort auf den aktuellen Schritt registrieren. */
    fun answer(correct: Boolean) {
        val step = current ?: return
        if (!step.scored) return
        val isFirstTry = index < originalCount
        if (isFirstTry) {
            firstTryTotal++
            if (correct) firstTryCorrect++
            srsKey(step)?.let { k -> srsResults[k] = (srsResults[k] ?: true) && correct }
        }
        if (!correct && index !in repeated && isFirstTry) {
            repeated += index
            queue += step
        }
    }

    fun next() { if (!finished) index++ }

    val accuracy: Int get() = if (firstTryTotal == 0) 100 else firstTryCorrect * 100 / firstTryTotal

    private fun srsKey(s: Step): String? = when (s) {
        is Step.Choice -> s.srsKey
        is Step.Gap -> s.srsKey
        is Step.Order -> s.srsKey
        is Step.CharWrite -> s.srsKey
        else -> null
    }
}
