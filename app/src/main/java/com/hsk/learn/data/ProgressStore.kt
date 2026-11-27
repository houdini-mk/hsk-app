package com.hsk.learn.data

import android.content.Context
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.core.stringSetPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.hsk.learn.logic.MarathonState
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.Json

private val Context.dataStore by preferencesDataStore(name = "hsk_progress")

/** Fortschritt getrennt nach Modus und Helligkeit (dunkel = schwerer, eigener Fortschritt). */
fun slot(mode: Mode, dark: Boolean): String = mode.key + if (dark) "_d" else "_l"

private val ALL_SLOTS: List<String> = Mode.entries.flatMap { listOf(slot(it, false), slot(it, true)) }

data class Progress(
    val lang: Lang = Lang.DE,
    val darkMode: Boolean = false,
    val darkIntroShown: Boolean = false,
    val showPinyin: Boolean = true,
    val showTrad: Boolean = true,
    private val passedBySlot: Map<String, Set<String>> = emptyMap(),
    private val marathonBySlot: Map<String, MarathonState> = emptyMap(),
    private val errorsBySlot: Map<String, Set<Int>> = emptyMap(),
) {
    fun passed(mode: Mode, dark: Boolean): Set<String> = passedBySlot[slot(mode, dark)].orEmpty()
    fun marathon(mode: Mode, dark: Boolean): MarathonState? = marathonBySlot[slot(mode, dark)]
    fun errors(mode: Mode, dark: Boolean): Set<Int> = errorsBySlot[slot(mode, dark)].orEmpty()
}

class ProgressStore(private val context: Context) {

    private val json = Json { ignoreUnknownKeys = true }

    private val DARK = booleanPreferencesKey("dark_mode")
    private val DARK_INTRO = booleanPreferencesKey("dark_intro_shown")
    private val LANG = stringPreferencesKey("lang")
    private val PINYIN = booleanPreferencesKey("show_pinyin")
    private val TRAD = booleanPreferencesKey("show_trad")

    private fun passedKey(s: String) = stringSetPreferencesKey("passed_$s")
    private fun marathonKey(s: String) = stringPreferencesKey("marathon_$s")
    private fun errorsKey(s: String) = stringSetPreferencesKey("errors_$s")

    private fun decode(s: String?): MarathonState? =
        s?.let { runCatching { json.decodeFromString<MarathonState>(it) }.getOrNull() }

    val progress: Flow<Progress> = context.dataStore.data.map { p: Preferences ->
        Progress(
            lang = Lang.of(p[LANG]),
            darkMode = p[DARK] ?: false,
            darkIntroShown = p[DARK_INTRO] ?: false,
            showPinyin = p[PINYIN] ?: true,
            showTrad = p[TRAD] ?: true,
            passedBySlot = ALL_SLOTS.associateWith { p[passedKey(it)].orEmpty() },
            marathonBySlot = ALL_SLOTS.mapNotNull { s -> decode(p[marathonKey(s)])?.let { s to it } }.toMap(),
            errorsBySlot = ALL_SLOTS.associateWith { s -> p[errorsKey(s)].orEmpty().mapNotNull { it.toIntOrNull() }.toSet() },
        )
    }

    suspend fun setDarkMode(dark: Boolean) { context.dataStore.edit { it[DARK] = dark } }
    suspend fun setDarkIntroShown() { context.dataStore.edit { it[DARK_INTRO] = true } }
    suspend fun setLang(lang: Lang) { context.dataStore.edit { it[LANG] = lang.code } }
    suspend fun setShowPinyin(v: Boolean) { context.dataStore.edit { it[PINYIN] = v } }
    suspend fun setShowTrad(v: Boolean) { context.dataStore.edit { it[TRAD] = v } }

    suspend fun markPassed(slot: String, key: String) {
        val k = passedKey(slot)
        context.dataStore.edit { it[k] = (it[k] ?: emptySet()) + key }
    }

    suspend fun saveMarathon(slot: String, state: MarathonState?) {
        val k = marathonKey(slot)
        context.dataStore.edit {
            if (state == null || state.finished) it.remove(k) else it[k] = json.encodeToString(MarathonState.serializer(), state)
        }
    }

    suspend fun addError(slot: String, id: Int) {
        val k = errorsKey(slot)
        context.dataStore.edit { it[k] = (it[k] ?: emptySet()) + id.toString() }
    }

    suspend fun removeError(slot: String, id: Int) {
        val k = errorsKey(slot)
        context.dataStore.edit { it[k] = (it[k] ?: emptySet()) - id.toString() }
    }
}
