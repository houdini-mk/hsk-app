package com.hsk.learn.logic

/**
 * Wiederholung mit wachsenden Abständen (Leitner-System).
 * Schlüssel: "w:<Wort-ID>" für Vokabeln, "g:<Grammatik-ID>" für Grammatik.
 */
data class SrsItem(val key: String, val box: Int, val due: Long, val t: Long = 0) {
    /** t = Zeitpunkt der letzten Änderung (Millisekunden) für den Abgleich zwischen Geräten. */
    fun encode() = "$key|$box|$due|$t"

    companion object {
        fun decode(s: String): SrsItem? {
            val p = s.split("|")
            if (p.size !in 3..4) return null
            return SrsItem(p[0], p[1].toIntOrNull() ?: return null, p[2].toLongOrNull() ?: return null, p.getOrNull(3)?.toLongOrNull() ?: 0L)
        }
    }
}

object Srs {
    /** Abstand in Tagen je Stufe (Stufe 0 = heute nochmal). */
    val INTERVALS = intArrayOf(0, 1, 3, 7, 14, 30, 60, 120)
    const val MAX_BOX = 7
    const val SESSION_SIZE = 20

    /** Neu gelernt: morgen zum ersten Mal wiederholen. */
    fun learned(key: String, today: Long) = SrsItem(key, 1, today + INTERVALS[1])

    fun answer(item: SrsItem, correct: Boolean, today: Long): SrsItem =
        if (correct) {
            val box = (item.box + 1).coerceAtMost(MAX_BOX)
            SrsItem(item.key, box, today + INTERVALS[box])
        } else SrsItem(item.key, 1, today + INTERVALS[1])

    fun due(items: Collection<SrsItem>, today: Long): List<SrsItem> =
        items.filter { it.due <= today }.sortedWith(compareBy({ it.due }, { it.box }))
}
