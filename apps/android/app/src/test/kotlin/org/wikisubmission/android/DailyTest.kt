package org.wikisubmission.android

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.wikisubmission.android.features.assistant.AiText
import org.wikisubmission.android.features.daily.DailyCalendar
import org.wikisubmission.android.features.daily.QuranDay
import org.wikisubmission.android.features.quran.VerseKey

class DailyTest {
  @Test fun midnightFollowsTodayAndKeepsAnEarlierChoice() {
    assertEquals("2027-01-01", DailyCalendar.followToday("2026-12-31", "2026-12-31", "2027-01-01"))
    assertEquals("2026-12-28", DailyCalendar.followToday("2026-12-28", "2026-12-31", "2027-01-01"))
    assertEquals("2026-12-31", DailyCalendar.followToday("2027-01-01", "2026-12-31", "2026-12-30"))
  }

  private fun day(json: String) = QuranDay.from(Json.parseToJsonElement(json).jsonObject)!!

  @Test fun aDayReadsItsStudyAndLeavesOutWhatDoesNotRead() {
    val d =
      day(
        """{"date":"2026-12-11","theme":"Zakat","kind":"topic","cover_chapter":9,"passage_from":"23:1","passage_to":"23:4",
        "study":{"context":"  ","paragraphs":["One","Two"],"quotes":[{"key":"98:5","text":"q","after":0},{"key":"6:141","text":"r"}],
        "further":[{"from":"2:261","to":"2:274","why":"Spending"},{"from":"2:1","to":"3:4","why":"Two suras"},{"from":"23:2","to":"23:3","why":"Inside"}]},
        "cards":[{"front":"Q","back":"A","verses":["2:43","nope"]},{"front":"","back":"A"}]}""",
      )
    assertFalse(d.passage)
    assertEquals(9, d.chapter)
    assertNull(d.study!!.context)
    assertEquals(listOf("98:5"), d.study!!.quoted(0).map { it.key })
    assertEquals(listOf("6:141"), d.study!!.quoted(1).map { it.key })
    assertEquals(1, d.cards.size)
    assertEquals(listOf(VerseKey(2, 43)), d.cards[0].verses)
    // The day's own passage first; a reading across suras is dropped, one inside the passage too.
    assertEquals(listOf(23, 2), d.readOn.map { it.chapter })
    assertTrue(d.hasStudy)
  }

  @Test fun aRangeIsSaidAsAReaderSaysIt() {
    assertEquals("12:4 to 20", QuranDay.range(VerseKey(12, 4), VerseKey(12, 20), "to"))
    assertEquals("12:100 to 13:3", QuranDay.range(VerseKey(12, 100), VerseKey(13, 3), "to"))
    assertEquals("12:4", QuranDay.range(VerseKey(12, 4), VerseKey(12, 4), "to"))
    assertNull(QuranDay.range(null, VerseKey(12, 4), "to"))
  }

  @Test fun aiTextIsCutIntoBlocksAndRuns() {
    val blocks = AiText.blocks("# Head\nOne line\nruns on\n\n- a\n\n- b\n1. c")
    assertEquals(
      listOf(
        AiText.Block.Heading("Head"),
        AiText.Block.Paragraph("One line runs on"),
        AiText.Block.Items(false, listOf("a", "b")),
        AiText.Block.Items(true, listOf("c")),
      ),
      blocks,
    )
    assertEquals(
      listOf(AiText.Run("A ", false, false), AiText.Run("bold", true, false), AiText.Run(" and ", false, false), AiText.Run("slant", false, true)),
      AiText.runs("A **bold** and *slant*"),
    )
    assertEquals(listOf(AiText.Run("2 * 3 * 4", false, false)), AiText.runs("2 * 3 * 4"))
  }

  @Test fun theCalendarCountsDaysAsTheIosAppDoes() {
    // Five days before the day chosen, it and the next; a day after today counts from today.
    assertEquals(listOf("2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"), DailyCalendar.strip("2026-12-11", today = "2026-12-11"))
    assertEquals("2026-12-06", DailyCalendar.strip("2026-12-25", today = "2026-12-11").first())
    assertEquals(31, DailyCalendar.days("2026-12-11").size)
    assertEquals(28, DailyCalendar.days("2026-02-03").size)
    assertEquals("2027-01-01", DailyCalendar.month(1, "2026-12-31"))
    assertEquals("2026-11-01", DailyCalendar.month(-1, "2026-12-11"))
    assertEquals("8", DailyCalendar.number("2026-12-08"))
    assertTrue(DailyCalendar.span("2026-12-02", "2026-12-01").isEmpty())
    assertFalse(DailyCalendar.isDay("2026-02-30"))
  }
}
