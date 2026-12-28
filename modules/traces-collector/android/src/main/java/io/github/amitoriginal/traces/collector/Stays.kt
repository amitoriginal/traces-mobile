package io.github.amitoriginal.traces.collector

import java.time.ZoneId

/** Where the phone was, in degrees, when, in milliseconds, and by the clock of which time zone. */
internal data class Seen(val lat: Double, val lon: Double, val at: Long, val zone: ZoneId)

/** What is known since the last line that was written: that line, and when and by which clock the phone was last seen at the same place. */
internal data class Stay(val written: Seen, val last: Long, val zone: ZoneId)

/**
 * Turns a position every now and then into the few lines that say something: when someone was first seen at a place, when they were last
 * seen there, and every few hours that they are still there.
 */
internal object Stays {
  /** Whoever hasn't moved farther than this is still at the same place. The app counts 200 meters as one place, too. */
  private const val SAME_PLACE = 150.0
  /** Traces takes no longer gap than 18 hours for a stay, and an app that is opened in between should know. */
  private const val STILL_THERE = 3 * 60 * 60 * 1000L
  /** A position that is this far off, in meters, says nothing about a place. */
  const val TOO_ROUGH = 400f
  /**
   * Only one that is at least this exact, in meters, can say that someone is at another place. Every later line copies the first one of a stay, so
   * a rough one would put a whole night next door. It can still say that they haven't moved.
   */
  const val PLACE = 200f

  /** The lines to write now, and what to remember for the next time. */
  fun next(stay: Stay?, now: Seen, accuracy: Float, metersBetween: (Seen, Seen) -> Double): Pair<List<Seen>, Stay?> {
    val arrival = Stay(now, now.at, now.zone)
    if (stay == null) return if (accuracy <= PLACE) listOf(now) to arrival else emptyList<Seen>() to null
    val written = stay.written
    // It keeps the clock of that place. After a flight, the one of now shows another hour, or even another day.
    val lastSeen = written.copy(at = stay.last, zone = stay.zone).takeIf { it.at > written.at }
    // When they were seen there last is the closest anyone knows to when they left.
    if (metersBetween(written, now) > maxOf(SAME_PLACE, accuracy.toDouble())) return if (accuracy <= PLACE) listOfNotNull(lastSeen, now) to arrival else emptyList<Seen>() to stay
    if (now.at - written.at < STILL_THERE) return emptyList<Seen>() to stay.copy(last = now.at, zone = now.zone)
    val still = written.copy(at = now.at, zone = now.zone)
    // A phone that was off for a day was still there until it went off.
    return listOfNotNull(lastSeen.takeIf { now.at - stay.last >= STILL_THERE }, still) to Stay(still, now.at, now.zone)
  }
}
