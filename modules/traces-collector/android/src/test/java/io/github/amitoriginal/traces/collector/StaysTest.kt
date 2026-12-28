package io.github.amitoriginal.traces.collector

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.Instant
import java.time.ZoneId
import kotlin.math.hypot

class StaysTest {
  private val minute = 60_000L
  private val berlin = ZoneId.of("Europe/Berlin")
  private val newYork = ZoneId.of("America/New_York")
  /** Close to the equator, a thousandth of a degree is about 111 meters in both directions. */
  private fun meters(a: Seen, b: Seen) = hypot(a.lat - b.lat, a.lon - b.lon) * 111_000

  private fun written(seen: List<Seen>): List<Seen> {
    var stay: Stay? = null
    return seen.flatMap { now -> Stays.next(stay, now, 20f, ::meters).let { (lines, next) -> stay = next; lines } }
  }

  /** Runs through positions, given as minute and thousandths of a degree, and gives the lines as "minute place". */
  private fun lines(vararg seen: Pair<Long, Double>) =
    written(seen.map { (at, place) -> Seen(0.0, place / 1000, at * minute, berlin) }).map { "${it.at / minute} ${(it.lon * 1000).toInt()}" }

  @Test fun `writes the arrival, and the last time someone was seen there once they are gone`() {
    assertEquals(listOf("0 0", "45 0", "60 50"), lines(0L to 0.0, 15L to 0.0, 30L to 0.1, 45L to 0.0, 60L to 50.0))
  }

  @Test fun `writes a place once when someone was seen there only once`() {
    assertEquals(listOf("0 0", "15 50", "30 90"), lines(0L to 0.0, 15L to 50.0, 30L to 90.0))
  }

  @Test fun `says every three hours that someone is still there`() {
    val night = (0L..480L step 15).map { it to 0.0 }.toTypedArray()
    assertEquals(listOf("0 0", "180 0", "360 0"), lines(*night))
  }

  @Test fun `keeps when a phone was last seen before it was off for a day`() {
    assertEquals(listOf("0 0", "120 0", "1500 0"), lines(0L to 0.0, 60L to 0.0, 120L to 0.0, 1500L to 0.0))
  }

  @Test fun `takes a step to the side for the same place`() {
    assertEquals(listOf("0 0"), lines(0L to 0.0, 15L to 1.2))
    assertEquals(listOf("0 0", "15 2"), lines(0L to 0.0, 15L to 2.0))
  }

  @Test fun `never lets a rough position say where a stay is`() {
    /** Minute, thousandths of a degree, and how exact it is. */
    fun mixed(vararg seen: Triple<Long, Double, Float>): List<String> {
      var stay: Stay? = null
      return seen.flatMap { (at, place, accuracy) -> Stays.next(stay, Seen(0.0, place / 1000, at * minute, berlin), accuracy, ::meters).let { (lines, next) -> stay = next; lines } }
        .map { "${it.at / minute} ${(it.lon * 1000).toInt()}" }
    }
    // Home after work. The first position there is 330 meters off, and all of the night would have been, too.
    assertEquals(listOf("0 50", "60 50", "150 0", "330 0"), mixed(Triple(0L, 50.0, 20f), Triple(60L, 50.0, 20f), Triple(120L, 3.0, 350f), Triple(150L, 0.0, 20f), Triple(330L, 0.0, 20f)))
    assertEquals(listOf("15 0"), mixed(Triple(0L, 3.0, 350f), Triple(15L, 0.0, 20f)))
    // It still says that someone hasn't moved.
    assertEquals(listOf("0 0", "30 0", "45 50"), mixed(Triple(0L, 0.0, 20f), Triple(30L, 3.0, 350f), Triple(45L, 50.0, 20f)))
  }

  @Test fun `keeps the clock of a place that someone has left by plane`() {
    fun at(text: String) = Instant.parse(text).toEpochMilli()
    val airport = Seen(0.0, 0.0, at("2026-12-16T08:00:00Z"), berlin)
    val lines = written(listOf(airport, airport.copy(at = at("2026-12-16T10:00:00Z")), Seen(0.0, 60.0, at("2026-12-16T19:00:00Z"), newYork)))
    assertEquals(
      listOf("2026-12-16T09:00:00+01:00", "2026-12-16T11:00:00+01:00", "2026-12-16T14:00:00-05:00"),
      lines.map { SavedFiles.textOf(Instant.ofEpochMilli(it.at), it.zone) },
    )
  }
}
