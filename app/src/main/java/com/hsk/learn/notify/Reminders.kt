package com.hsk.learn.notify

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.hsk.learn.MainActivity
import com.hsk.learn.R
import com.hsk.learn.sync.Json
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId

/** Tägliche Erinnerung: Einstellung merken, Wecker stellen, Meldung zeigen. */
object Reminders {

    private const val CHANNEL = "lernen"
    private const val NOTIFICATION_ID = 1

    private fun prefs(context: Context): SharedPreferences = context.getSharedPreferences("reminder", Context.MODE_PRIVATE)

    fun update(context: Context, json: String) {
        val o = runCatching { Json.readObject(json) }.getOrNull() ?: return
        val p = prefs(context)
        val enabled = o["enabled"] == true
        val edit = p.edit()
        if (enabled && !p.getBoolean("enabled", false)) edit.putString("enabledSince", LocalDate.now().toString())
        edit.putBoolean("enabled", enabled)
            .putString("time", o["time"] as? String ?: "19:00")
            .putString("learnedToday", o["learnedToday"] as? String ?: "")
            .putString("lastLearned", o["lastLearned"] as? String ?: "")
            .putInt("due", (o["due"] as? Number)?.toInt() ?: 0)
            .putString("topic", o["topic"] as? String ?: "")
            .putInt("minutes", (o["minutes"] as? Number)?.toInt() ?: 15)
            .apply()
        schedule(context)
    }

    private fun settings(p: SharedPreferences) = ReminderRules.Settings(
        enabled = p.getBoolean("enabled", false),
        time = p.getString("time", "19:00")!!,
        learnedToday = p.getString("learnedToday", "")!!,
        lastLearned = p.getString("lastLearned", "")!!,
        due = p.getInt("due", 0),
        topic = p.getString("topic", "")!!,
        minutes = p.getInt("minutes", 15),
    )

    /** Nächsten Wecker stellen bzw. entfernen. Ungenauer Wecker: keine Sonderberechtigung nötig. */
    fun schedule(context: Context) {
        val alarm = context.getSystemService(AlarmManager::class.java) ?: return
        val intent = PendingIntent.getBroadcast(
            context, 0, Intent(context, ReminderReceiver::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        alarm.cancel(intent)
        val s = settings(prefs(context))
        if (!s.enabled) return
        val at = ReminderRules.nextTrigger(LocalDateTime.now(), s.time).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
        alarm.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
    }

    fun allowed(context: Context): Boolean =
        (Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) &&
            NotificationManagerCompat.from(context).areNotificationsEnabled()

    @SuppressLint("MissingPermission")
    fun fire(context: Context) {
        val p = prefs(context)
        val s = settings(p)
        val today = LocalDate.now()
        if (ReminderRules.shouldNotify(s, today, p.getString("enabledSince", "")!!, p.getString("lastNotified", "")!!) && allowed(context)) {
            val manager = context.getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(NotificationChannel(CHANNEL, "Lern-Erinnerung", NotificationManager.IMPORTANCE_DEFAULT))
            val open = PendingIntent.getActivity(
                context, 0, Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            val (title, body) = ReminderRules.text(s, today)
            NotificationManagerCompat.from(context).notify(
                NOTIFICATION_ID,
                NotificationCompat.Builder(context, CHANNEL)
                    .setSmallIcon(R.drawable.ic_notification)
                    .setContentTitle(title)
                    .setContentText(body)
                    .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                    .setContentIntent(open)
                    .setAutoCancel(true)
                    .build(),
            )
            p.edit().putString("lastNotified", today.toString()).apply()
        }
        schedule(context)
    }

    fun cancelNotification(context: Context) = NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
}

class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = Reminders.fire(context)
}

/** Nach Neustart, Update oder Zeitumstellung den Wecker neu stellen. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = Reminders.schedule(context)
}
