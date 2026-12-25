package io.github.amitoriginal.traces.collector

import android.content.Context
import java.io.File
import java.io.IOException
import java.io.RandomAccessFile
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

  /**
   * One after the other, because the background can write while the app is open. A line that found no room is taken back, because half
   * of one can be read as another place.
   */
  @Synchronized
  fun add(context: Context, line: String, name: String) {
    val file = File(folder(context), name)
    val end = file.length()
    try {
      file.appendText("$line\n")
    } catch (error: IOException) {
      runCatching { RandomAccessFile(file, "rw").use { it.setLength(end) } }
      throw error
    }
  }

  /** Written next to it first, so nobody ever reads half a file. */
  @Synchronized
  fun write(context: Context, text: String, name: String) {
    val next = File(folder(context), "$name.new")
    try {
      next.writeText(text)
      if (!next.renameTo(File(folder(context), name))) throw IOException("$name could not be put in its place")
    } finally {
      next.delete()
    }
  }

  /** A moment as a clock in this time zone shows it, such as 2026-12-16T08:00:00+01:00. */
  fun textOf(moment: Instant, zone: ZoneId = ZoneId.systemDefault()): String =
    DateTimeFormatter.ISO_OFFSET_DATE_TIME.format(moment.truncatedTo(ChronoUnit.SECONDS).atZone(zone).toOffsetDateTime())
}
