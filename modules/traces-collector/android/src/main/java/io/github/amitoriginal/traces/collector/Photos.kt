package io.github.amitoriginal.traces.collector

import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.provider.MediaStore
import androidx.core.content.ContextCompat
import androidx.exifinterface.media.ExifInterface
import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Reads when and where photos were taken. Of each one only the few lines at its start are opened, and no picture. */
internal object Photos {
  private val EXIF_TIME = DateTimeFormatter.ofPattern("yyyy:MM:dd HH:mm:ss")

  val permissions = when {
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE -> arrayOf(Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED, Manifest.permission.ACCESS_MEDIA_LOCATION)
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU -> arrayOf(Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.ACCESS_MEDIA_LOCATION)
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q -> arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.ACCESS_MEDIA_LOCATION)
    else -> arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE)
  }

  private fun has(context: Context, permission: String) = ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

  fun access(context: Context) = when {
    has(context, permissions[0]) -> "granted"
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE && has(context, Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED) -> "partly"
    else -> "unasked"
  }

  /**
   * Those that came to the phone since a moment, the oldest first, and only with a place. One from a friend can come long after it was
   * taken. A phone writes the time of the clocks where the photo was taken into it.
   */
  fun read(context: Context, since: Long): List<String> {
    val lines = mutableListOf<String>()
    val columns = arrayOf(MediaStore.Images.Media._ID, MediaStore.Images.Media.DATE_TAKEN)
    val files = MediaStore.Images.Media.EXTERNAL_CONTENT_URI
    context.contentResolver.query(files, columns, "${MediaStore.Images.Media.DATE_ADDED} >= ?", arrayOf((since / 1000).toString()), "${MediaStore.Images.Media.DATE_TAKEN} ASC")?.use { found ->
      while (found.moveToNext()) {
        // Thousands of them take minutes, and someone can turn this off meanwhile.
        if (!Switches.isOn(context, "photos")) return emptyList()
        val address = ContentUris.withAppendedId(files, found.getLong(0))
        val original = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) MediaStore.setRequireOriginal(address) else address
        // A photo can be damaged, or deleted a moment ago. The others still count.
        runCatching {
          context.contentResolver.openInputStream(original)?.use { stream ->
            val exif = ExifInterface(stream)
            val (lat, lon) = exif.latLong ?: return@use
            val moment = timeOf(exif, found.getLong(1)) ?: return@use
            lines += String.format(Locale.ROOT, "%s | %.6f | %.6f", moment, lat, lon)
          }
        }
      }
    }
    return lines
  }

  /** Nothing when neither the picture nor Android knows it, as for one that a messenger has stored. */
  private fun timeOf(exif: ExifInterface, taken: Long): String? {
    val zone = exif.getAttribute(ExifInterface.TAG_OFFSET_TIME_ORIGINAL)?.let { runCatching { ZoneOffset.of(it.trim()) }.getOrNull() }
    val clock = exif.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL)?.let { runCatching { LocalDateTime.parse(it.trim(), EXIF_TIME) }.getOrNull() }
    return when {
      clock != null && zone != null -> SavedFiles.textOf(clock.toInstant(zone), zone)
      taken > 0 -> SavedFiles.textOf(Instant.ofEpochMilli(taken))
      clock != null -> SavedFiles.textOf(clock.atZone(ZoneId.systemDefault()).toInstant())
      else -> null
    }
  }
}
