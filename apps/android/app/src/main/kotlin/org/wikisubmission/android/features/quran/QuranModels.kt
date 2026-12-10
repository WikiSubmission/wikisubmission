package org.wikisubmission.android.features.quran

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/**
 * A translation, named by its column in `quran_verses`, `quran_subtitles` and `quran_footnotes`
 * and after `title_` in `quran_chapters`, as `TRANSLATIONS` in `packages/quran` lists them. The
 * column is a wire value.
 */
enum class Translation(val column: String, val label: String, val native: String, val code: String) {
  English("english", "English", "English", "en"),
  Turkish("turkish", "Turkish", "Türkçe", "tr"),
  French("french", "French", "Français", "fr"),
  German("german", "German", "Deutsch", "de"),
  Spanish("spanish", "Spanish", "Español", "es"),
  Bahasa("bahasa", "Bahasa", "Bahasa Indonesia", "id"),
  Swedish("swedish", "Swedish", "Svenska", "sv"),
  Russian("russian", "Russian", "Русский", "ru"),
  Persian("persian", "Persian", "فارسی", "fa"),
  Urdu("urdu", "Urdu", "اردو", "ur"),
  Bengali("bengali", "Bengali", "বাংলা", "bn"),
  Tamil("tamil", "Tamil", "தமிழ்", "ta");

  /** Written right to left, as `Quotation.rightToLeft` on iOS. */
  val rightToLeft: Boolean get() = this == Persian || this == Urdu

  /** Its two letters, "EN", "FA", where a chip names the language in little room. */
  val mark: String get() = code.uppercase()

  companion object {
    /** The translation a stored key names, or null for one this build does not know. */
    fun of(column: String): Translation? = entries.firstOrNull { it.column == column }
  }
}

private fun JsonObject.text(column: String): String? = this[column]?.jsonPrimitive?.contentOrNull

/** `quran_chapters`, the columns the app reads. */
data class Chapter(
  val number: Int,
  val verseCount: Int,
  val revelationOrder: Int?,
  val titleEnglish: String,
  val titleArabic: String,
  val titleTransliterated: String,
  /** The name in each translation that has one (`title_<translation>`). */
  val titles: Map<Translation, String>,
) {
  /**
   * Whether the sura opens with an unnumbered Basmalah, verse 0: every sura but the first, whose
   * Basmalah is its first verse, and the ninth, which has none.
   */
  val opensWithBasmalah: Boolean get() = number != 1 && number != 9

  /** The name in `translation`, the English where that one has none. */
  fun title(translation: Translation): String = titles[translation]?.takeIf { it.isNotEmpty() } ?: titleEnglish

  companion object {
    /** The columns a read names, the title of every translation among them. */
    val columns: String =
      (listOf("chapter_number", "verse_count", "revelation_order", "title_arabic", "title_transliterated") +
          Translation.entries.map { "title_${it.column}" })
        .joinToString(",")

    /** A row as read. A title missing or null leaves that translation to the English. */
    fun from(row: JsonObject): Chapter =
      Chapter(
        number = row.getValue("chapter_number").jsonPrimitive.int,
        verseCount = row.getValue("verse_count").jsonPrimitive.int,
        revelationOrder = row["revelation_order"]?.jsonPrimitive?.intOrNull,
        titleEnglish = row.text("title_english").orEmpty(),
        titleArabic = row.text("title_arabic").orEmpty(),
        titleTransliterated = row.text("title_transliterated").orEmpty(),
        titles =
          Translation.entries.mapNotNull { t -> row.text("title_${t.column}")?.let { t to it } }.toMap(),
      )
  }
}

/**
 * A verse as the reader shows it: its text in the translation read, its footnote marks ("±")
 * kept, the Arabic, its transliteration, and the other translations read beside it.
 */
data class Verse(
  val chapter: Int,
  val number: Int,
  val arabic: String,
  val text: String,
  val transliterated: String = "",
  val others: Map<Translation, String> = emptyMap(),
) {
  val key: VerseKey get() = VerseKey(chapter, number)

  /** The text without its marks, for copying. */
  val plain: String get() = Marks.plain(text)
}

/**
 * A sura as read: its verses, verse 0 first where it has one, its subtitles by verse, and its
 * footnotes under the verse each is kept with.
 */
data class SuraText(
  val verses: List<Verse>,
  val subtitles: Map<Int, String>,
  val footnotes: Map<Int, List<String>>,
) {
  /** The Basmalah, verse 0, which the sura's head shows, apart from the numbered verses. */
  val basmalah: Verse? get() = verses.firstOrNull { it.number == 0 }
  val numbered: List<Verse> get() = verses.filter { it.number > 0 }

  companion object {
    /**
     * The three reads of a sura put together, as the iOS app's `assemble` does: the subtitles and
     * footnotes in the translation read, the verses in it and in `also` beside it.
     */
    fun assemble(
      verses: JsonArray,
      subtitles: JsonArray,
      footnotes: JsonArray,
      translation: Translation,
      also: List<Translation> = emptyList(),
    ): SuraText {
      val column = translation.column
      val notes = linkedMapOf<Int, MutableList<String>>()
      for (row in footnotes.map { it.jsonObject }) {
        val note = row.text(column)?.let(Marks::note).orEmpty()
        if (note.isNotEmpty()) notes.getOrPut(row.getValue("verse_number").jsonPrimitive.int) { mutableListOf() } += note
      }
      return SuraText(
        verses =
          verses.map { it.jsonObject }.map { row ->
            Verse(
              chapter = row.getValue("chapter_number").jsonPrimitive.int,
              number = row.getValue("verse_number").jsonPrimitive.int,
              arabic = row.text("arabic").orEmpty(),
              text = row.text(column).orEmpty(),
              transliterated = row.text("transliterated").orEmpty(),
              others = also.filter { it != translation }.associateWith { row.text(it.column).orEmpty() },
            )
          },
        subtitles =
          subtitles.map { it.jsonObject }.mapNotNull { row ->
            val subtitle = row.text(column)?.let(Marks::plain)?.trim().orEmpty()
            if (subtitle.isEmpty()) null else row.getValue("verse_number").jsonPrimitive.int to subtitle
          }.toMap(),
        footnotes = notes,
      )
    }
  }
}

/**
 * The footnote mark and the leading key a stored note carries, as the site strips them
 * (`stripSentinels`, `plainText` in `packages/quran`).
 */
object Marks {
  const val MARK = '±'
  private val key = Regex("""\d{1,3}:\d{1,3}(-\d{1,3})?""")
  private val opens = Regex("""^\d{1,3}:\d{1,3}\b""")

  /** Text without its marks. */
  fun plain(text: String): String = text.replace(MARK.toString(), "")

  /** A footnote as stored ("±2:255 The text") without its mark and its key. */
  fun note(raw: String): String {
    var text = raw.trim(' ', '\t')
    if (text.startsWith(MARK)) text = text.drop(1)
    // Only a key ("2:255", "45:6-7"), never a first word that happens to hold a colon ("Say:").
    val space = text.indexOf(' ')
    if (space > 0 && key.matches(text.substring(0, space))) text = text.substring(space + 1)
    return plain(text).trim(' ', '\t')
  }

  /**
   * A verse's footnote as its paragraphs, each with the key it opens on where it opens a note of
   * its own: the first always, under the verse's key, and each after it that begins on a verse's
   * key, as a verse with two notes keeps them in one footnote.
   */
  fun paragraphs(key: VerseKey, note: String): List<Pair<String?, String>> =
    note.split("\n").mapIndexed { index, line ->
      if (index == 0) return@mapIndexed "$key" to " $line"
      val lead = opens.find(line) ?: return@mapIndexed null to line
      lead.value to line.substring(lead.range.last + 1)
    }

  /** A footnote as plain words, as Copy takes it: the asterisk wherever the book sets one. */
  fun notePlain(key: VerseKey, note: String): String =
    paragraphs(key, note).joinToString("\n") { (lead, body) -> (lead?.let { "*$it" } ?: "") + body }
}

/**
 * What Copy and Share take of a verse, a blank line between its parts, as the iOS app's
 * `VerseCopy` sets them: the subtitle that stands before it, the key and the text, the Arabic,
 * then its footnotes as the book prints them.
 */
fun copyText(verse: Verse, subtitle: String?, footnotes: List<String>): String =
  (listOfNotNull(subtitle, "[${verse.key}] ${verse.plain}", verse.arabic) +
      footnotes.map { Marks.notePlain(verse.key, it) })
    .filter { it.isNotBlank() }
    .joinToString("\n\n")
