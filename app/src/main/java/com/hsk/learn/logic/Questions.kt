package com.hsk.learn.logic

import com.hsk.learn.data.Hanzi
import com.hsk.learn.data.Item
import com.hsk.learn.data.Lang
import com.hsk.learn.data.Mode
import com.hsk.learn.data.Radical
import com.hsk.learn.data.Repository
import com.hsk.learn.data.Word
import kotlin.random.Random

/** Fragetypen. Der Bildschirm entscheidet anhand des Typs, was angezeigt und vorgelesen wird. */
enum class QType {
    /** Zeichen sehen → Bedeutung wählen. */
    HZ_TO_MEANING,
    /** Bedeutung sehen → Zeichen wählen. */
    MEANING_TO_HZ,
    /** Nur hören → Bedeutung wählen. */
    AUDIO_TO_MEANING,
    /** Zeichen sehen und hören → richtige Pinyin-Schreibweise (Töne) wählen. */
    HZ_AUDIO_TO_PINYIN,
    /** Nur hören → richtige Pinyin-Schreibweise wählen. */
    AUDIO_TO_PINYIN,
    /** Einzelzeichen sehen → Lesung wählen. */
    HZ_TO_PINYIN;

    val audioOnly: Boolean get() = this == AUDIO_TO_MEANING || this == AUDIO_TO_PINYIN
    val autoSpeak: Boolean get() = audioOnly || this == HZ_AUDIO_TO_PINYIN
    /** Antwortmöglichkeiten sind Schriftzeichen. */
    val hanziOptions: Boolean get() = this == MEANING_TO_HZ
    val pinyinOptions: Boolean get() = this == HZ_AUDIO_TO_PINYIN || this == AUDIO_TO_PINYIN || this == HZ_TO_PINYIN
}

/** Welche Fragetypen ein Modus im hellen (einfacheren) und dunklen (schwereren) Modus nutzt. */
fun typesFor(mode: Mode, dark: Boolean): List<QType> = when (mode) {
    Mode.WORDS -> if (dark) listOf(QType.HZ_TO_MEANING, QType.MEANING_TO_HZ, QType.AUDIO_TO_MEANING) else listOf(QType.HZ_TO_MEANING)
    Mode.TONES -> if (dark) listOf(QType.AUDIO_TO_PINYIN) else listOf(QType.HZ_AUDIO_TO_PINYIN)
    Mode.CHARS -> if (dark) listOf(QType.HZ_TO_MEANING, QType.MEANING_TO_HZ, QType.HZ_TO_PINYIN) else listOf(QType.HZ_TO_MEANING)
    Mode.RADICALS -> if (dark) listOf(QType.HZ_TO_MEANING, QType.MEANING_TO_HZ) else listOf(QType.HZ_TO_MEANING)
    Mode.WRITE -> emptyList()
}

/** Eine Antwortmöglichkeit; [sub] ist Zusatztext (z. B. Pinyin unter Zeichen). */
data class Option(val text: String, val sub: String = "")

data class Question(
    val item: Item,
    val type: QType,
    val options: List<Option>,
    val correctIndex: Int,
)

/** Baut Fragen mit plausiblen falschen Antworten. */
class QuestionFactory(private val repo: Repository) {

    private val wordsByStagePg = repo.words.groupBy { it.stage to it.pg }
    private val wordsByPg = repo.words.groupBy { it.pg }
    private val wordsByLen = repo.words.groupBy { it.hz.length }
    private val charsByStage = repo.chars.groupBy { it.stage }

    fun build(item: Item, type: QType, rnd: Random, lang: Lang): Question = when (type) {
        QType.HZ_AUDIO_TO_PINYIN, QType.AUDIO_TO_PINYIN -> tonesQuestion(item as Word, type, rnd)
        QType.HZ_TO_PINYIN -> readingQuestion(item, rnd)
        // Bei Bausteinen keinen Zusatztext – „Variante von 水“ würde die Antwort verraten.
        QType.MEANING_TO_HZ -> pick(item, type, rnd, lang) { Option(it.hz, if (it is Radical) "" else it.pinyin) }
        QType.HZ_TO_MEANING, QType.AUDIO_TO_MEANING -> pick(item, type, rnd, lang) { Option(it.meaning(lang)) }
    }

    /** Kandidaten in absteigender Ähnlichkeit. */
    private fun tiers(item: Item, type: QType): List<List<Item>> = when (item) {
        is Word -> if (type == QType.MEANING_TO_HZ) listOf(
            wordsByLen[item.hz.length].orEmpty().filter { it.pg == item.pg && it.stage == item.stage },
            wordsByLen[item.hz.length].orEmpty().filter { it.pg == item.pg },
            wordsByLen[item.hz.length].orEmpty(),
            repo.words,
        ) else listOf(
            wordsByStagePg[item.stage to item.pg].orEmpty(),
            wordsByPg[item.pg].orEmpty(),
            repo.words,
        )
        // Ähnlich aussehende Zeichen zuerst – genau das trainiert das genaue Hinsehen.
        is Hanzi -> listOf(
            item.sim.mapNotNull { repo.charById[it] },
            charsByStage[item.stage].orEmpty(),
            repo.chars,
        )
        is Radical -> listOf(repo.radicals)
    }

    private fun pick(item: Item, type: QType, rnd: Random, lang: Lang, opt: (Item) -> Option): Question {
        val own = opt(item)
        val ownGlosses = glosses(item.meaning(lang))
        val used = mutableSetOf(norm(own.text))
        val picked = mutableListOf<Option>()
        for ((ti, tier) in tiers(item, type).withIndex()) {
            if (picked.size >= 3) break
            // Bei ähnlichen Zeichen höchstens 2 aus der „sim“-Liste, damit es fair bleibt.
            val limit = if (item is Hanzi && ti == 0) 2 else 3
            var fromTier = 0
            for (c in if (item is Hanzi && ti == 0) tier.take(5).shuffled(rnd) else tier.shuffled(rnd)) {
                if (picked.size >= 3 || fromTier >= limit) break
                if (c.id == item.id) continue
                val o = opt(c)
                val n = norm(o.text)
                if (n.isBlank() || n in used || clash(item, c)) continue
                // Synonyme ausschließen: sonst gäbe es zwei richtige Antworten (那里/那儿 = „dort“)
                if (glosses(c.meaning(lang)).any { it in ownGlosses }) continue
                used += n
                picked += o
                fromTier++
            }
        }
        val options = (picked + own).shuffled(rnd)
        return Question(item, type, options, options.indexOf(own))
    }

    /** Wörter mit gleicher Schreibung (Homographen) nie als Ablenker. */
    private fun clash(a: Item, b: Item): Boolean = a.hz == b.hz

    private fun tonesQuestion(w: Word, type: QType, rnd: Random): Question {
        val correct = Pinyin.join(w.syl)
        val variants = Pinyin.toneVariants(w.syl, 3, rnd).toMutableList()
        // Notfall (z. B. nur Erhua): Lesungen anderer Wörter gleicher Länge
        if (variants.size < 3) {
            for (o in wordsByLen[w.hz.length].orEmpty().shuffled(rnd)) {
                if (variants.size >= 3) break
                val p = Pinyin.join(o.syl)
                if (p.isNotBlank() && p != correct && p !in variants) variants += p
            }
        }
        val own = Option(correct)
        val options = (variants.take(3).map { Option(it) } + own).shuffled(rnd)
        return Question(w, type, options, options.indexOf(own))
    }

    private fun readingQuestion(item: Item, rnd: Random): Question {
        val c = item as? Hanzi
        val reading = c?.py?.firstOrNull() ?: item.pinyin
        val pool = mutableListOf<String>()
        pool += Pinyin.toneVariants(listOf(reading), 2, rnd)
        // dazu Lesungen ähnlich aussehender Zeichen (typische Verwechslung)
        c?.sim?.mapNotNull { repo.charById[it]?.py?.firstOrNull() }?.shuffled(rnd)?.forEach { if (pool.size < 3 && it != reading && it !in pool) pool += it }
        for (o in repo.chars.shuffled(rnd)) {
            if (pool.size >= 3) break
            val r = o.py.firstOrNull() ?: continue
            if (r != reading && r !in pool) pool += r
        }
        val own = Option(reading)
        val options = (pool.take(3).map { Option(it) } + own).shuffled(rnd)
        return Question(item, QType.HZ_TO_PINYIN, options, options.indexOf(own))
    }

    private fun norm(s: String) = s.trim().lowercase()

    /** Einzelbedeutungen einer Übersetzung ("Ort, Stelle; Platz" → {ort, stelle, platz}), ohne Klammerzusätze. */
    private fun glosses(s: String): Set<String> =
        s.replace(Regex("\\([^)]*\\)"), " ").split(',', ';', '/')
            .map { norm(it).trim('!', '?', '.', '…', ' ') }.filter { it.length > 1 }.toSet()
}
