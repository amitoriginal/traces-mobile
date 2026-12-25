package io.github.amitoriginal.traces.collector

import org.junit.Assert.assertEquals
import org.junit.Test
import kotlin.math.hypot

class StaysTest {
  private val minute = 60_000L
  /** Close to the equator, a thousandth of a degree is about 111 meters in both directions. */
  private fun meters(a: Seen, b: Seen) = hypot(a.lat - b.lat, a.lon - b.lon) * 111_000

  /** Runs through positions, given as minute and thousandths of a degree, and gives the lines as "minute place". */
  private fun lines(vararg seen: Pair<Long, Double>, accuracy: Float = 20f): List<String> {
    var stay: Stay? = null
    return seen.flatMap { (at, place) ->
      val (written, next) = Stays.next(stay, Seen(0.0, place / 1000, at * minute), accuracy, ::meters)
      stay = next
      written.map { "${it.at / minute} ${(it.lon * 1000).toInt()}" }
    }
  }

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

  @Test fun `takes a step to the side for the same place, and more so when the position is rough`() {
    assertEquals(listOf("0 0"), lines(0L to 0.0, 15L to 1.2))
    assertEquals(listOf("0 0", "15 2"), lines(0L to 0.0, 15L to 2.0))
    assertEquals(listOf("0 0"), lines(0L to 0.0, 15L to 2.0, accuracy = 300f))
  }
}
