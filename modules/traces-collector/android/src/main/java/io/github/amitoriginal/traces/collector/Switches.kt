package io.github.amitoriginal.traces.collector

import android.content.Context
import androidx.core.content.edit

/**
 * Which sources someone has turned on. They are kept here and not in the app's own storage, because what runs while the app is closed
 * looks here right before it writes anything. So nothing is written any more once a switch is off.
 */
internal object Switches {
  private fun notes(context: Context) = context.getSharedPreferences("switches", Context.MODE_PRIVATE)
  fun isOn(context: Context, source: String) = notes(context).getBoolean(source, false)
  fun turn(context: Context, source: String, on: Boolean) = notes(context).edit(commit = true) { putBoolean(source, on) }
}
