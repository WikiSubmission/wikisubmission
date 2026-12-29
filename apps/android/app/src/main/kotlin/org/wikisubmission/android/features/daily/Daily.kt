package org.wikisubmission.android.features.daily

import java.time.LocalDate
import java.time.ZoneId
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonPrimitive
import org.wikisubmission.android.backend.Tables
import org.wikisubmission.android.features.quran.VerseKey

// The Daily reading: one day for everyone (`quran_days`), its passage or topic, its cover, its
// study and its deck of cards, as the iOS app's `Daily.swift` reads them.

private fun JsonObject.text(name: String): String? = (this[name] as? kotlinx.serialization.json.JsonPrimitive)?.contentOrNull

private fun JsonObject.objects(name: String): List<JsonObject> = (this[name] as? JsonArray)?.mapNotNull { it as? JsonObject }.orEmpty()

private fun JsonObject.strings(name: String): List<String> =
  (this[name] as? JsonArray)?.mapNotNull { (it as? kotlinx.serialization.json.JsonPrimitive)?.contentOrNull }.orEmpty()

/**
 * What the Learn sheet shows (`quran_days.study`): a paragraph placing the passage, the
 * paragraphs to read, up to three verses quoted, each after the paragraph `after` names (else at
 * the end), and up to three readings to go on to. A part that does not read is left out, never the
 * study.
 */
data class DailyStudy(val context: String?, val paragraphs: List<String>, val quotes: List<Quote>, val further: List<Reading>) {
  data class Quote(val key: String, val text: String, val after: Int?)

  /** One sura's verses in order, at most forty, and a line on why (`day_reading_ok`). */
  data class Reading(val from: VerseKey, val to: VerseKey, val why: String)

  /** The quotes that follow a paragraph; one naming no paragraph there follows the last. */
  fun quoted(after: Int): List<Quote> {
    val last = paragraphs.size - 1
    return quotes.filter { quote ->
      val at = quote.after
      if (at == null || at !in 0..maxOf(0, last)) after == last else at == after
    }
  }

  companion object {
    fun from(element: JsonElement?): DailyStudy? {
      val row = element as? JsonObject ?: return null
      val quotes =
        row.objects("quotes").mapNotNull { q ->
          val key = q.text("key") ?: return@mapNotNull null
          Quote(key, q.text("text").orEmpty(), q["after"]?.jsonPrimitive?.intOrNull)
        }
      val further =
        row.objects("further").mapNotNull { r ->
          val from = r.text("from")?.let(VerseKey::parse) ?: return@mapNotNull null
          val to = r.text("to")?.let(VerseKey::parse) ?: return@mapNotNull null
          val why = r.text("why")?.trim().orEmpty()
          if (from.chapter != to.chapter || to.verse < from.verse || to.verse - from.verse >= 40 || why.isEmpty()) null
          else Reading(from, to, why)
        }.take(3)
      return DailyStudy(row.text("context")?.trim()?.takeIf(String::isNotEmpty), row.strings("paragraphs"), quotes, further)
    }
  }
}

/**
 * A card of the day's deck (`quran_days.cards`): its front, its back, the verses it rests on and up
 * to two deeper cards. A card without a front or a back is left out.
 */
data class DeckCard(val front: String, val back: String, val verses: List<VerseKey>, val deeper: List<DeckCard>) {
  companion object {
    fun from(row: JsonObject): DeckCard? {
      val front = row.text("front")?.trim().orEmpty()
      val back = row.text("back")?.trim().orEmpty()
      if (front.isEmpty() || back.isEmpty()) return null
      return DeckCard(front, back, row.strings("verses").mapNotNull(VerseKey::parse), row.objects("deeper").mapNotNull(::from).take(2))
    }
  }
}

/** A card of the Learn sheet's Read on: a sura, the range, and why; `why` none for the day's own. */
data class DailyReadOn(val chapter: Int, val from: VerseKey?, val to: VerseKey?, val why: String?)

/** A day as `quran_days` keeps it. */
data class QuranDay(
  val date: String,
  val theme: String,
  val passage: Boolean,
  val coverChapter: Int?,
  val from: VerseKey?,
  val to: VerseKey?,
  val study: DailyStudy?,
  val cards: List<DeckCard>,
) {
  /** The sura whose painting stands for the day: its cover's, else its passage's. */
  val chapter: Int? get() = coverChapter ?: from?.chapter

  val hasStudy: Boolean get() = study?.paragraphs?.isNotEmpty() == true
  val hasCards: Boolean get() = cards.isNotEmpty()

  /** The day's own passage first, then the study's readings that fall outside it. */
  val readOn: List<DailyReadOn>
    get() {
      val own = from?.chapter ?: coverChapter ?: return emptyList()
      val out = mutableListOf(DailyReadOn(own, from, to, null))
      for (reading in study?.further.orEmpty()) {
        val covered =
          out.any { card ->
            val x = card.from ?: return@any false
            val y = card.to ?: return@any false
            if (card.chapter != reading.from.chapter) return@any false
            val end = if (y.chapter == x.chapter) y.verse else Int.MAX_VALUE
            reading.from.verse <= end && reading.to.verse >= x.verse
          }
        if (!covered) out += DailyReadOn(reading.from.chapter, reading.from, reading.to, reading.why)
      }
      return out
    }

  companion object {
    fun from(row: JsonObject): QuranDay? {
      val date = row.text("date") ?: return null
      val theme = row.text("theme") ?: return null
      return QuranDay(
        date,
        theme,
        passage = row.text("kind") == "passage",
        coverChapter = row.text("cover_chapter")?.toIntOrNull(),
        from = row.text("passage_from")?.let(VerseKey::parse),
        to = row.text("passage_to")?.let(VerseKey::parse),
        study = DailyStudy.from(row["study"]),
        cards = (row["cards"] as? JsonArray)?.mapNotNull { (it as? JsonObject)?.let(DeckCard::from) }.orEmpty(),
      )
    }

    /** "12:4 to 20", "12:100 to 13:3", or one verse, "12:4"; the joining word from the caller. */
    fun range(from: VerseKey?, to: VerseKey?, joining: String): String? {
      if (from == null || to == null) return null
      if (from == to) return from.toString()
      return if (from.chapter == to.chapter) "$from $joining ${to.verse}" else "$from $joining $to"
    }
  }
}

/** The days, read from `quran_days`, which is public to read. */
class DailyReads(private val tables: Tables) {
  /** One day whole, or null where none is written for it. */
  suspend fun day(date: String): QuranDay? = days(date, date, whole = true).firstOrNull()

  /**
   * The days from one date to another, both included, oldest first; whole (with their studies and
   * cards) where `whole`, which the calendar leaves out.
   */
  suspend fun days(from: String, to: String, whole: Boolean = false): List<QuranDay> =
    tables.rows(
      "quran_days",
      "select" to if (whole) "$COLUMNS,study,cards" else COLUMNS,
      "date" to "gte.$from",
      "date" to "lte.$to",
      "order" to "date",
    ).mapNotNull { (it as? JsonObject)?.let(QuranDay::from) }

  companion object {
    private const val COLUMNS = "date,theme,kind,cover_chapter,passage_from,passage_to"

    /** The phone's own calendar date, as the iOS app's `DailyCalendar.today` names it. */
    fun today(zone: ZoneId = ZoneId.systemDefault()): String = LocalDate.now(zone).toString()
  }
}

/**
 * The days as the Daily reading counts them, named as the database names a date (yyyy-mm-dd),
 * by the phone's own calendar, as the iOS app's `DailyCalendar`.
 */
object DailyCalendar {
  fun today(): String = DailyReads.today()

  /** Follow today across midnight, keeping a reader on a past day they chose. */
  fun followToday(chosen: String, before: String, now: String): String =
    if (chosen == before) now else minOf(chosen, adding(1, now))

  fun date(day: String): LocalDate? = runCatching { LocalDate.parse(day) }.getOrNull()

  /** Whether a link's part names a day. */
  fun isDay(text: String): Boolean = Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}").matches(text) && date(text) != null

  fun adding(days: Int, to: String): String = date(to)?.plusDays(days.toLong())?.toString() ?: to

  /** The days from one to another, both included, at most four hundred. */
  fun span(from: String, to: String): List<String> {
    if (from > to) return emptyList()
    val out = mutableListOf<String>()
    var day = from
    while (day <= to && out.size < 400) {
      out += day
      day = adding(1, day)
    }
    return out
  }

  /** The seven days a strip shows: the five before the day chosen (or today, if earlier), it and the next. */
  fun strip(around: String, today: String = today()): List<String> {
    val start = adding(-5, minOf(around, today))
    return span(start, adding(6, start))
  }

  /** The day's number in its month: "23". */
  fun number(day: String): String = day.takeLast(2).toIntOrNull()?.toString() ?: day

  fun monthStart(day: String): String = day.take(8) + "01"

  /** The first of the month `months` from the one `day` is in. */
  fun month(months: Int, from: String): String =
    date(monthStart(from))?.plusMonths(months.toLong())?.toString()?.let(::monthStart) ?: monthStart(from)

  /** Every day of the month `day` is in. */
  fun days(inMonthOf: String): List<String> {
    val start = date(monthStart(inMonthOf)) ?: return emptyList()
    return span(start.toString(), start.plusDays(start.lengthOfMonth() - 1L).toString())
  }
}
