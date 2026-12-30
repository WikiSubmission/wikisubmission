package org.wikisubmission.android.features.quran

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import kotlin.random.Random
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.jsonArray
import org.wikisubmission.android.backend.Tables
import org.wikisubmission.android.offline.Kept
import org.wikisubmission.android.offline.reading

/** The day's verse and its theme, as the nightly run wrote them (`quran_days`). */
data class DayVerse(val theme: String, val key: VerseKey)

/**
 * The day's verse for the Quran's front, as the iOS app's `Suggestions` reads it: the row the
 * nightly run wrote for today, by the date in UTC as the site reads it. No pack carries it: the
 * last read is kept and stands in with no connection (`Kept`), as on iOS. A read that fails with
 * none kept, or a day with none written, gives null, and the front draws one for the day from the
 * whole book.
 */
class DayVerses(private val tables: Tables, private val kept: Kept? = null) {
  suspend fun today(now: Instant = Instant.now()): DayVerse? =
    runCatching {
      val row =
        kept.reading("quran-day") {
          tables.rows(
            "quran_days",
            "select" to "theme,verse_id",
            "date" to "eq.${utcDate(now)}",
            "limit" to "1",
          )
        }.jsonArray.firstOrNull()?.jsonObject ?: return null
      val theme = row["theme"]?.jsonPrimitive?.contentOrNull ?: return null
      val key = row["verse_id"]?.jsonPrimitive?.contentOrNull?.let(VerseKey::parse) ?: return null
      DayVerse(theme, key)
    }.getOrNull()

  companion object {
    /** "2026-10-15", the day the run wrote for, in UTC as the site reads it. */
    fun utcDate(now: Instant): String = LocalDate.ofInstant(now, ZoneOffset.UTC).toString()

    /**
     * A verse drawn from the whole book, each as likely as any (`random-verse.tsx`). With a
     * `day`, the draw is that day's and the same all day: the days since the epoch in UTC,
     * stepped by a prime across the book, as the iOS app draws it.
     */
    fun random(chapters: List<Chapter>, day: Instant? = null, random: Random = Random.Default): VerseKey? {
      val total = chapters.sumOf { it.verseCount }
      if (total <= 0) return null
      var at =
        if (day != null) ((day.epochSecond / SECONDS_A_DAY) * STEP % total).toInt() else random.nextInt(total)
      for (chapter in chapters) {
        if (at < chapter.verseCount) return VerseKey(chapter.number, at + 1)
        at -= chapter.verseCount
      }
      return null
    }

    private const val SECONDS_A_DAY = 86_400L
    private const val STEP = 7_919L
  }
}
