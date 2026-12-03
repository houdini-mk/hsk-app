package com.hsk.learn.logic

import com.hsk.learn.data.Course
import com.hsk.learn.data.Grammar
import com.hsk.learn.data.Hanzi
import com.hsk.learn.data.Item
import com.hsk.learn.data.Lang
import com.hsk.learn.data.Lesson
import com.hsk.learn.data.Repository
import com.hsk.learn.data.Sentence
import com.hsk.learn.data.Word
import kotlin.random.Random

/** Ein Schritt in einer Lektion. [scored] Schritte zählen für das Ergebnis und kommen bei Fehlern wieder. */
sealed interface Step {
    val scored: Boolean get() = false

    data class WordIntro(val word: Word) : Step
    data class Choice(val question: Question, val srsKey: String? = null) : Step { override val scored get() = true }
    data class Match(val words: List<Word>) : Step { override val scored get() = true }
    data class Dialog(val lesson: Lesson) : Step
    data class Comprehension(val q: String, val options: List<String>, val correct: Int) : Step { override val scored get() = true }
    data class GrammarTip(val grammar: Grammar) : Step
    data class Gap(val sentence: Sentence, val options: List<String>, val correct: Int, val srsKey: String? = null) : Step { override val scored get() = true }
    data class Order(val sentence: Sentence, val pieces: List<String>, val srsKey: String? = null) : Step { override val scored get() = true }
    data class Listen(val sentence: Sentence, val options: List<String>, val correct: Int) : Step { override val scored get() = true }
    data class Speak(val sentence: Sentence) : Step
    /** Neues Zeichen oder neuer Baustein: Strichfolge, Bausteine, Bedeutung. */
    data class CharIntro(val item: Item) : Step
    /** Zeichen schreiben (überspringbar). */
    data class CharWrite(val char: Hanzi, val srsKey: String) : Step { override val scored get() = true }
}

/** Satzbau prüfen. Zeitwörter am Satzanfang dürfen mit dem Subjekt getauscht werden (明天我 = 我明天). */
object OrderCheck {
    private val TIME_WORDS = setOf(
        "今天", "明天", "昨天", "现在", "早上", "上午", "中午", "下午", "晚上", "今年", "明年", "去年",
        "每天", "周末", "以前", "以后", "小时候", "后天", "前天",
    )

    fun isCorrect(answer: List<String>, solution: List<String>): Boolean {
        if (answer == solution) return true
        if (answer.joinToString("") == solution.joinToString("")) return true
        if (solution.size >= 2 && answer.size == solution.size) {
            val swapped = listOf(solution[1], solution[0]) + solution.drop(2)
            if ((solution[0] in TIME_WORDS || solution[1] in TIME_WORDS) && answer == swapped) return true
        }
        return false
    }
}

class LessonBuilder(private val repo: Repository, private val course: Course, private val rnd: Random = Random.Default) {

    private val factory = QuestionFactory(repo)
    val index = LearnedIndex(repo, course)

    /** Kann aus dem Satz eine Satzbau-Übung werden? (3–9 Wörter, keine Anführungszeichen) */
    private fun orderable(s: Sentence): Boolean {
        val w = s.words
        return w.size in 3..9 && s.toks.none { it.hz in setOf("“", "”", "—") } && w.map { it.hz }.toSet().size == w.size
    }

    fun order(s: Sentence, srsKey: String? = null): Step.Order {
        val pieces = s.words.map { it.hz }
        var shuffled = pieces.shuffled(rnd)
        var guard = 0
        while (shuffled == pieces && guard++ < 10) shuffled = pieces.shuffled(rnd)
        return Step.Order(s, shuffled, srsKey)
    }

    fun gap(g: Grammar, s: Sentence): Step.Gap? {
        if (s.focus < 0) return null
        val answer = s.toks[s.focus].hz
        val pool = g.dist.filter { it != answer }.shuffled(rnd).take(3)
        if (pool.size < 3) return null
        val options = (pool + answer).shuffled(rnd)
        return Step.Gap(s, options, options.indexOf(answer), "g:${g.id}")
    }

    /** Die komplette Lektion in Busuu-Reihenfolge. */
    fun lesson(lesson: Lesson, lang: Lang): List<Step> {
        val words = lesson.wordIds.mapNotNull { repo.wordById[it] }
        val steps = mutableListOf<Step>()

        // 1. Vokabeln kennenlernen, direkt danach abfragen
        words.forEach { steps += Step.WordIntro(it) }
        words.shuffled(rnd).forEach { w ->
            steps += Step.Choice(factory.build(w, QType.HZ_TO_MEANING, rnd, lang), "w:${w.id}")
        }
        if (words.size >= 3) steps += Step.Match(words.shuffled(rnd).take(minOf(5, words.size)))

        // 1b. Schriftzeichen und Bausteine dieser Lektion mitlernen
        steps += charBlock(lesson, lang)

        // 2. Dialog lesen und hören, Verständnisfragen
        if (lesson.dialog.isNotEmpty()) steps += Step.Dialog(lesson)
        lesson.questions.forEach { q ->
            val opts = q.answers.shuffled(rnd)
            steps += Step.Comprehension(q.q, opts, opts.indexOf(q.answers[0]))
        }

        // 3. Grammatik-Tipp und Übungen
        val grammars = lesson.grammarIds.mapNotNull { course.grammarById[it] }
        grammars.forEach { steps += Step.GrammarTip(it) }
        val gapPool = grammars.flatMap { g -> g.examples.mapNotNull { gap(g, it) } }.shuffled(rnd)
        steps += gapPool.take(if (grammars.size > 1) 4 else 3)

        // 4. Satzbau aus Dialog und Grammatik
        val dialogOrder = lesson.dialog.map { it.sentence }.filter { orderable(it) }.shuffled(rnd).take(2).map { order(it) }
        val grammarOrder = grammars.flatMap { g -> g.examples.filter { orderable(it) }.map { g to it } }
            .shuffled(rnd).take(2).map { (g, s) -> order(s, "g:${g.id}") }
        steps += dialogOrder + grammarOrder

        // 5. Hören: Dialogzeile → Übersetzung
        val lines = lesson.dialog.map { it.sentence }
        if (lines.size >= 4) {
            lines.filter { it.words.size >= 2 }.shuffled(rnd).take(2).forEach { s ->
                val others = lines.filter { it.de != s.de }.shuffled(rnd).take(3).map { it.de }
                val opts = (others + s.de).shuffled(rnd)
                steps += Step.Listen(s, opts, opts.indexOf(s.de))
            }
        }

        // 6. Vokabeln hören
        words.shuffled(rnd).take(2).forEach { w ->
            steps += Step.Choice(factory.build(w, QType.AUDIO_TO_MEANING, rnd, lang), "w:${w.id}")
        }

        // 7. Sprechen: eine kurze Dialogzeile
        lines.filter { it.words.size in 2..7 }.shuffled(rnd).firstOrNull()?.let { steps += Step.Speak(it) }
        return steps
    }

    /** Neue Zeichen/Bausteine der Lektion: vorstellen, abfragen, ein paar schreiben. */
    fun charBlock(lesson: Lesson, lang: Lang): List<Step> {
        val info = index.introduced[lesson.id] ?: return emptyList()
        val chars = info.chars.take(LearnedIndex.MAX_NEW_CHARS)
        val radicals = info.radicals.take(LearnedIndex.MAX_NEW_RADICALS)
        val steps = mutableListOf<Step>()
        chars.forEach { steps += Step.CharIntro(it) }
        radicals.forEach { steps += Step.CharIntro(it) }
        chars.shuffled(rnd).take(LearnedIndex.MAX_QUIZ_CHARS).forEachIndexed { i, c ->
            steps += Step.Choice(factory.build(c, if (i % 2 == 1) QType.MEANING_TO_HZ else QType.HZ_TO_MEANING, rnd, lang), "c:${c.id}")
        }
        radicals.forEach { steps += Step.Choice(factory.build(it, QType.HZ_TO_MEANING, rnd, lang), "c:${it.id}") }
        chars.filter { it.n in 1..14 }.sortedBy { it.n }.take(LearnedIndex.MAX_WRITE_CHARS).forEach { steps += Step.CharWrite(it, "c:${it.id}") }
        return steps
    }

    /** Alle Einträge einer Lektion für die Wiederholung (Wörter, Grammatik, Zeichen, Bausteine). */
    fun lessonKeys(lesson: Lesson): List<String> {
        val info = index.introduced[lesson.id]
        return lesson.wordIds.map { "w:$it" } + lesson.grammarIds.map { "g:$it" } +
            info?.chars.orEmpty().take(LearnedIndex.MAX_NEW_CHARS).map { "c:${it.id}" } +
            info?.radicals.orEmpty().take(LearnedIndex.MAX_NEW_RADICALS).map { "c:${it.id}" }
    }

    /** Grammatik-Trainer: Erklärung, dann Lückentext und Satzbau zu allen Beispielen. */
    fun grammarPractice(g: Grammar): List<Step> {
        val steps = mutableListOf<Step>(Step.GrammarTip(g))
        steps += g.examples.mapNotNull { gap(g, it) }.shuffled(rnd)
        steps += g.examples.filter { orderable(it) }.shuffled(rnd).map { order(it, "g:${g.id}") }
        g.examples.filter { it.words.size in 2..7 }.shuffled(rnd).firstOrNull()?.let { steps += Step.Speak(it) }
        return steps
    }

    /** Wiederholung fälliger Einträge. */
    fun review(keys: List<String>, lang: Lang): List<Step> = keys.mapNotNull { key ->
        when {
            key.startsWith("w:") -> {
                val w = repo.wordById[key.drop(2).toIntOrNull()] ?: return@mapNotNull null
                val type = listOf(QType.HZ_TO_MEANING, QType.MEANING_TO_HZ, QType.AUDIO_TO_MEANING).random(rnd)
                Step.Choice(factory.build(w, type, rnd, lang), key)
            }
            key.startsWith("c:") -> {
                val item: Item = repo.item(key.drop(2).toIntOrNull() ?: return@mapNotNull null) ?: return@mapNotNull null
                Step.Choice(factory.build(item, if (rnd.nextBoolean()) QType.HZ_TO_MEANING else QType.MEANING_TO_HZ, rnd, lang), key)
            }
            key.startsWith("g:") -> {
                val g = course.grammarById[key.drop(2)] ?: return@mapNotNull null
                val s = g.examples.random(rnd)
                if (rnd.nextBoolean() && orderable(s)) order(s, key) else gap(g, s) ?: order(s, key)
            }
            else -> null
        }
    }
}
