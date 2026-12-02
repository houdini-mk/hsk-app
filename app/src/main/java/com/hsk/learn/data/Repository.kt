package com.hsk.learn.data

import kotlinx.serialization.json.Json

/** Alle Lerninhalte und Indizes. Ohne Android-Abhängigkeiten, damit testbar. */
class Repository(
    val words: List<Word>,
    val chars: List<Hanzi>,
    radicalsRaw: List<Radical>,
) {
    /** Bausteine bekommen IDs und Level (20 pro Level, nach Häufigkeit). */
    val radicals: List<Radical> = radicalsRaw.mapIndexed { i, r ->
        r.copy(id = RADICAL_ID_BASE + i + 1, stage = RADICAL_STAGE, level = i / LEVEL_SIZE + 1)
    }

    val wordById: Map<Int, Word> = words.associateBy { it.id }
    val charById: Map<Int, Hanzi> = chars.associateBy { it.id }
    val charByC: Map<String, Hanzi> = chars.associateBy { it.c }
    val radicalById: Map<Int, Radical> = radicals.associateBy { it.id }
    val radicalByR: Map<String, Radical> = radicals.associateBy { it.r }

    /** Wort zu einer Schreibung (bei mehreren Bedeutungen die mit der niedrigsten Stufe). */
    val wordByHz: Map<String, Word> = words.groupBy { it.hz }.mapValues { (_, ws) -> ws.minWith(compareBy({ it.hsk }, { it.id })) }

    /** Lesung eines Zeichens ohne Ton (für den Vergleich bei der Spracherkennung). */
    fun plainReading(c: Char): String? = charByC[c.toString()]?.py?.firstOrNull()?.let { com.hsk.learn.logic.Pinyin.split(it).first }

    fun item(id: Int): Item? = wordById[id] ?: charById[id] ?: radicalById[id]

    /** Grundmenge eines Modus. */
    fun itemsOf(mode: Mode): List<Item> = when (mode) {
        Mode.WORDS -> words
        // Töne: nur Wörter mit sauber zerlegten Silben.
        Mode.TONES -> tonesWords
        Mode.CHARS, Mode.WRITE -> chars
        Mode.RADICALS -> radicals
    }

    private val tonesWords: List<Word> = words.filter { w -> w.syl.isNotEmpty() && w.syl.size == w.hz.count { it.code > 0x2E80 } }

    private val levelsCache = HashMap<Mode, Map<String, Map<Int, List<Item>>>>()

    private fun levels(mode: Mode): Map<String, Map<Int, List<Item>>> = levelsCache.getOrPut(mode) {
        if (mode == Mode.TONES) {
            // Eigene Level-Einteilung, weil einzelne Wörter fehlen können.
            tonesWords.groupBy { it.stage }.mapValues { (_, ws) ->
                ws.sortedBy { it.id }.chunked(LEVEL_SIZE).mapIndexed { i, l -> (i + 1) to l as List<Item> }.toMap()
            }
        } else {
            itemsOf(mode).groupBy { it.stage }.mapValues { (_, ws) ->
                ws.groupBy { it.level }.mapValues { e -> e.value.sortedBy { it.id } }
            }
        }
    }

    fun levelCount(mode: Mode, stage: String): Int = levels(mode)[stage]?.size ?: 0

    fun levelItems(mode: Mode, stage: String, level: Int): List<Item> = levels(mode)[stage]?.get(level).orEmpty()

    fun stageItems(mode: Mode, stage: String): List<Item> = levels(mode)[stage]?.values?.flatten().orEmpty()

    /** Pool zur Wiederholung: alle Einträge früherer Level desselben Modus. */
    fun reviewPool(mode: Mode, stage: String, level: Int): List<Item> {
        val stages = stagesOf(mode)
        val si = stages.indexOf(stage)
        val out = mutableListOf<Item>()
        for ((i, st) in stages.withIndex()) {
            if (i > si) break
            val n = levelCount(mode, st)
            for (l in 1..n) {
                if (i == si && l >= level) break
                out += levelItems(mode, st, l)
            }
        }
        return out
    }

    /** Nächstes Level (mit Wechsel in die nächste Stufe) oder null. */
    fun nextLevel(mode: Mode, stage: String, level: Int): Pair<String, Int>? {
        if (level < levelCount(mode, stage)) return stage to level + 1
        val stages = stagesOf(mode)
        val i = stages.indexOf(stage)
        return if (i in 0 until stages.lastIndex) stages[i + 1] to 1 else null
    }

    /** Wörter, in denen ein Zeichen vorkommt (für die Zeichen-Detailseite). */
    fun wordsWithChar(c: String, limit: Int = 8): List<Word> =
        words.asSequence().filter { c in it.hz }.sortedBy { it.hsk * 100000 + it.hz.length * 10000 + it.id }.take(limit).toList()

    companion object {
        const val LEVEL_SIZE = 20
        const val RADICAL_ID_BASE = 300000
        private val json = Json { ignoreUnknownKeys = true }

        fun fromJson(words: String, chars: String, radicals: String) = Repository(
            json.decodeFromString<List<Word>>(words).sortedBy { it.id },
            json.decodeFromString<List<Hanzi>>(chars).sortedBy { it.id },
            json.decodeFromString<List<Radical>>(radicals),
        )
    }
}
