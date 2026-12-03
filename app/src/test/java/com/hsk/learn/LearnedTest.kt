package com.hsk.learn

import com.hsk.learn.data.Course
import com.hsk.learn.data.Lang
import com.hsk.learn.data.Mode
import com.hsk.learn.data.Repository
import com.hsk.learn.logic.LearnedIndex
import com.hsk.learn.logic.LessonBuilder
import com.hsk.learn.logic.LessonRun
import com.hsk.learn.logic.Step
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import kotlin.random.Random

class LearnedTest {
    private val assets = File("src/main/assets")
    private val repo by lazy {
        Repository.fromJson(File(assets, "words.json").readText(), File(assets, "chars.json").readText(), File(assets, "radicals.json").readText())
    }
    private val course by lazy { Course.fromJson(File(assets, "course.json").readText()) }
    private val index by lazy { LearnedIndex(repo, course) }

    @Test fun nothingLearnedWithoutLessons() {
        val s = index.state(emptySet(), emptySet())
        assertTrue(s.words.isEmpty() && s.chars.isEmpty() && s.radicals.isEmpty() && s.grammar.isEmpty())
    }

    @Test fun lessonsUnlockTheirWordsCharsAndComponents() {
        val first = course.lessons.first()
        val s = index.state(setOf(first.id), emptySet())
        assertEquals(first.wordIds.toSet(), s.words)
        assertTrue(s.chars.isNotEmpty())
        // jedes Zeichen der gelernten Wörter ist gelernt
        for (id in first.wordIds) for (ch in repo.wordById[id]!!.hz) repo.charByC[ch.toString()]?.let { assertTrue(it.id in s.chars) }
        assertEquals(s.words.size, index.items(Mode.WORDS, s).size)
    }

    @Test fun eachCharIsIntroducedOnlyOnce() {
        val all = index.introduced.values.flatMap { it.chars.map { c -> c.id } }
        assertEquals(all.size, all.toSet().size)
    }

    @Test fun lessonContainsCharBlockWithinLimits() {
        val b = LessonBuilder(repo, course, Random(3))
        val lesson = course.lessons[1]
        val steps = b.lesson(lesson, Lang.DE)
        val intros = steps.filterIsInstance<Step.CharIntro>()
        assertTrue(intros.isNotEmpty())
        assertTrue(intros.size <= LearnedIndex.MAX_NEW_CHARS + LearnedIndex.MAX_NEW_RADICALS)
        assertTrue(steps.filterIsInstance<Step.CharWrite>().size <= LearnedIndex.MAX_WRITE_CHARS)
        // Überspringen eines Schreibschritts zählt nicht als Fehler
        val run = LessonRun(steps)
        while (!run.finished) { run.next() }
        assertEquals(100, run.accuracy)
        // Schlüssel für die Wiederholung enthalten Zeichen
        assertTrue(b.lessonKeys(lesson).any { it.startsWith("c:") })
    }

    @Test fun reviewBuildsCharQuestions() {
        val b = LessonBuilder(repo, course, Random(5))
        val c = index.introduced.values.first { it.chars.isNotEmpty() }.chars.first()
        val steps = b.review(listOf("c:${c.id}"), Lang.DE)
        assertEquals(1, steps.size)
        assertTrue(steps[0] is Step.Choice)
    }
}
