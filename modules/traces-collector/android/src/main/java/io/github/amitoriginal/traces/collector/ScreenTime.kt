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
  private const val SOURCE = "screen"
  /** Android forgets single events after some days, so every day that is over is written down once. */
  private const val DAYS_KEPT = 7
  /** An app that was opened in the evening can still be open after midnight, so the hours before a day are looked at, too. */
  private const val EVENING = 6 * 60 * 60 * 1000L
  /** Shorter looks at an app only fill the list. */
  private const val LEAST = 5_000L
  /** From one page of an app to its next one, it is gone for less than this. */
  private const val A_MOMENT = 2_000L
  private const val HOUR = 60 * 60

  fun isAllowed(context: Context): Boolean {
    val manager = context.getSystemService(AppOpsManager::class.java)
    @Suppress("DEPRECATION")
    return manager.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName) == AppOpsManager.MODE_ALLOWED
  }

  fun start(context: Context) {
    val often = PeriodicWorkRequestBuilder<ScreenTimeWorker>(12, TimeUnit.HOURS).build()
    WorkManager.getInstance(context).enqueueUniquePeriodicWork(SOURCE, ExistingPeriodicWorkPolicy.UPDATE, often)
  }

  @Synchronized
  fun stop(context: Context) {
    WorkManager.getInstance(context).cancelUniqueWork(SOURCE)
  }

  /** Writes a file for each of the last days that is over and has none yet. */
  @Synchronized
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
      // Someone can turn this off while the days are worked out.
      if (!Switches.isOn(context, SOURCE)) return
      // A day without any event is one that Android has forgotten, and not one without the phone.
      if (uses.isNotEmpty()) SavedFiles.write(context, textOf(uses, day, zone) { nameOf(context, it) }, name)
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
          // That an old page stopped is noted when the next page of the same app is long in front, so it says nothing.
          UsageEvents.Event.ACTIVITY_PAUSED -> Noted.Kind.HIDDEN
          UsageEvents.Event.SCREEN_NON_INTERACTIVE, UsageEvents.Event.DEVICE_SHUTDOWN -> Noted.Kind.DARK
          else -> continue
        }
        // The Home Screen is no app that anyone uses. It ends the one before, also when that one broke off and never said so.
        if (event.packageName != launcher || kind == Noted.Kind.DARK) add(Noted(event.packageName ?: "", event.timeStamp, kind))
        else if (kind == Noted.Kind.SHOWN) add(Noted("", event.timeStamp, Noted.Kind.DARK))
      }
    }
  }

  /** From what Android noted to the spans in which each app was in front. Only one is at a time. */
  fun usesIn(events: List<Noted>, end: Long): List<Use> {
    val uses = mutableListOf<Use>()
    var open: Noted? = null
    fun close(at: Long) {
      open?.let { uses += Use(it.app, it.at, at) }
      open = null
    }
    for (event in events.sortedBy { it.at }) {
      when (event.kind) {
        Noted.Kind.SHOWN -> if (open?.app != event.app) {
          close(event.at)
          val before = uses.lastOrNull()?.takeIf { it.app == event.app && event.at - it.to <= A_MOMENT }
          if (before != null) uses.removeAt(uses.lastIndex)
          open = event.copy(at = before?.from ?: event.at)
        }
        Noted.Kind.HIDDEN -> if (open?.app == event.app) close(event.at)
        Noted.Kind.DARK -> close(event.at)
      }
    }
    close(end)
    return uses.filter { it.to - it.from >= LEAST }
  }

  /**
   * As the shortcut on an iPhone writes it: the hours of the day, each with its apps. They are those of the clock, so when it is changed in
   * spring, one of them is missing, and in autumn one comes twice. An hour takes no more than 60 minutes of an app, because more looks like a
   * mistake to the reader.
   */
  fun textOf(uses: List<Use>, day: LocalDate, zone: ZoneId, nameOf: (String) -> String): String = buildString {
    fun clock(hour: Int) = (if (hour < 24) day.atTime(hour, 0) else day.plusDays(1).atStartOfDay()).atZone(zone).toInstant().toEpochMilli()
    for (hour in 0..23) {
      val (from, to) = clock(hour) to clock(hour + 1)
      val seconds = uses.groupBy({ it.app }, { maxOf(0L, minOf(it.to, to) - maxOf(it.from, from)) / 1000 }).mapValues { minOf(it.value.sum(), HOUR.toLong()) }.filterValues { it > 0 }
      if (seconds.isEmpty()) continue
      append("hour $hour\n")
      for ((app, total) in seconds.entries.sortedByDescending { it.value }) append("${nameOf(app)} (${total / 60}m ${total % 60}s)\n")
    }
  }

  private fun nameOf(context: Context, app: String) = runCatching {
    context.packageManager.getApplicationLabel(context.packageManager.getApplicationInfo(app, 0)).toString().replace(Regex("[()\\n]"), " ").trim()
  }.getOrDefault(app)
}

class ScreenTimeWorker(context: Context, parameters: WorkerParameters) : CoroutineWorker(context, parameters) {
  override suspend fun doWork(): Result {
    runCatching { ScreenTime.save(applicationContext) }
    return Result.success()
  }
}
