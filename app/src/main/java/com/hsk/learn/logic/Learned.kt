package com.hsk.learn.logic

import com.hsk.learn.data.Course
import com.hsk.learn.data.Hanzi
import com.hsk.learn.data.Item
import com.hsk.learn.data.Mode
import com.hsk.learn.data.Radical
import com.hsk.learn.data.Repository

/** Zeichen und Bausteine, die in einer Lektion zum ersten Mal vorkommen (in Kursreihenfolge). */
class Introduced(val chars: List<Hanzi>, val radicals: List<Radical>)

/** Was bisher im Kurs gelernt wurde. Wird nur aus erledigten Lektionen/Grammatik abgeleitet, nichts wird zusätzlich gespeichert. */
class LearnedState(val words: Set<Int>, val chars: Set<Int>, val radicals: Set<Int>, val grammar: Set<String>) {
    companion object { val EMPTY = LearnedState(emptySet(), emptySet(), emptySet(), emptySet()) }
}

/** Bildet aus dem Kurs den Lernstand; die Einführungen je Lektion werden einmal berechnet. */
class LearnedIndex(private val repo: Repository, private val course: Course) {

    /** Lektions-ID → neue Zeichen/Bausteine dieser Lektion */
    val introduced: Map<String, Introduced> by lazy {
        val out = LinkedHashMap<String, Introduced>()
        val seenChars = HashSet<Int>()
        val seenRadicals = HashSet<Int>()
        for (lesson in course.lessons) {
            val chars = mutableListOf<Hanzi>()
            for (id in lesson.wordIds) {
                val w = repo.wordById[id] ?: continue
                for (ch in w.hz) {
                    val c = repo.charByC[ch.toString()] ?: continue
                    if (seenChars.add(c.id)) chars += c
                }
            }
            val radicals = mutableListOf<Radical>()
            for (c in chars) for (r in radicalsOf(c)) if (seenRadicals.add(r.id)) radicals += r
            out[lesson.id] = Introduced(chars, radicals)
        }
        out
    }

    /** Bausteine eines Zeichens aus der Bausteinliste (Radikal, Zerlegung, das Zeichen selbst) */
    fun radicalsOf(c: Hanzi): List<Radical> {
        val out = LinkedHashMap<Int, Radical>()
        fun add(s: String) { repo.radicalByR[s]?.let { out.putIfAbsent(it.id, it) } }
        if (c.rad.isNotBlank()) add(c.rad)
        c.components.forEach { add(it) }
        add(c.c)
        return out.values.toList()
    }

    fun state(lessonsDone: Set<String>, grammarDone: Set<String>): LearnedState {
        val words = HashSet<Int>(); val chars = HashSet<Int>(); val radicals = HashSet<Int>(); val grammar = HashSet(grammarDone)
        for (lesson in course.lessons) {
            if (lesson.id !in lessonsDone) continue
            words += lesson.wordIds
            grammar += lesson.grammarIds
            introduced[lesson.id]?.let { i -> i.chars.forEach { chars += it.id }; i.radicals.forEach { radicals += it.id } }
        }
        return LearnedState(words, chars, radicals, grammar)
    }

    /** Gelernte Einträge eines Trainer-Modus. */
    fun items(mode: Mode, s: LearnedState): List<Item> = when (mode) {
        Mode.WORDS -> repo.itemsOf(mode).filter { it.id in s.words }
        Mode.TONES -> repo.itemsOf(mode).filter { it.id in s.words }
        Mode.CHARS -> repo.chars.filter { it.id in s.chars }
        Mode.WRITE -> repo.chars.filter { it.id in s.chars && it.n > 0 }
        Mode.RADICALS -> repo.radicals.filter { it.id in s.radicals }
    }

    companion object {
        const val MAX_NEW_CHARS = 5
        const val MAX_QUIZ_CHARS = 4
        const val MAX_NEW_RADICALS = 2
        const val MAX_WRITE_CHARS = 2
    }
}
