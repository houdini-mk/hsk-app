package com.hsk.learn.data

import android.content.Context
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.first

/** Speicher der früheren, nativen App. Er wird nur noch gelesen, nie verändert oder gelöscht. */
private val Context.legacyStore by preferencesDataStore(name = "hsk_progress")

object LegacyProgress {

    private val SLOTS = listOf("w", "t", "z", "r", "s").flatMap { listOf("${it}_l", "${it}_d") }

    suspend fun read(context: Context): Map<String, Any?> =
        toDoc(context.legacyStore.data.first().asMap().mapKeys { it.key.name })

    /** Dasselbe Format, das Web-App und frühere App über Firestore ausgetauscht haben. */
    fun toDoc(p: Map<String, Any?>): Map<String, Any?> {
        fun strings(key: String): List<String> = (p[key] as? Set<*>)?.mapNotNull { it?.toString() }?.sorted().orEmpty()
        val passed = SLOTS.associateWith { strings("passed_$it") }.filterValues { it.isNotEmpty() }
        val errors = SLOTS.mapNotNull { slot ->
            val t = p["errors_t_$slot"] as? Long
            val ids = strings("errors_$slot").mapNotNull { it.toIntOrNull() }
            if (t == null && ids.isEmpty()) null else slot to mapOf("t" to (t ?: 0L), "ids" to ids)
        }.toMap()
        val marathon = SLOTS.mapNotNull { slot ->
            val t = p["marathon_t_$slot"] as? Long
            val state = p["marathon_$slot"] as? String
            if (t == null && state == null) null else slot to mapOf("t" to (t ?: 0L), "s" to state)
        }.toMap()
        return mapOf(
            "v" to 1,
            "passed" to passed,
            "lessons" to strings("course_lessons_done"),
            "grammar" to strings("course_grammar_done"),
            "errors" to errors,
            "marathon" to marathon,
            "srs" to strings("course_srs"),
        )
    }
}
