package io.github.amitoriginal.traces.collector

import android.content.Context
import java.io.File
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit

/**
 * The plain files that Traces writes by itself, in the form that web/docs/files.md describes, so the app reads them like any other
 * file. They lie in the part of the storage that only this app can open.
 */
internal object SavedFiles {
  fun folder(context: Context) = File(context.filesDir, "Traces").apply { mkdirs() }

  /** One after the other, because the background can write while the app is open. */
  @Synchronized
  fun add(context: Context, line: String, name: String) = File(folder(context), name).appendText("$line\n")

  /** Written next to it first, so nobody ever reads half a file. */
  @Synchronized
  fun write(context: Context, text: String, name: String) {
    val next = File(folder(context), "$name.new")
    next.writeText(text)
    next.renameTo(File(folder(context), name))
  }

  /** A moment as the clock of this phone shows it, with its time zone, such as 2026-12-16T08:00:00+01:00. */
  fun textOf(moment: Instant, zone: ZoneId = ZoneId.systemDefault()): String =
    DateTimeFormatter.ISO_OFFSET_DATE_TIME.format(moment.truncatedTo(ChronoUnit.SECONDS).atZone(zone).toOffsetDateTime())
}
