package io.github.amitoriginal.traces.collector

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.os.Process
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.io.File
import java.time.LocalDate
import java.time.ZoneId
import java.util.concurrent.TimeUnit

/** A time span in which an app was in front, in milliseconds. */
internal data class Use(val app: String, val from: Long, val to: Long)

/** Something Android noted: an app came to the front or left it, or the screen went dark. */
internal data class Noted(val app: String, val at: Long, val kind: Kind) { enum class Kind { SHOWN, HIDDEN, DARK } }

internal object ScreenTime {
  private const val WORK = "screen time"
  /** Android forgets single events after some days, so every day that is over is written down once. */
  private const val DAYS_KEPT = 7
  /** An app that was opened in the evening can still be open after midnight, so the hours before a day are looked at, too. */
  private const val EVENING = 6 * 60 * 60 * 1000L
  /** Shorter looks at an app only fill the list. */
  private const val LEAST = 5_000L

  fun isAllowed(context: Context): Boolean {
    val manager = context.getSystemService(AppOpsManager::class.java)
    @Suppress("DEPRECATION")
    return manager.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName) == AppOpsManager.MODE_ALLOWED
  }

  fun start(context: Context) {
    val often = PeriodicWorkRequestBuilder<ScreenTimeWorker>(12, TimeUnit.HOURS).build()
    WorkManager.getInstance(context).enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.KEEP, often)
  }

  /** Writes a file for each of the last days that is over and has none yet. */
  fun save(context: Context) {
    if (!isAllowed(context)) return
    val zone = ZoneId.systemDefault()
    val today = LocalDate.now(zone)
    for (ago in DAYS_KEPT downTo 1) {
      val day = today.minusDays(ago.toLong())
      val name = "screentime-$day.txt"
      if (File(SavedFiles.folder(context), name).exists()) continue
      val (from, to) = day.atStartOfDay(zone).toInstant().toEpochMilli() to day.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()
      val uses = usesIn(eventsIn(context, from - EVENING, to), to).filter { it.to > from }
      // A day without any event is one that Android has forgotten, and not one without the phone.
      if (uses.isNotEmpty()) SavedFiles.write(context, textOf(uses, from) { nameOf(context, it) }, name)
    }
  }

  private fun eventsIn(context: Context, from: Long, to: Long): List<Noted> {
    val events = context.getSystemService(UsageStatsManager::class.java).queryEvents(from, to)
    val event = UsageEvents.Event()
    val launcher = context.packageManager.resolveActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), 0)?.activityInfo?.packageName
    return buildList {
      while (events.getNextEvent(event)) {
        val kind = when (event.eventType) {
          UsageEvents.Event.ACTIVITY_RESUMED -> Noted.Kind.SHOWN
          UsageEvents.Event.ACTIVITY_PAUSED, UsageEvents.Event.ACTIVITY_STOPPED -> Noted.Kind.HIDDEN
          UsageEvents.Event.SCREEN_NON_INTERACTIVE, UsageEvents.Event.DEVICE_SHUTDOWN -> Noted.Kind.DARK
          else -> continue
        }
        // The Home Screen is no app that anyone uses.
        if (kind == Noted.Kind.DARK || event.packageName != launcher) add(Noted(event.packageName ?: "", event.timeStamp, kind))
      }
    }
  }

  /** From what Android noted to the spans in which each app was in front. Only one is at a time. */
  fun usesIn(events: List<Noted>, end: Long): List<Use> {
    val uses = mutableListOf<Use>()
    var open: Noted? = null
    fun close(at: Long) {
      open?.let { if (at - it.at >= LEAST) uses += Use(it.app, it.at, at) }
      open = null
    }
    for (event in events.sortedBy { it.at }) {
      when (event.kind) {
        Noted.Kind.SHOWN -> if (open?.app != event.app) { close(event.at); open = event }
        Noted.Kind.HIDDEN -> if (open?.app == event.app) close(event.at)
        Noted.Kind.DARK -> close(event.at)
      }
    }
    close(end)
    return uses
  }

  /** As the shortcut on an iPhone writes it: the hours of the day, each with its apps. */
  fun textOf(uses: List<Use>, midnight: Long, nameOf: (String) -> String): String = buildString {
    for (hour in 0..23) {
      val (from, to) = midnight + hour * HOUR to midnight + (hour + 1) * HOUR
      val seconds = uses.groupBy({ it.app }, { maxOf(0L, minOf(it.to, to) - maxOf(it.from, from)) / 1000 }).mapValues { it.value.sum() }.filterValues { it > 0 }
      if (seconds.isEmpty()) continue
      append("hour $hour\n")
      for ((app, total) in seconds.entries.sortedByDescending { it.value }) append("${nameOf(app)} (${total / 60}m ${total % 60}s)\n")
    }
  }

  private fun nameOf(context: Context, app: String) = runCatching {
    context.packageManager.getApplicationLabel(context.packageManager.getApplicationInfo(app, 0)).toString().replace(Regex("[()\\n]"), " ").trim()
  }.getOrDefault(app)

  private const val HOUR = 60 * 60 * 1000L
}

class ScreenTimeWorker(context: Context, parameters: WorkerParameters) : CoroutineWorker(context, parameters) {
  override suspend fun doWork(): Result {
    runCatching { ScreenTime.save(applicationContext) }
    return Result.success()
  }
}
