package com.hsk.learn

import com.hsk.learn.logic.SrsItem
import com.hsk.learn.logic.Stamped
import com.hsk.learn.logic.SyncDoc
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SyncTest {

    @Test fun setsAreUnited() {
        val a = SyncDoc(passed = mapOf("w_l" to setOf("HSK1:1")), lessons = setOf("K01-1"), grammar = setOf("G1-01"))
        val b = SyncDoc(passed = mapOf("w_l" to setOf("HSK1:2"), "t_l" to setOf("HSK1:1")), lessons = setOf("K01-2"))
        val m = SyncDoc.merge(a, b)
        assertEquals(setOf("HSK1:1", "HSK1:2"), m.passed["w_l"])
        assertEquals(setOf("HSK1:1"), m.passed["t_l"])
        assertEquals(setOf("K01-1", "K01-2"), m.lessons)
        assertEquals(setOf("G1-01"), m.grammar)
    }

    @Test fun newerErrorsAndMarathonWin() {
        val a = SyncDoc(errors = mapOf("w_l" to Stamped(10, setOf(1, 2))), marathon = mapOf("w_l" to Stamped(5, "old")))
        val b = SyncDoc(errors = mapOf("w_l" to Stamped(20, setOf(2))), marathon = mapOf("w_l" to Stamped(30, null)))
        val m = SyncDoc.merge(a, b)
        assertEquals(setOf(2), m.errors["w_l"]!!.v)
        assertNull(m.marathon["w_l"]!!.v)            // zurückgesetzt gewinnt, weil neuer
        assertEquals(m, SyncDoc.merge(b, a))        // Reihenfolge egal
    }

    @Test fun srsPerKeyNewestWins() {
        val a = SyncDoc(srs = mapOf("w:1" to SrsItem("w:1", 3, 100, 10), "w:2" to SrsItem("w:2", 1, 50, 5)))
        val b = SyncDoc(srs = mapOf("w:1" to SrsItem("w:1", 1, 20, 40), "w:3" to SrsItem("w:3", 2, 70, 1)))
        val m = SyncDoc.merge(a, b)
        assertEquals(1, m.srs["w:1"]!!.box)
        assertEquals(setOf("w:1", "w:2", "w:3"), m.srs.keys)
    }

    @Test fun mapRoundTrip() {
        val d = SyncDoc(
            passed = mapOf("w_l" to setOf("HSK1:1")), lessons = setOf("K01-1"), grammar = setOf("G1-01"),
            errors = mapOf("z_d" to Stamped(7, setOf(200001, 200002))),
            marathon = mapOf("w_l" to Stamped(9, """{"stages":["HSK1"]}""")),
            srs = mapOf("g:G1-01" to SrsItem("g:G1-01", 2, 20000, 3)),
        )
        assertEquals(d, SyncDoc.fromMap(d.toMap()))
    }

    /** So kommt ein Dokument aus Firestore, wenn die Web-App es geschrieben hat (Zahlen als Double). */
    @Test fun readsDocumentWrittenByWebApp() {
        val raw: Map<String, Any?> = mapOf(
            "v" to 1,
            "passed" to mapOf("w_l" to listOf("HSK1:1", "HSK1:2")),
            "lessons" to listOf("K01-1"),
            "grammar" to emptyList<String>(),
            "errors" to mapOf("w_l" to mapOf("t" to 1.7e12, "ids" to listOf(3.0, 4.0))),
            "marathon" to mapOf("t_l" to mapOf("t" to 1700000000000L, "s" to null)),
            "srs" to listOf("w:5|2|20500|1700000000123", "w:6|1|20400"),
        )
        val d = SyncDoc.fromMap(raw)
        assertEquals(setOf("HSK1:1", "HSK1:2"), d.passed["w_l"])
        assertEquals(setOf(3, 4), d.errors["w_l"]!!.v)
        assertEquals(1_700_000_000_000L, d.errors["w_l"]!!.t)
        assertNull(d.marathon["t_l"]!!.v)
        assertEquals(SrsItem("w:5", 2, 20500, 1_700_000_000_123), d.srs["w:5"])
        assertEquals(0L, d.srs["w:6"]!!.t)           // altes Format ohne Zeitstempel
    }

    @Test fun missingDocumentIsEmpty() {
        assertEquals(SyncDoc(), SyncDoc.fromMap(null))
    }
}
