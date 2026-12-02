package com.hsk.learn.data

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** Ein Wort im Satz mit Lesung. */
data class Tok(val hz: String, val py: String) {
    val isPunct: Boolean get() = hz.all { it in PUNCT }
}

private const val PUNCT = "。，、？！：；“”‘’（）—…《》,.?!:;\"'()-"

/** Ein Satz: Wörter, deutsche Übersetzung und (bei Grammatik) das Fokuswort. */
data class Sentence(val toks: List<Tok>, val de: String, val focus: Int = -1) {
    val text: String get() = toks.joinToString("") { it.hz }
    /** Pinyin mit Leerzeichen zwischen Wörtern, Satzzeichen direkt angehängt. */
    val pinyin: String get() = buildString {
        for (t in toks) {
            if (t.isPunct) append(t.hz.replace("。", ".").replace("，", ",").replace("？", "?").replace("！", "!").replace("、", ",").replace("：", ":"))
            else { if (isNotEmpty() && !endsWith(" ")) append(' '); append(t.py.ifBlank { t.hz }) }
        }
    }.trim()
    /** Wörter ohne Satzzeichen (für Satzbau-Übungen). */
    val words: List<Tok> get() = toks.filter { !it.isPunct }
}

@Serializable
private data class RawSentence(val t: List<List<String>>, val f: Int = -1, val de: String = "")

@Serializable
private data class RawGrammar(
    val id: String, val hsk: Int, val title: String, val pattern: String = "",
    val text: List<String> = emptyList(), val ex: List<RawSentence> = emptyList(), val dist: List<String> = emptyList(),
)

@Serializable
private data class RawLine(val s: String, val t: List<List<String>>, val de: String)

@Serializable
private data class RawQ(val q: String, val a: List<String>)

@Serializable
private data class RawLesson(
    val id: String, val title: String, val words: List<Int> = emptyList(), val grammar: List<String> = emptyList(),
    val names: Map<String, List<String>> = emptyMap(), val tip: String = "", val dialog: List<RawLine> = emptyList(),
    val qs: List<RawQ> = emptyList(),
)

@Serializable
private data class RawChapter(val id: String, val hsk: Int, val title: String, val desc: String, val lessons: List<RawLesson>)

@Serializable
private data class RawCourse(val grammar: List<RawGrammar>, val chapters: List<RawChapter>)

data class Grammar(
    val id: String, val hsk: Int, val title: String, val pattern: String,
    val text: List<String>, val examples: List<Sentence>, val dist: List<String>,
)

data class DialogLine(val speaker: String, val name: Tok?, val sentence: Sentence)
data class ComprehensionQ(val q: String, val answers: List<String>) // answers[0] ist richtig

data class Lesson(
    val id: String, val chapterId: String, val index: Int, val title: String, val hsk: Int,
    val wordIds: List<Int>, val grammarIds: List<String>, val tip: String,
    val dialog: List<DialogLine>, val questions: List<ComprehensionQ>,
)

data class Chapter(val id: String, val hsk: Int, val title: String, val desc: String, val lessons: List<Lesson>)

/** Kurs und Grammatik-Trainer. */
class Course(val grammar: List<Grammar>, val chapters: List<Chapter>) {
    val grammarById: Map<String, Grammar> = grammar.associateBy { it.id }
    val lessons: List<Lesson> = chapters.flatMap { it.lessons }
    val lessonById: Map<String, Lesson> = lessons.associateBy { it.id }
    val chapterById: Map<String, Chapter> = chapters.associateBy { it.id }

    /** Nächste empfohlene Lektion: die erste noch nicht abgeschlossene. */
    fun nextLesson(done: Set<String>): Lesson? = lessons.firstOrNull { it.id !in done }

    fun lessonAfter(id: String): Lesson? {
        val i = lessons.indexOfFirst { it.id == id }
        return lessons.getOrNull(i + 1)
    }

    /** Lektion, in der eine Grammatik-Einheit eingeführt wird. */
    fun lessonForGrammar(gid: String): Lesson? = lessons.firstOrNull { gid in it.grammarIds }

    companion object {
        private val json = Json { ignoreUnknownKeys = true }

        private fun sentence(r: RawSentence) = Sentence(r.t.map { Tok(it[0], it.getOrElse(1) { "" }) }, r.de, r.f)

        fun fromJson(text: String): Course {
            val raw = json.decodeFromString<RawCourse>(text)
            val grammar = raw.grammar.map { g ->
                Grammar(g.id, g.hsk, g.title, g.pattern, g.text, g.ex.map { sentence(it) }, g.dist)
            }
            val chapters = raw.chapters.map { c ->
                Chapter(c.id, c.hsk, c.title, c.desc, c.lessons.mapIndexed { i, l ->
                    Lesson(
                        l.id, c.id, i + 1, l.title, c.hsk, l.words, l.grammar, l.tip,
                        l.dialog.map { d ->
                            DialogLine(d.s, l.names[d.s]?.let { Tok(it[0], it.getOrElse(1) { "" }) }, sentence(RawSentence(d.t, -1, d.de)))
                        },
                        l.qs.map { ComprehensionQ(it.q, it.a) },
                    )
                })
            }
            return Course(grammar, chapters)
        }
    }
}
