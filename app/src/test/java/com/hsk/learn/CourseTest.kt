package com.hsk.learn

import com.hsk.learn.data.Course
import com.hsk.learn.data.Lang
import com.hsk.learn.data.Repository
import com.hsk.learn.logic.LessonBuilder
import com.hsk.learn.logic.LessonRun
import com.hsk.learn.logic.OrderCheck
import com.hsk.learn.logic.SpeechMatch
import com.hsk.learn.logic.Srs
import com.hsk.learn.logic.Step
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import kotlin.random.Random

class CourseTest {

    private val assets = File("src/main/assets")
    private val repo by lazy {
        Repository.fromJson(File(assets, "words.json").readText(), File(assets, "chars.json").readText(), File(assets, "radicals.json").readText())
    }
    private val course by lazy { Course.fromJson(File(assets, "course.json").readText()) }

    @Test fun courseStructure() {
        assertEquals(18, course.chapters.size)
        assertEquals(72, course.lessons.size)
        assertEquals(65, course.grammar.size)
        // alle HSK-1/2-Wörter werden in einer Lektion eingeführt
        val introduced = course.lessons.flatMap { it.wordIds }.toSet()
        val missing = repo.words.filter { it.hsk <= 2 && it.id !in introduced }.map { it.hz }
        assertTrue("fehlend: $missing", missing.isEmpty())
        // jede Grammatik-Einheit kommt in einer Lektion vor
        val used = course.lessons.flatMap { it.grammarIds }.toSet()
        assertTrue(course.grammar.all { it.id in used })
        // keine kaputten Pinyin-Ausnahmen ({…}) in Namen oder Sätzen
        val allToks = course.lessons.flatMap { l -> l.dialog.flatMap { (it.sentence.toks + listOfNotNull(it.name)) } } +
            course.grammar.flatMap { g -> g.examples.flatMap { it.toks } }
        assertTrue(allToks.filter { '{' in it.hz || '}' in it.hz || '{' in it.py }.toString(), allToks.none { '{' in it.hz || '}' in it.hz || '{' in it.py })
        // Satzzeilen haben Pinyin
        course.lessons.flatMap { l -> l.dialog.flatMap { it.sentence.words } }.forEach {
            assertTrue("kein Pinyin für ${it.hz}", it.py.isNotBlank() || it.hz.none { c -> c.code in 0x3400..0x9FFF })
        }
    }

    @Test fun everyLessonBuildsValidSteps() {
        val b = LessonBuilder(repo, course, Random(3))
        for (l in course.lessons) {
            val steps = b.lesson(l, Lang.DE)
            assertTrue("${l.id} zu kurz: ${steps.size}", steps.size >= 10)
            assertTrue(steps.any { it is Step.Dialog })
            steps.forEach { st ->
                when (st) {
                    is Step.Gap -> {
                        assertEquals(4, st.options.toSet().size)
                        assertEquals(st.sentence.toks[st.sentence.focus].hz, st.options[st.correct])
                    }
                    is Step.Order -> assertEquals(st.sentence.words.map { it.hz }.sorted(), st.pieces.sorted())
                    is Step.Comprehension -> assertTrue(st.correct in st.options.indices)
                    is Step.Listen -> assertEquals(st.sentence.de, st.options[st.correct])
                    else -> {}
                }
            }
        }
    }

    @Test fun grammarPracticeForAllUnits() {
        val b = LessonBuilder(repo, course, Random(4))
        course.grammar.forEach { g ->
            val steps = b.grammarPractice(g)
            assertTrue("${g.id}: ${steps.size} Schritte", steps.count { it.scored } >= 7)
        }
    }

    @Test fun orderCheckAllowsTimeWordSwap() {
        val sol = listOf("我", "明天", "在", "家", "看", "书")
        assertTrue(OrderCheck.isCorrect(sol, sol))
        assertTrue(OrderCheck.isCorrect(listOf("明天", "我", "在", "家", "看", "书"), sol))
        assertFalse(OrderCheck.isCorrect(listOf("我", "在", "家", "明天", "看", "书"), sol))
    }

    @Test fun runRepeatsWrongOnce() {
        val b = LessonBuilder(repo, course, Random(5))
        val steps = b.lesson(course.lessons.first(), Lang.DE)
        val run = LessonRun(steps)
        val n = steps.size
        var wrongs = 0
        while (!run.finished) {
            val st = run.current!!
            if (st.scored) {
                val bad = wrongs < 2 && run.index < n
                if (bad) wrongs++
                run.answer(!bad)
            }
            run.next()
        }
        assertEquals(n + 2, run.queue.size)
        assertTrue(run.accuracy < 100)
    }

    @Test fun srsIntervals() {
        val today = 20000L
        var item = Srs.learned("w:1", today)
        assertEquals(today + 1, item.due)
        item = Srs.answer(item, true, today + 1)
        assertEquals(2, item.box)
        assertEquals(today + 1 + 3, item.due)
        item = Srs.answer(item, false, today + 4)
        assertEquals(1, item.box)
        assertEquals(listOf("w:1"), Srs.due(listOf(item), today + 5).map { it.key })
    }

    @Test fun speechMatchToleratesHomophones() {
        val read: (Char) -> String? = { repo.plainReading(it) }
        assertTrue(SpeechMatch.score("你好", "你好", read) >= 0.99f)
        // 他/她 klingen gleich
        assertTrue(SpeechMatch.score("她是老师", "他是老师", read) >= SpeechMatch.GOOD)
        assertTrue(SpeechMatch.score("我是学生", "今天下雨", read) < 0.5f)
    }
}
