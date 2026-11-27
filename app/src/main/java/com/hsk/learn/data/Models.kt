package com.hsk.learn.data

import kotlinx.serialization.Serializable

/** Sprache der Oberfläche und der Übersetzungen. */
enum class Lang(val code: String, val flag: String, val title: String) {
    DE("de", "🇩🇪", "Deutsch"),
    EN("en", "🇬🇧", "English");

    companion object {
        fun of(code: String?): Lang = entries.firstOrNull { it.code == code } ?: DE
    }
}

/**
 * Lernmodi. Jeder Modus hat eigene Level und eigenen Fortschritt.
 * [language] = Bereich „Sprache“ (gesprochenes Chinesisch), sonst Bereich „Schriftzeichen“.
 */
enum class Mode(val key: String, val language: Boolean, val hasMarathon: Boolean) {
    WORDS("w", true, true),
    TONES("t", true, true),
    CHARS("z", false, true),
    RADICALS("r", false, false),
    WRITE("s", false, false),
}

/** Gemeinsame Sicht auf alles, was abgefragt wird: Wort, Zeichen oder Baustein. */
sealed interface Item {
    val id: Int
    val stage: String
    val level: Int
    /** Was in Schriftzeichen angezeigt wird. */
    val hz: String
    /** Pinyin zur Anzeige. */
    val pinyin: String
    /** Langzeichen, falls abweichend. */
    val trad: String
    fun meaning(lang: Lang): String
}

@Serializable
data class Word(
    override val id: Int,
    override val hz: String,
    val tr: String = "",
    val py: String,
    val syl: List<String> = emptyList(),
    val pos: String = "",
    val posEn: String = "",
    val pg: String = "other",
    val hsk: Int,
    val en: String = "",
    val de: String = "",
    override val stage: String = "",
    override val level: Int = 0,
) : Item {
    override val pinyin: String get() = py
    override val trad: String get() = tr
    override fun meaning(lang: Lang): String = (if (lang == Lang.DE) de else en).ifBlank { en.ifBlank { de } }
    fun posText(lang: Lang): String = if (lang == Lang.DE) pos else posEn
}

@Serializable
data class Hanzi(
    override val id: Int,
    val c: String,
    val py: List<String> = emptyList(),
    val en: String = "",
    val de: String = "",
    /** Radikal laut Make Me a Hanzi. */
    val rad: String = "",
    /** Zerlegung als Ideographic Description Sequence, z. B. "⿰女子". */
    val dec: String = "",
    /** Herkunftshinweis (englisch). */
    val ety: String = "",
    /** Anzahl der Striche. */
    val n: Int = 0,
    val hsk: Int,
    val freq: Int = 0,
    /** IDs von Beispielwörtern. */
    val ex: List<Int> = emptyList(),
    /** IDs ähnlich aussehender Zeichen (für Ablenker). */
    val sim: List<Int> = emptyList(),
    override val stage: String = "",
    override val level: Int = 0,
) : Item {
    override val hz: String get() = c
    override val pinyin: String get() = py.joinToString(" / ")
    override val trad: String get() = ""
    override fun meaning(lang: Lang): String = (if (lang == Lang.DE) de else en).ifBlank { en.ifBlank { de } }

    /** Bausteine aus der Zerlegung (ohne Strukturzeichen ⿰⿱… und ohne „？“). */
    val components: List<String>
        get() = dec.codePoints().toArray().map { String(Character.toChars(it)) }
            .filter { it.isNotBlank() && it !in IDS_CHARS && it != "？" }
}

private val IDS_CHARS = setOf("⿰", "⿱", "⿲", "⿳", "⿴", "⿵", "⿶", "⿷", "⿸", "⿹", "⿺", "⿻")

@Serializable
data class Radical(
    val r: String,
    val de: String = "",
    val en: String = "",
    val name: String = "",
    val count: Int = 0,
    val chars: List<Int> = emptyList(),
    override val id: Int = 0,
    override val stage: String = RADICAL_STAGE,
    override val level: Int = 0,
) : Item {
    override val hz: String get() = r
    override val pinyin: String get() = name
    override val trad: String get() = ""
    override fun meaning(lang: Lang): String = (if (lang == Lang.DE) de else en).ifBlank { de }
}

const val RADICAL_STAGE = "R"
val HSK_LEVELS = (1..6).toList()

/** Stufen eines Modus: Wörter/Töne = "HSK1"…, Zeichen/Schreiben = "Z1"…, Bausteine = "R". */
fun stagesOf(mode: Mode): List<String> = when (mode) {
    Mode.WORDS, Mode.TONES -> HSK_LEVELS.map { "HSK$it" }
    Mode.CHARS, Mode.WRITE -> HSK_LEVELS.map { "Z$it" }
    Mode.RADICALS -> listOf(RADICAL_STAGE)
}

/** HSK-Stufe aus dem Stufennamen ("HSK3" / "Z3" → 3), 0 für Bausteine. */
fun hskOf(stage: String): Int = stage.filter { it.isDigit() }.toIntOrNull() ?: 0

/** Ziffer der Stufe für die Anzeige. */
fun stageLabel(stage: String): String = if (stage == RADICAL_STAGE) "" else "HSK ${hskOf(stage)}"

fun levelKey(stage: String, level: Int) = "$stage:$level"
