package org.wikisubmission.android

import java.time.Instant
import kotlin.random.Random
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.jsonArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.wikisubmission.android.backend.Tables
import org.wikisubmission.android.features.quran.Chapter
import org.wikisubmission.android.features.quran.DayVerse
import org.wikisubmission.android.features.quran.DayVerses
import org.wikisubmission.android.features.quran.VerseKey

class DayVersesTest {
  private fun chapter(number: Int, verses: Int) = Chapter(number, verses, null, "Sura $number", "", "", emptyMap())

  private val book = listOf(chapter(1, 7), chapter(2, 286), chapter(3, 200))

  /** The tables answering one read, and keeping what it asked. */
  private class Answers(private val json: String, private val fails: Boolean = false) : Tables {
    var asked: Map<String, String> = emptyMap()

    override suspend fun rows(table: String, vararg query: Pair<String, String>): JsonArray {
      asked = query.toMap() + ("table" to table)
      if (fails) throw java.io.IOException("offline")
      return Json.parseToJsonElement(json).jsonArray
    }
  }

  @Test fun readsTheDayByItsDateInUtc() = runTest {
    val tables = Answers("""[{"theme":"Patience","verse_id":"2:153"}]""")
    // Late on the 15th in the Pacific is already the 16th in UTC, as the site reads it.
    val now = Instant.parse("2026-10-16T03:00:00Z")
    assertEquals(DayVerse("Patience", VerseKey(2, 153)), DayVerses(tables).today(now))
    assertEquals("quran_days", tables.asked["table"])
    assertEquals("eq.2026-10-16", tables.asked["date"])
  }

  @Test fun aDayWithNoneOrARefusedReadGivesNone() = runTest {
    assertNull(DayVerses(Answers("[]")).today())
    assertNull(DayVerses(Answers("""[{"theme":"Mercy","verse_id":"not a key"}]""")).today())
    assertNull(DayVerses(Answers("[]", fails = true)).today())
  }

  @Test fun theDaysDrawIsTheSameAllDayAndStepsByAPrime() {
    val morning = Instant.parse("2026-10-15T01:00:00Z")
    val evening = Instant.parse("2026-10-15T23:00:00Z")
    val drawn = DayVerses.random(book, day = morning)
    assertEquals(drawn, DayVerses.random(book, day = evening))
    // Days since the epoch times 7919, over the book's 493 verses, as the iOS app draws it.
    val at = ((morning.epochSecond / 86_400) * 7_919 % 493).toInt()
    val expected = if (at < 7) VerseKey(1, at + 1) else if (at < 293) VerseKey(2, at - 6) else VerseKey(3, at - 292)
    assertEquals(expected, drawn)
  }

  @Test fun aDrawLandsOnEveryVerseAndNoneBeyond() {
    val random = Random(7)
    val seen = (1..20_000).mapNotNull { DayVerses.random(book, random = random) }.toSet()
    assertEquals(493, seen.size)
    assertNull(DayVerses.random(emptyList()))
  }
}
