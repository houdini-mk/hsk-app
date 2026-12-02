package com.hsk.learn.logic

/** Wert mit Zeitstempel (Millisekunden); bei Konflikten gewinnt der neuere. */
data class Stamped<T>(val t: Long, val v: T)

/**
 * Fortschritt in dem Format, das Web-App und Android-App über Firestore austauschen.
 * Einstellungen (Sprache, Design, Pinyin …) gehören nicht dazu – die gelten je Gerät.
 *
 * - passed, lessons, grammar: Mengen, Zusammenführung = Vereinigung
 * - errors, marathon: je Platz der neueste Stand (marathon: null = zurückgesetzt, JSON-Text sonst)
 * - srs: je Schlüssel der neueste Eintrag
 */
data class SyncDoc(
    val passed: Map<String, Set<String>> = emptyMap(),
    val lessons: Set<String> = emptySet(),
    val grammar: Set<String> = emptySet(),
    val errors: Map<String, Stamped<Set<Int>>> = emptyMap(),
    val marathon: Map<String, Stamped<String?>> = emptyMap(),
    val srs: Map<String, SrsItem> = emptyMap(),
) {
    companion object {
        fun merge(a: SyncDoc, b: SyncDoc): SyncDoc = SyncDoc(
            passed = (a.passed.keys + b.passed.keys).associateWith { (a.passed[it].orEmpty() + b.passed[it].orEmpty()) },
            lessons = a.lessons + b.lessons,
            grammar = a.grammar + b.grammar,
            errors = newer(a.errors, b.errors),
            marathon = newer(a.marathon, b.marathon),
            srs = (a.srs.keys + b.srs.keys).associateWith { k ->
                val x = a.srs[k]; val y = b.srs[k]
                when { x == null -> y!!; y == null -> x; y.t > x.t -> y; else -> x }
            },
        )

        private fun <T> newer(a: Map<String, Stamped<T>>, b: Map<String, Stamped<T>>): Map<String, Stamped<T>> =
            (a.keys + b.keys).associateWith { k ->
                val x = a[k]; val y = b[k]
                when { x == null -> y!!; y == null -> x; y.t > x.t -> y; else -> x }
            }

        // ---- Firestore-Darstellung (Zahlen kommen als Long oder Double zurück)

        private fun num(x: Any?): Long = (x as? Number)?.toLong() ?: 0L

        @Suppress("UNCHECKED_CAST")
        fun fromMap(m: Map<String, Any?>?): SyncDoc {
            if (m == null) return SyncDoc()
            fun strings(x: Any?): Set<String> = (x as? List<*>)?.mapNotNull { it?.toString() }?.toSet().orEmpty()
            val passed = (m["passed"] as? Map<String, Any?>).orEmpty().mapValues { strings(it.value) }
            val errors = (m["errors"] as? Map<String, Any?>).orEmpty().mapNotNull { (k, v) ->
                val e = v as? Map<String, Any?> ?: return@mapNotNull null
                k to Stamped(num(e["t"]), (e["ids"] as? List<*>).orEmpty().mapNotNull { (it as? Number)?.toInt() }.toSet())
            }.toMap()
            val marathon = (m["marathon"] as? Map<String, Any?>).orEmpty().mapNotNull { (k, v) ->
                val e = v as? Map<String, Any?> ?: return@mapNotNull null
                k to Stamped(num(e["t"]), e["s"] as? String)
            }.toMap()
            val srs = (m["srs"] as? List<*>).orEmpty().mapNotNull { SrsItem.decode(it?.toString().orEmpty()) }.associateBy { it.key }
            return SyncDoc(passed, strings(m["lessons"]), strings(m["grammar"]), errors, marathon, srs)
        }

        /** Gleicher Inhalt wie [fromMap] ihn liest; leere Mengen werden weggelassen. */
        fun normalized(d: SyncDoc): SyncDoc = d.copy(passed = d.passed.filterValues { it.isNotEmpty() })
    }

    fun toMap(): Map<String, Any?> = mapOf(
        "v" to 1,
        "passed" to passed.filterValues { it.isNotEmpty() }.mapValues { it.value.toList() },
        "lessons" to lessons.toList(),
        "grammar" to grammar.toList(),
        "errors" to errors.mapValues { mapOf("t" to it.value.t, "ids" to it.value.v.toList()) },
        "marathon" to marathon.mapValues { mapOf("t" to it.value.t, "s" to it.value.v) },
        "srs" to srs.values.map { it.encode() },
    )
}
