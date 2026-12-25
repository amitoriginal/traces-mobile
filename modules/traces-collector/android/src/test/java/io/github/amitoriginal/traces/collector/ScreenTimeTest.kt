package io.github.amitoriginal.traces.collector

import io.github.amitoriginal.traces.collector.Noted.Kind.DARK
import io.github.amitoriginal.traces.collector.Noted.Kind.HIDDEN
import io.github.amitoriginal.traces.collector.Noted.Kind.SHOWN
import org.junit.Assert.assertEquals
import org.junit.Test

class ScreenTimeTest {
  private val minute = 60_000L
  private fun uses(vararg events: Triple<Long, String, Noted.Kind>, end: Long = 1440) =
    ScreenTime.usesIn(events.map { (at, app, kind) -> Noted(app, at * minute, kind) }, end * minute).map { "${it.app} ${it.from / minute}-${it.to / minute}" }

  @Test fun `counts an app from the moment it is shown until another one is`() {
    assertEquals(listOf("mail 10-14", "maps 14-20"), uses(Triple(10L, "mail", SHOWN), Triple(14L, "maps", SHOWN), Triple(14L, "mail", HIDDEN), Triple(20L, "maps", HIDDEN)))
  }

  @Test fun `ends with the screen, also when no app says so`() {
    assertEquals(listOf("video 10-40"), uses(Triple(10L, "video", SHOWN), Triple(40L, "", DARK), Triple(50L, "video", HIDDEN)))
  }

  @Test fun `counts on through a new page of the same app, and up to midnight`() {
    assertEquals(listOf("video 1400-1440"), uses(Triple(1400L, "video", SHOWN), Triple(1410L, "video", SHOWN)))
  }

  @Test fun `writes each hour with its apps, as the shortcut on an iPhone does`() {
    val text = ScreenTime.textOf(listOf(Use("a", 50 * minute, 70 * minute), Use("b", 70 * minute, 71 * minute + 5000)), 0) { it.uppercase() }
    assertEquals("hour 0\nA (10m 0s)\nhour 1\nA (10m 0s)\nB (1m 5s)\n", text)
  }

  @Test fun `counts an app that was open over midnight for this day only from midnight on`() {
    val evening = ScreenTime.usesIn(listOf(Noted("a", -30 * minute, SHOWN), Noted("a", 10 * minute, HIDDEN)), 1440 * minute)
    assertEquals("hour 0\nA (10m 0s)\n", ScreenTime.textOf(evening, 0) { it.uppercase() })
  }
}
