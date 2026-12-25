package io.github.amitoriginal.traces.collector

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.os.CancellationSignal
import androidx.core.content.ContextCompat
import androidx.core.content.edit
import androidx.core.location.LocationManagerCompat
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import java.time.Instant
import java.util.Locale
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume

/**
 * Writes down where the phone was. Android has nothing that reports a visit without Google's own services, so the phone is asked
 * for its position every quarter of an hour. Asleep in a drawer it answers less often, which does no harm there.
 */
internal object Places {
  private const val WORK = "places"
  private const val ON = "places are saved"
  /** How long a phone may look for its position. */
  private const val PATIENCE = 25_000L
  /** A position of this age, in milliseconds, is still where the phone is. */
  private const val FRESH = 2 * 60 * 1000L

  private fun notes(context: Context) = context.getSharedPreferences("places", Context.MODE_PRIVATE)
  private fun has(context: Context, permission: String) = ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

  fun isOn(context: Context) = notes(context).getBoolean(ON, false)
  fun mayWhileOpen(context: Context) = has(context, Manifest.permission.ACCESS_FINE_LOCATION) || has(context, Manifest.permission.ACCESS_COARSE_LOCATION)
  /** Someone can tell an app only roughly where they are. Then it is off by kilometers, and no place can be known from it. */
  fun isExact(context: Context) = has(context, Manifest.permission.ACCESS_FINE_LOCATION)
  fun mayAlways(context: Context) = mayWhileOpen(context) && (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || has(context, Manifest.permission.ACCESS_BACKGROUND_LOCATION))

  fun start(context: Context) {
    notes(context).edit { putBoolean(ON, true) }
    val often = PeriodicWorkRequestBuilder<PlacesWorker>(15, TimeUnit.MINUTES).build()
    WorkManager.getInstance(context).enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.KEEP, often)
  }

  fun stop(context: Context) {
    // What comes next is a new beginning, and nobody was at the last place all the time in between.
    notes(context).edit { clear() }
    WorkManager.getInstance(context).cancelUniqueWork(WORK)
  }

  /** Looks where the phone is, and writes down what that tells. */
  suspend fun saveNow(context: Context) {
    if (!isOn(context) || !isExact(context)) return
    val here = withTimeoutOrNull(PATIENCE) { locate(context) } ?: return
    if (here.accuracy <= Stays.TOO_ROUGH) note(context, Seen(here.latitude, here.longitude, here.time), here.accuracy)
  }

  @Synchronized
  private fun note(context: Context, now: Seen, accuracy: Float) {
    val before = read(context)
    if (before != null && now.at <= before.last) return
    val (lines, stay) = Stays.next(before, now, accuracy) { a, b -> FloatArray(1).also { Location.distanceBetween(a.lat, a.lon, b.lat, b.lon, it) }[0].toDouble() }
    for (line in lines) {
      val moment = SavedFiles.textOf(Instant.ofEpochMilli(line.at))
      SavedFiles.add(context, String.format(Locale.ROOT, "%s | %.5f | %.5f", moment, line.lat, line.lon), "places-${moment.take(7)}.txt")
    }
    notes(context).edit { putString("stay", "${stay.written.lat} ${stay.written.lon} ${stay.written.at} ${stay.last}") }
  }

  private fun read(context: Context): Stay? {
    val parts = notes(context).getString("stay", null)?.split(" ") ?: return null
    return runCatching { Stay(Seen(parts[0].toDouble(), parts[1].toDouble(), parts[2].toLong()), parts[3].toLong()) }.getOrNull()
  }

  @SuppressLint("MissingPermission")
  private suspend fun locate(context: Context): Location? {
    val manager = context.getSystemService(LocationManager::class.java) ?: return null
    val sources = buildList {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) add(LocationManager.FUSED_PROVIDER)
      add(LocationManager.NETWORK_PROVIDER)
      add(LocationManager.GPS_PROVIDER)
    }.filter { LocationManagerCompat.hasProvider(manager, it) && manager.isProviderEnabled(it) }
    sources.mapNotNull(manager::getLastKnownLocation).filter { System.currentTimeMillis() - it.time < FRESH }.minByOrNull { it.accuracy }?.let { return it }
    for (source in sources) {
      val found = suspendCancellableCoroutine { answer ->
        val stop = CancellationSignal()
        answer.invokeOnCancellation { stop.cancel() }
        LocationManagerCompat.getCurrentLocation(manager, source, stop, ContextCompat.getMainExecutor(context)) { if (answer.isActive) answer.resume(it) }
      }
      if (found != null) return found
    }
    return null
  }
}

class PlacesWorker(context: Context, parameters: WorkerParameters) : CoroutineWorker(context, parameters) {
  override suspend fun doWork(): Result {
    if (Places.mayAlways(applicationContext)) Places.saveNow(applicationContext)
    // Failing would only make Android ask again sooner, and the next time comes anyway.
    return Result.success()
  }
}
