package io.github.amitoriginal.traces.collector

/** Where the phone was, in degrees, and when, in milliseconds. */
internal data class Seen(val lat: Double, val lon: Double, val at: Long)

/** What is known since the last line that was written: that line, and when the phone was last seen at the same place. */
internal data class Stay(val written: Seen, val last: Long)

/**
 * Turns a position every quarter of an hour into the few lines that say something: when someone was first seen at a place, when
 * they were last seen there, and now and then that they are still there.
 */
internal object Stays {
  /** Whoever hasn't moved farther than this is still at the same place. The app counts 200 meters as one place, too. */
  private const val SAME_PLACE = 150.0
  /** Traces takes no longer gap than 18 hours for a stay, and an app that is opened in between should know. */
  private const val STILL_THERE = 3 * 60 * 60 * 1000L
  /** A position that is this far off, in meters, says nothing about a place. */
  const val TOO_ROUGH = 400f

  /** The lines to write now, and what to remember for the next time. */
  fun next(stay: Stay?, now: Seen, accuracy: Float, metersBetween: (Seen, Seen) -> Double): Pair<List<Seen>, Stay> {
    if (stay == null) return listOf(now) to Stay(now, now.at)
    val (written, last) = stay
    if (metersBetween(written, now) > maxOf(SAME_PLACE, accuracy.toDouble())) {
      // When they were seen there last is the closest anyone knows to when they left.
      return listOfNotNull(written.copy(at = last).takeIf { last > written.at }, now) to Stay(now, now.at)
    }
    if (now.at - written.at < STILL_THERE) return emptyList<Seen>() to Stay(written, now.at)
    return written.copy(at = now.at).let { listOf(it) to Stay(it, now.at) }
  }
}
