package com.hsk.learn

import com.hsk.learn.data.Hanzi
import com.hsk.learn.data.Lang
import com.hsk.learn.data.Mode
import com.hsk.learn.data.Repository
import com.hsk.learn.data.Word
import com.hsk.learn.data.stagesOf
import com.hsk.learn.logic.CharStrokes
import com.hsk.learn.logic.LearningSession
import com.hsk.learn.logic.MarathonEngine
import com.hsk.learn.logic.Pinyin
import com.hsk.learn.logic.Pt
import com.hsk.learn.logic.QType
import com.hsk.learn.logic.QuestionFactory
import com.hsk.learn.logic.SessionStatus
import com.hsk.learn.logic.StrokeMatcher
import com.hsk.learn.logic.StrokeResult
import com.hsk.learn.logic.WriteSession
import com.hsk.learn.logic.typesFor
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import kotlin.random.Random

class LogicTest {

    private val assets = File("src/main/assets")
    private val repo: Repository by lazy {
        Repository.fromJson(
            File(assets, "words.json").readText(), File(assets, "chars.json").readText(), File(assets, "radicals.json").readText(),
        )
    }

    private fun strokesOf(c: String) = CharStrokes.parse(File(assets, "strokes/%x.json".format(c.codePointAt(0))).readText())

    // ---------- Daten ----------

    @Test fun dataComplete() {
        assertEquals(5400, repo.words.size)
        assertEquals(listOf(300, 200, 500, 1000, 1600, 1800), (1..6).map { l -> repo.words.count { it.hsk == l } })
        assertTrue(repo.words.all { it.de.isNotBlank() })
        assertTrue(repo.chars.size > 1800)
        assertTrue(repo.chars.all { it.de.isNotBlank() })
        assertTrue(repo.radicals.size > 100)
        // jedes Zeichen hat Strichdaten
        repo.chars.forEach { assertTrue("Strichdaten fehlen: ${it.c}", File(assets, "strokes/%x.json".format(it.c.codePointAt(0))).exists()) }
    }

    @Test fun levelsHave20AndChain() {
        for (mode in Mode.entries) {
            for (st in stagesOf(mode)) {
                val n = repo.levelCount(mode, st)
                assertTrue("$mode $st ohne Level", n > 0)
                for (l in 1 until n) assertEquals(Repository.LEVEL_SIZE, repo.levelItems(mode, st, l).size)
            }
            // Kette über alle Level ohne Lücke
            var cur: Pair<String, Int>? = stagesOf(mode).first() to 1
            var count = 0
            while (cur != null) { count++; cur = repo.nextLevel(mode, cur.first, cur.second) }
            assertEquals(stagesOf(mode).sumOf { repo.levelCount(mode, it) }, count)
        }
    }

    @Test fun reviewPoolOnlyEarlier() {
        val pool = repo.reviewPool(Mode.WORDS, "HSK2", 3)
        val level = repo.levelItems(Mode.WORDS, "HSK2", 3).map { it.id }.toSet()
        assertTrue(pool.none { it.id in level })
        assertEquals(300 + 40, pool.size)
    }

    // ---------- Fragen ----------

    @Test fun questionsAreValid() {
        val f = QuestionFactory(repo)
        val rnd = Random(1)
        for (mode in listOf(Mode.WORDS, Mode.TONES, Mode.CHARS, Mode.RADICALS)) for (dark in listOf(false, true)) {
            val types = typesFor(mode, dark)
            repo.itemsOf(mode).shuffled(rnd).take(400).forEach { item ->
                for (t in types) for (lang in Lang.entries) {
                    val q = f.build(item, t, rnd, lang)
                    assertEquals("$mode $t ${item.hz}", 4, q.options.size)
                    assertTrue(q.correctIndex in 0..3)
                    val texts = q.options.map { it.text.trim().lowercase() }
                    assertEquals("doppelte Antworten bei ${item.hz} $t: $texts", 4, texts.toSet().size)
                }
            }
        }
    }

    @Test fun noSynonymDistractors() {
        val f = QuestionFactory(repo)
        val rnd = Random(11)
        val w = repo.words.first { it.hz == "那儿" }
        repeat(50) {
            val q = f.build(w, QType.MEANING_TO_HZ, rnd, Lang.DE)
            assertFalse("Synonym als Ablenker: ${q.options}", q.options.any { it.text == "那里" })
        }
    }

    @Test fun similarCharsAreUsedAsDistractors() {
        val f = QuestionFactory(repo)
        val c = repo.charByC["人"]!!
        val q = f.build(c, QType.MEANING_TO_HZ, Random(3), Lang.DE)
        val sims = c.sim.mapNotNull { repo.charById[it]?.c }.toSet()
        assertTrue("keine ähnlichen Zeichen unter ${q.options}", q.options.any { it.text in sims })
    }

    @Test fun toneVariants() {
        assertEquals("ni" to 3, Pinyin.split("nǐ"))
        assertEquals("hǎo", Pinyin.mark("hao", 3))
        assertEquals("guō", Pinyin.mark("guo", 1))
        assertEquals("liù", Pinyin.mark("liu", 4))
        val v = Pinyin.toneVariants(listOf("bà", "ba"), 3, Random(5))
        assertEquals(3, v.size)
        assertTrue(v.none { it == "bàba" })
        v.forEach { assertTrue(it.length == 4) }
    }

    @Test fun tonesWordsHaveSyllablesPerChar() {
        val w = repo.wordById.values.first { it.hz == "朋友" }
        assertEquals(listOf("péng", "you"), w.syl)
    }

    // ---------- Lernsitzung ----------

    @Test fun learningSessionRules() {
        val f = QuestionFactory(repo)
        val rnd = Random(7)
        val items = repo.levelItems(Mode.WORDS, "HSK1", 2)
        val s = LearningSession(items, repo.reviewPool(Mode.WORDS, "HSK1", 2), listOf(QType.HZ_TO_MEANING), { i, t -> f.build(i, t, rnd, Lang.DE) }, rnd)
        assertEquals(25, s.total)
        // 1. Fehler → +5
        s.answer((s.current.correctIndex + 1) % 4); s.next()
        assertEquals(30, s.total)
        // Rest richtig
        while (s.status == SessionStatus.IN_PROGRESS) { s.answer(s.current.correctIndex); s.next() }
        assertEquals(SessionStatus.PASSED, s.status)
    }

    @Test fun learningSessionFailsAfterThree() {
        val f = QuestionFactory(repo)
        val rnd = Random(8)
        val items = repo.levelItems(Mode.CHARS, "Z1", 1)
        val s = LearningSession(items, emptyList(), listOf(QType.HZ_TO_MEANING, QType.MEANING_TO_HZ), { i, t -> f.build(i, t, rnd, Lang.DE) }, rnd)
        repeat(3) { s.answer((s.current.correctIndex + 1) % 4); s.next() }
        assertEquals(35, s.total) // 25 + 5 + 5, der 3. Fehler fügt nichts mehr hinzu
        while (s.status == SessionStatus.IN_PROGRESS) { s.answer(s.current.correctIndex); s.next() }
        assertEquals(SessionStatus.FAILED, s.status)
    }

    @Test fun marathonRepeatsWrong() {
        var st = MarathonEngine.start(listOf("HSK1"), listOf(1, 2, 3), Random(1))
        st = MarathonEngine.answer(st, false)
        st = MarathonEngine.answer(st, true)
        st = MarathonEngine.answer(st, true)
        assertEquals(2, st.round)
        assertEquals(1, st.order.size)
        st = MarathonEngine.answer(st, true)
        assertTrue(st.finished)
        assertEquals(1, st.firstRoundErrors)
    }

    // ---------- Schreiben ----------

    @Test fun strokeMatcherAcceptsMedianAndRejectsReverseAndWrongStroke() {
        val st = strokesOf("十")
        val horiz = st.medians[0]
        val vert = st.medians[1]
        assertTrue(StrokeMatcher.matches(horiz, horiz))
        // leicht verwackelt
        assertTrue(StrokeMatcher.matches(horiz.map { Pt(it.x + 25f, it.y - 20f) }, horiz))
        assertFalse("rückwärts darf nicht zählen", StrokeMatcher.matches(horiz.reversed(), horiz))
        assertFalse("falscher Strich", StrokeMatcher.matches(vert, horiz))
    }

    @Test fun strokesParsedForAllPathsAndInBox() {
        val st = strokesOf("汉")
        assertEquals(5, st.count)
        st.medians.flatten().forEach { assertTrue(it.x in -50f..1074f && it.y in -50f..1074f) }
        assertTrue(st.outlines.all { it.isNotEmpty() })
    }

    @Test fun writeSessionWholeCharacter() {
        val chars = listOf(repo.charByC["十"]!!, repo.charByC["人"]!!)
        val w = WriteSession(chars, fromMemory = false)
        for (c in chars) {
            val st = strokesOf(c.c)
            var res: StrokeResult? = null
            st.medians.forEach { res = w.onStroke(it, st) }
            assertEquals(StrokeResult.CHAR_DONE, res)
            assertFalse(w.currentWasWrong)
            w.next()
        }
        assertEquals(SessionStatus.PASSED, w.status)
    }

    @Test fun writeSessionWrongOrderCounts() {
        val c = repo.charByC["十"]!!
        val w = WriteSession(listOf(c), fromMemory = true)
        val st = strokesOf("十")
        repeat(3) { assertEquals(StrokeResult.WRONG, w.onStroke(st.medians[1], st)) } // falsche Reihenfolge
        assertTrue(w.showStrokeHint)
        st.medians.forEach { w.onStroke(it, st) }
        assertTrue(w.currentWasWrong)
    }

    @Test fun charComponents() {
        val hao: Hanzi = repo.charByC["好"]!!
        assertTrue(hao.components.containsAll(listOf("女", "子")))
        val w: Word = repo.words.first { it.hz == "好" }
        assertNotNull(w)
    }
}
