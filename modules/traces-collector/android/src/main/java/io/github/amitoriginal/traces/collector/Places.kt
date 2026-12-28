package io.github.amitoriginal.traces.collector

import android.Manifest
import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.location.LocationRequest
import android.os.Build
import android.os.CancellationSignal
import android.os.SystemClock
import android.util.Log
import androidx.core.content.ContextCompat
import androidx.core.content.IntentCompat
import androidx.core.content.edit
import androidx.core.location.LocationManagerCompat
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.withTimeoutOrNull
import java.time.Instant
import java.time.ZoneId
import java.util.Locale
import java.util.concurrent.TimeUnit

/**
 * Writes down where the phone was. Android has nothing that reports a visit without Google's own services. So Android is asked to tell
 * Traces every now and then where the phone is, also while the app is closed. Work that repeats looks after that and asks by itself when
 * nothing was told. Neither is enough alone: an app that is rarely opened gets only three turns a day for such work, and what Android was
 * asked to tell is forgotten with every restart of the phone.
 */
internal object Places {
  private const val SOURCE = "places"
  private const val STAY = "stay"
  /** From when on positions count, and when places were turned off the last time. */
  private const val FROM = "from"
  private const val STOPPED = "stopped"
  /** How often Android is asked to tell, in milliseconds. In the background it makes half an hour of it for every app. */
  private const val OFTEN = 15 * 60 * 1000L
  /** So long after the last position, Android should have told the next one. */
  private const val OVERDUE = 40 * 60 * 1000L
  /** After so long without any position, satellites are worth their battery. Phones without Google's services may have nothing else. */
  private const val LONG_SILENT = 2 * 60 * 60 * 1000L
  /** How long a phone may look for its position. */
  private const val PATIENCE = 20_000L
  /** A position of this age is still where the phone is. */
  private const val FRESH = 2 * 60 * 1000L
  /** Exact enough, in meters, to stop looking for a better one. */
  private const val EXACT = 100f
  /** So far ahead, a time is not of now, but of a clock that was set wrong. */
  private const val WRONG_CLOCK = 10 * 60 * 1000L

  private fun notes(context: Context) = context.getSharedPreferences(SOURCE, Context.MODE_PRIVATE)
  private fun has(context: Context, permission: String) = ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

  private fun isOn(context: Context) = Switches.isOn(context, SOURCE)
  fun mayWhileOpen(context: Context) = has(context, Manifest.permission.ACCESS_FINE_LOCATION) || has(context, Manifest.permission.ACCESS_COARSE_LOCATION)
  /** Someone can tell an app only roughly where they are. Then it is off by kilometers, and no place can be known from it. */
  fun isExact(context: Context) = has(context, Manifest.permission.ACCESS_FINE_LOCATION)
  fun mayAlways(context: Context) = mayWhileOpen(context) && (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || has(context, Manifest.permission.ACCESS_BACKGROUND_LOCATION))

  @Synchronized
  fun start(context: Context) {
    val store = notes(context)
    // Android can still know where the phone was before. That was not to be saved, or it was deleted a moment ago. Whoever only allows more now
    // has places on already.
    if (!store.contains(FROM)) store.edit(commit = true) { putLong(FROM, maxOf(System.currentTimeMillis() - FRESH, store.getLong(STOPPED, 0))) }
    val often = PeriodicWorkRequestBuilder<PlacesWorker>(15, TimeUnit.MINUTES).build()
    WorkManager.getInstance(context).enqueueUniquePeriodicWork(SOURCE, ExistingPeriodicWorkPolicy.UPDATE, often)
    keepTelling(context)
  }

  @Synchronized
  fun stop(context: Context) {
    WorkManager.getInstance(context).cancelUniqueWork(SOURCE)
    managerOf(context)?.removeUpdates(told(context))
    // What comes next is a new beginning, and nobody was at the last place all the time in between.
    notes(context).edit(commit = true) {
      clear()
      putLong(STOPPED, System.currentTimeMillis())
    }
  }

  /** Asks Android to tell where the phone is, from now on. Asked again, it goes on as before. */
  @SuppressLint("MissingPermission")
  fun keepTelling(context: Context) {
    if (!isOn(context) || !isExact(context) || !mayAlways(context)) return
    val manager = managerOf(context) ?: return
    // Satellites alone would have to be searched for every time, which costs too much battery. The work that repeats asks them now and then.
    // One that is switched off at the moment counts, too. Android tells once it is on again.
    val source = known(manager).firstOrNull { it != LocationManager.GPS_PROVIDER } ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      // Without a word about it, Android 12 only looks as roughly as it can, which is off by kilometers.
      val request = LocationRequest.Builder(OFTEN).setMinUpdateIntervalMillis(OFTEN).setQuality(LocationRequest.QUALITY_BALANCED_POWER_ACCURACY).build()
      manager.requestLocationUpdates(source, request, told(context))
    } else {
      manager.requestLocationUpdates(source, OFTEN, 0f, told(context))
    }
  }

  /** Asks where the phone is now and writes it down. While the app is open, satellites may help. */
  suspend fun saveNow(context: Context) {
    if (!isOn(context) || !isExact(context)) return
    locate(context, withSatellites = true)?.let { note(context, it) }
    keepTelling(context)
  }

  /** What the work in the background does: it makes sure that Android tells, and asks when it didn't. */
  suspend fun lookAfter(context: Context) {
    if (!isOn(context) || !isExact(context) || !mayAlways(context)) return
    keepTelling(context)
    val last = read(context)?.last ?: 0L
    val silent = System.currentTimeMillis() - last
    if (silent in 0..OVERDUE) return
    locate(context, withSatellites = silent !in 0..LONG_SILENT)?.let { note(context, it) }
  }

  /** Writes down what a position says. One after the other, because Android can tell one while the app asks for another. */
  @Synchronized
  fun note(context: Context, here: Location) {
    // Someone can have turned this off while the phone was still looking.
    if (!isOn(context) || here.accuracy > Stays.TOO_ROUGH) return
    val clock = System.currentTimeMillis()
    if (!counts(context, here)) return
    val now = Seen(here.latitude, here.longitude, clock - ageOf(here), ZoneId.systemDefault())
    // After a clock that was ahead was set right, nothing would be new until that day came.
    val before = read(context)?.takeIf { it.last <= clock + WRONG_CLOCK }
    if (before != null && now.at < before.last + 1000) return
    val (lines, stay) = Stays.next(before, now, here.accuracy) { a, b -> FloatArray(1).also { Location.distanceBetween(a.lat, a.lon, b.lat, b.lon, it) }[0].toDouble() }
    for (line in lines) {
      val moment = SavedFiles.textOf(Instant.ofEpochMilli(line.at), line.zone)
      SavedFiles.add(context, String.format(Locale.ROOT, "%s | %.5f | %.5f", moment, line.lat, line.lon), "places-${moment.take(7)}.txt")
    }
    val written = stay?.written ?: return
    notes(context).edit(commit = true) { putString(STAY, "${written.lat} ${written.lon} ${written.at} ${written.zone.id} ${stay.last} ${stay.zone.id}") }
  }

  /** Whether a position is from the time since places were turned on. A clock that was ahead then says nothing. */
  private fun counts(context: Context, here: Location): Boolean {
    val clock = System.currentTimeMillis()
    val from = notes(context).getLong(FROM, 0)
    return from > clock || clock - ageOf(here) >= from
  }

  private fun read(context: Context): Stay? {
    val parts = notes(context).getString(STAY, null)?.split(" ") ?: return null
    return runCatching { Stay(Seen(parts[0].toDouble(), parts[1].toDouble(), parts[2].toLong(), ZoneId.of(parts[3])), parts[4].toLong(), ZoneId.of(parts[5])) }.getOrNull()
  }

  private fun managerOf(context: Context) = context.getSystemService(LocationManager::class.java)

  /** What this phone can ask for a position, the best first. */
  private fun known(manager: LocationManager) = buildList {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) add(LocationManager.FUSED_PROVIDER)
    add(LocationManager.NETWORK_PROVIDER)
    add(LocationManager.GPS_PROVIDER)
  }.filter { LocationManagerCompat.hasProvider(manager, it) }

  private fun ageOf(here: Location) = maxOf(0L, (SystemClock.elapsedRealtimeNanos() - here.elapsedRealtimeNanos) / 1_000_000)

  /**
   * The best position that Android can give now. All sources are asked at once, because one that finds nothing would use up the time of
   * the others. In the background, Android finds a new one only every half hour and says nothing until then. So the newest one that it
   * knows has to do, and it is written down with its own time.
   */
  @SuppressLint("MissingPermission")
  private suspend fun locate(context: Context, withSatellites: Boolean): Location? {
    val manager = managerOf(context) ?: return null
    val all = known(manager).filter(manager::isProviderEnabled)
    val sources = if (withSatellites) all else all.filter { it != LocationManager.GPS_PROVIDER }.ifEmpty { all }
    fun last() = all.mapNotNull(manager::getLastKnownLocation).filter { it.accuracy <= Stays.TOO_ROUGH && counts(context, it) }
    last().filter { ageOf(it) < FRESH && it.accuracy <= EXACT }.minByOrNull { it.accuracy }?.let { return it }

    val answers = Channel<Location?>(Channel.UNLIMITED)
    // One for each, because a second one that is asked with the same signal takes it away from the first.
    val asking = sources.associateWith { CancellationSignal() }
    var best: Location? = null
    try {
      for ((source, enough) in asking) LocationManagerCompat.getCurrentLocation(manager, source, enough, ContextCompat.getMainExecutor(context)) { answers.trySend(it) }
      withTimeoutOrNull(PATIENCE) {
        for (asked in sources) {
          val answer = answers.receive() ?: continue
          if (answer.accuracy < (best?.accuracy ?: Float.MAX_VALUE)) best = answer
          if (answer.accuracy <= EXACT) break
        }
      }
    } finally {
      asking.values.forEach(CancellationSignal::cancel)
    }
    return best?.takeIf { it.accuracy <= Stays.TOO_ROUGH } ?: last().minByOrNull(::ageOf)
  }

  /** The way back into this app, on which Android tells where the phone is. Android has to put the position in, so it may be changed. */
  private fun told(context: Context): PendingIntent = PendingIntent.getBroadcast(
    context, 0, Intent(context, PlacesReceiver::class.java),
    PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0),
  )
}

/** Android tells here where the phone is, and that it was started again or that the app was renewed. Both make it forget to tell. */
class PlacesReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    try {
      when (intent.action) {
        Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> Places.keepTelling(context)
        // It also tells when positions are switched off. Asking again then would only bring the same answer, over and over.
        else -> IntentCompat.getParcelableExtra(intent, LocationManager.KEY_LOCATION_CHANGED, Location::class.java)?.let { Places.note(context, it) }
      }
    } catch (error: Exception) {
      // The next one comes anyway, and an app that stops here would show a message about it.
      Log.w("Traces", "A place could not be written down", error)
    }
  }
}

class PlacesWorker(context: Context, parameters: WorkerParameters) : CoroutineWorker(context, parameters) {
  override suspend fun doWork(): Result {
    // Failing would only make Android ask again sooner, and the next time comes anyway.
    runCatching { Places.lookAfter(applicationContext) }.onFailure { Log.w("Traces", "A look for places failed", it) }
    return Result.success()
  }
}
