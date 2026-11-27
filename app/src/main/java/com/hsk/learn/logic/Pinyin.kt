package com.hsk.learn.logic

import kotlin.random.Random

/** Hilfsfunktionen für Pinyin mit Tonzeichen. */
object Pinyin {

    private val MARKS: Map<Char, Pair<Char, Int>> = buildMap {
        fun put(base: Char, marked: String) = marked.forEachIndexed { i, c -> put(c, base to i + 1) }
        put('a', "āáǎà"); put('e', "ēéěè"); put('i', "īíǐì"); put('o', "ōóǒò")
        put('u', "ūúǔù"); put('ü', "ǖǘǚǜ")
        put('A', "ĀÁǍÀ"); put('E', "ĒÉĚÈ"); put('O', "ŌÓǑÒ")
    }

    private val MARKED: Map<Char, String> = mapOf(
        'a' to "āáǎà", 'e' to "ēéěè", 'i' to "īíǐì", 'o' to "ōóǒò", 'u' to "ūúǔù", 'ü' to "ǖǘǚǜ",
        'A' to "ĀÁǍÀ", 'E' to "ĒÉĚÈ", 'O' to "ŌÓǑÒ",
    )

    /** "nǐ" → ("ni", 3); neutraler Ton = 5. */
    fun split(syllable: String): Pair<String, Int> {
        var tone = 5
        val base = StringBuilder()
        for (c in syllable) {
            val m = MARKS[c]
            if (m != null) { base.append(m.first); tone = m.second } else base.append(c)
        }
        return base.toString() to tone
    }

    fun toneOf(syllable: String): Int = split(syllable).second

    /** Setzt das Tonzeichen nach den Standardregeln (a/e zuerst, dann o in "ou", sonst letzter Vokal). */
    fun mark(base: String, tone: Int): String {
        if (tone !in 1..4) return base
        val lower = base.lowercase()
        val idx = when {
            'a' in lower -> lower.indexOf('a')
            'e' in lower -> lower.indexOf('e')
            "ou" in lower -> lower.indexOf('o')
            else -> lower.indexOfLast { it in "aeiouü" }
        }
        if (idx < 0) return base
        val c = base[idx]
        val marked = MARKED[c] ?: MARKED[c.lowercaseChar()] ?: return base
        return base.substring(0, idx) + marked[tone - 1] + base.substring(idx + 1)
    }

    /** Silbe mit Vokal, die überhaupt einen Ton tragen kann (nicht das Erhua-"r"). */
    fun canCarryTone(syllable: String): Boolean = split(syllable).first.lowercase().any { it in "aeiouü" }

    /** Zusammengesetztes Wort aus Silben, Erhua-"r" wird angehängt. */
    fun join(syllables: List<String>): String = syllables.joinToString("")

    /**
     * [count] Varianten mit anderen Tönen (für Ton-Fragen). Jede Variante unterscheidet sich
     * in mindestens einer Silbe vom Original und von den anderen Varianten.
     */
    fun toneVariants(syllables: List<String>, count: Int, rnd: Random): List<String> {
        val original = join(syllables)
        val toneable = syllables.indices.filter { canCarryTone(syllables[it]) }
        if (toneable.isEmpty()) return emptyList()
        val result = LinkedHashSet<String>()
        var guard = 0
        while (result.size < count && guard++ < 200) {
            val changed = syllables.toMutableList()
            // 1 Silbe ändern, bei längeren Wörtern manchmal 2
            val howMany = if (toneable.size >= 2 && rnd.nextInt(3) == 0) 2 else 1
            for (i in toneable.shuffled(rnd).take(howMany)) {
                val (base, tone) = split(changed[i])
                val options = (1..4).filter { it != tone }
                changed[i] = mark(base, options.random(rnd))
            }
            val v = join(changed)
            if (v != original) result += v
        }
        return result.toList()
    }
}
