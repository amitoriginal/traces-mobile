package io.github.amitoriginal.traces.collector

import android.Manifest
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.interfaces.permissions.PermissionsStatus
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import java.io.File
import java.time.Instant
import kotlin.coroutines.resume

class TracesCollectorModule : Module() {
  private val context: Context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  private lateinit var stepsQuestion: AppContextActivityResultLauncher<String, Unit>

  /**
   * Shows Android's own question and waits until it is answered. Gives false when Android no longer shows it. What counts is the first
   * permission. A rough position can be allowed while the exact one was refused for good.
   */
  private suspend fun question(vararg permissions: String): Boolean = suspendCancellableCoroutine { answer ->
    val manager = appContext.permissions ?: return@suspendCancellableCoroutine answer.resume(false)
    manager.askForPermissions({ given -> answer.resume(given[permissions[0]]?.let { it.status == PermissionsStatus.GRANTED || it.canAskAgain } ?: false) }, *permissions)
  }

  private fun open(intent: Intent) = context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  private fun openSettings() = open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}")))

  override fun definition() = ModuleDefinition {
    Name("TracesCollector")
    Events("change")
    Constant("folder") { Uri.fromFile(SavedFiles.folder(context)).toString() }
    // Nothing of this app is in Android's backup, see `allowBackup` in app.json.
    Constant("storage") { File(context.filesDir, "Storage").apply { mkdirs() }.path }

    RegisterActivityContracts { stepsQuestion = registerForActivityResult(AskForSteps()) }

    // `partly`: places only while the app is open, or only some of the photos. `rough`: places are off by kilometers.
    AsyncFunction("access") Coroutine { source: String ->
      when (source) {
        "places" -> if (!Places.mayWhileOpen(context)) "unasked" else if (!Places.isExact(context)) "rough" else if (Places.mayAlways(context)) "granted" else "partly"
        "photos" -> Photos.access(context)
        "steps" -> Steps.access(context)
        "screen" -> if (ScreenTime.isAllowed(context)) "granted" else "unasked"
        else -> "unavailable"
      }
    }

    AsyncFunction("ask") Coroutine { source: String ->
      when (source) {
        // Android asks in two steps: first for the time while the app is open, and only then for always.
        "places" -> when {
          !Places.isExact(context) -> if (!question(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) openSettings()
          Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && !Places.mayAlways(context) -> if (!question(Manifest.permission.ACCESS_BACKGROUND_LOCATION)) openSettings()
        }
        // Whoever picks single photos counts for Android as someone who refused all of them.
        "photos" -> if (!question(*Photos.permissions) && Photos.access(context) == "unasked") openSettings()
        "steps" -> when {
          !Steps.isAvailable(context) -> Unit
          // Since Android 14, health data is asked for like everything else. Health Connect's own question never comes back from there.
          Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE -> if (!question(*Steps.wanted.toTypedArray())) open(Steps.settings(context))
          else -> stepsQuestion.launch("")
        }
        // There is no question for this one, only a list of apps in the settings of the phone.
        "screen" -> open(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
      }
    }

    Function("isOn") { source: String -> Switches.isOn(context, source) }
    // What runs while the app is closed begins and ends with its switch.
    AsyncFunction("turn") { source: String, on: Boolean ->
      Switches.turn(context, source, on)
      when (source) {
        "places" -> if (on) Places.start(context) else Places.stop(context)
        "screen" -> if (on) ScreenTime.start(context) else ScreenTime.stop(context)
      }
    }

    AsyncFunction("savePlaceNow") Coroutine { -> Places.saveNow(context) }

    AsyncFunction("readSteps") Coroutine { from: Double, to: Double -> Steps.read(context, Instant.ofEpochMilli(from.toLong()), Instant.ofEpochMilli(to.toLong())) }
    AsyncFunction("readPhotos") Coroutine { since: Double -> withContext(Dispatchers.IO) { Photos.read(context, since.toLong()) } }

    // Writes the days that are over, as the work in the background does. The app reads them with the other files.
    AsyncFunction("saveScreenTime") Coroutine { -> withContext(Dispatchers.IO) { ScreenTime.save(context) } }
  }
}
