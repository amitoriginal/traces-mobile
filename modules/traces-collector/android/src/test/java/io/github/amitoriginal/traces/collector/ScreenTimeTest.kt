package io.github.amitoriginal.traces.collector

import io.github.amitoriginal.traces.collector.Noted.Kind.DARK
import io.github.amitoriginal.traces.collector.Noted.Kind.HIDDEN
import io.github.amitoriginal.traces.collector.Noted.Kind.SHOWN
import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId

class ScreenTimeTest {
  private val minute = 60_000L
  private val zone = ZoneId.of("Europe/Berlin")
  private val day = LocalDate.parse("2026-12-16")
  private val midnight = at("2026-12-16T00:00")

  private fun at(clock: String) = LocalDateTime.parse(clock).atZone(zone).toInstant().toEpochMilli()
  private fun uses(vararg events: Triple<Long, String, Noted.Kind>, end: Long = 1440) =
    ScreenTime.usesIn(events.map { (at, app, kind) -> Noted(app, at * minute, kind) }, end * minute).map { "${it.app} ${it.from / minute}-${it.to / minute}" }
  private fun text(uses: List<Use>, of: LocalDate = day) = ScreenTime.textOf(uses, of, zone) { it.uppercase() }

  @Test fun `counts an app from the moment it is shown until another one is`() {
    assertEquals(listOf("mail 10-14", "maps 14-20"), uses(Triple(10L, "mail", SHOWN), Triple(14L, "maps", SHOWN), Triple(14L, "mail", HIDDEN), Triple(20L, "maps", HIDDEN)))
  }

  @Test fun `ends with the screen, also when no app says so`() {
    assertEquals(listOf("video 10-40"), uses(Triple(10L, "video", SHOWN), Triple(40L, "", DARK), Triple(50L, "video", HIDDEN)))
  }

  @Test fun `counts on through a new page of the same app, and up to midnight`() {
    assertEquals(listOf("video 1400-1440"), uses(Triple(1400L, "video", SHOWN), Triple(1410L, "video", SHOWN)))
  }

  @Test fun `takes the list of chats and a chat in it for one app, also when someone goes from one to the next quickly`() {
    val second = 1000L
    val events = listOf(Noted("chat", 0, SHOWN), Noted("chat", 3 * second, HIDDEN), Noted("chat", 3 * second + 40, SHOWN), Noted("chat", 6 * second, HIDDEN), Noted("chat", 6 * second + 40, SHOWN), Noted("chat", 1200 * second, HIDDEN))
    assertEquals(listOf(Use("chat", 0, 1200 * second)), ScreenTime.usesIn(events, 1440 * minute))
  }

  @Test fun `leaves out a look of a few seconds`() {
    assertEquals(emptyList<Use>(), ScreenTime.usesIn(listOf(Noted("mail", 0, SHOWN), Noted("mail", 4000, HIDDEN)), 1440 * minute))
  }

  @Test fun `writes each hour with its apps, as the shortcut on an iPhone does`() {
    assertEquals("hour 0\nA (10m 0s)\nhour 1\nA (10m 0s)\nB (1m 5s)\n", text(listOf(Use("a", midnight + 50 * minute, midnight + 70 * minute), Use("b", midnight + 70 * minute, midnight + 71 * minute + 5000))))
  }

  @Test fun `counts an app that was open over midnight for this day only from midnight on`() {
    val evening = ScreenTime.usesIn(listOf(Noted("a", midnight - 30 * minute, SHOWN), Noted("a", midnight + 10 * minute, HIDDEN)), midnight + 1440 * minute)
    assertEquals("hour 0\nA (10m 0s)\n", text(evening))
  }

  @Test fun `keeps the hours of the clock on the days when it is changed`() {
    val evening = { of: String -> listOf(Use("a", at("${of}T20:00"), at("${of}T20:30")), Use("b", at("${of}T23:10"), at("${of}T23:20"))) }
    for (of in listOf("2026-03-29", "2026-10-25")) assertEquals("hour 20\nA (30m 0s)\nhour 23\nB (10m 0s)\n", text(evening(of), LocalDate.parse(of)))
    // In autumn, the hour from two to three comes twice. More than 60 minutes of an app in one hour would look like a mistake.
    assertEquals("hour 1\nA (30m 0s)\nhour 2\nA (60m 0s)\n", text(listOf(Use("a", at("2026-10-25T01:30"), at("2026-10-25T03:00"))), LocalDate.parse("2026-10-25")))
  }
}
