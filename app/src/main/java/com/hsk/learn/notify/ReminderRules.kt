package com.hsk.learn.notify

import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.temporal.ChronoUnit

/** Wann erinnert wird und mit welchem Text. Ohne Android-Abhängigkeiten, damit testbar. */
object ReminderRules {

    const val PAUSE_AFTER_DAYS = 7L

    data class Settings(
        val enabled: Boolean = false,
        val time: String = "19:00",
        /** Datum (JJJJ-MM-TT), wenn heute schon gelernt wurde, sonst leer. */
        val learnedToday: String = "",
        val lastLearned: String = "",
        val due: Int = 0,
        val topic: String = "",
        val minutes: Int = 15,
    )

    private fun date(s: String): LocalDate? = runCatching { LocalDate.parse(s) }.getOrNull()

    /** Höchstens eine Meldung am Tag, nicht nach dem Lernen, nach 7 Tagen Pause Ruhe. */
    fun shouldNotify(s: Settings, today: LocalDate, enabledSince: String, lastNotified: String): Boolean {
        if (!s.enabled) return false
        val day = today.toString()
        if (s.learnedToday == day || s.lastLearned == day || lastNotified == day) return false
        // Maßgeblich ist das spätere Datum: letzter Lerntag oder Einschalten der Erinnerung
        val since = listOfNotNull(date(s.lastLearned), date(enabledSince)).maxOrNull() ?: today
        return ChronoUnit.DAYS.between(since, today) <= PAUSE_AFTER_DAYS
    }

    fun nextTrigger(now: LocalDateTime, time: String): LocalDateTime {
        val t = runCatching { LocalTime.parse(time) }.getOrDefault(LocalTime.of(19, 0))
        val today = now.toLocalDate().atTime(t)
        return if (today.isAfter(now)) today else today.plusDays(1)
    }

    fun text(s: Settings, today: LocalDate): Pair<String, String> {
        val due = if (s.due == 1) "1 Karte wartet" else "${s.due} Karten warten"
        val texts = listOf(
            "你好!" to "${s.minutes} Minuten Chinesisch? Heute geht es weiter mit „${s.topic}“.",
            "Zeit für die Töne" to "Kurz hinhören hält dein Ohr in Form.",
            "加油 – weiter so!" to "Ein kleiner Schritt in „${s.topic}“ reicht für heute.",
            "Dein Chinesisch wartet" to "Wiederhole jetzt, bevor du es vergisst.",
            "Ein Zeichen mehr?" to "Heute lernen dauert etwa ${s.minutes} Minuten.",
            "学习时间 – Lernzeit" to "Mach es dir bequem und leg los.",
            "Dranbleiben lohnt sich" to "Täglich ein bisschen wirkt mehr als selten viel.",
            "Hör mal rein" to "Ein paar Hörfragen und neue Wörter warten auf dich.",
            "Kurze Pause?" to "Nutze sie für „${s.topic}“.",
            "慢慢来 – Schritt für Schritt" to "Kein Druck: Auch fünf Minuten zählen.",
            "Wie war das nochmal?" to "Hol dir die Wörter von gestern zurück.",
            "今天 – heute" to "Dein Tagestraining ist bereit.",
        )
        val (title, body) = texts[Math.floorMod(today.toEpochDay(), texts.size.toLong()).toInt()]
        return title to if (s.due > 0) "$due. $body" else body
    }
}
