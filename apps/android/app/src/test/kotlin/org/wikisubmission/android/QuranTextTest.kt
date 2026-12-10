package org.wikisubmission.android

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.jsonArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.wikisubmission.android.backend.Tables
import org.wikisubmission.android.features.quran.Chapter
import org.wikisubmission.android.features.quran.Marks
import org.wikisubmission.android.features.quran.NetworkQuran
import org.wikisubmission.android.features.quran.SuraText
import org.wikisubmission.android.features.quran.Translation
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.android.features.quran.When
import org.wikisubmission.android.features.quran.byWhen
import org.wikisubmission.android.features.quran.copyText

class QuranTextTest {
  private fun rows(json: String): JsonArray = Json.parseToJsonElement(json).jsonArray

  @Test fun stripsANotesMarkAndKey() {
    assertEquals("The text", Marks.note("±2:255 The text"))
    assertEquals("The text", Marks.note(" ±45:6-7 The text "))
    // Only a key, never a first word that happens to hold a colon.
    assertEquals("Say: this", Marks.note("±Say: this"))
    assertEquals("God is One", Marks.plain("God± is One"))
  }

  @Test fun setsANotesParagraphsUnderTheirKeys() {
    val key = VerseKey(2, 3)
    assertEquals(
      listOf("2:3" to " First note.", null to "It goes on.", "2:4" to " A second note."),
      Marks.paragraphs(key, "First note.\nIt goes on.\n2:4 A second note."),
    )
    assertEquals("*2:3 First note.\n*2:4 A second.", Marks.notePlain(key, "First note.\n2:4 A second."))
  }

  @Test fun assemblesASura() {
    val sura =
      SuraText.assemble(
        rows(
          """[
            {"chapter_number":2,"verse_number":0,"arabic":"ب","english":"In the name of God"},
            {"chapter_number":2,"verse_number":1,"arabic":"الم","english":"A.L.M.±"},
            {"chapter_number":2,"verse_number":2,"arabic":"ذ","english":"This scripture is infallible"}
          ]""",
        ),
        rows("""[{"verse_number":1,"english":"±Three Categories of People"},{"verse_number":2,"english":null}]"""),
        rows("""[{"verse_number":1,"english":"±2:1 These initials remained a secret."},{"verse_number":2,"english":""}]"""),
        Translation.English,
      )
    assertEquals("In the name of God", sura.basmalah?.text)
    assertEquals(listOf(1, 2), sura.numbered.map { it.number })
    assertEquals("A.L.M.", sura.numbered.first().plain)
    assertEquals(mapOf(1 to "Three Categories of People"), sura.subtitles)
    assertEquals(mapOf(1 to listOf("These initials remained a secret.")), sura.footnotes)

    val verse = sura.numbered.first()
    assertEquals(
      "Three Categories of People\n\n[2:1] A.L.M.\n\nالم\n\n*2:1 These initials remained a secret.",
      copyText(verse, sura.subtitles[1], sura.footnotes[1].orEmpty()),
    )
  }

  @Test fun namesASuraInItsTranslationOrInEnglish() {
    val chapter =
      Chapter.from(
        rows(
          """[{"chapter_number":2,"verse_count":286,"revelation_order":87,"title_english":"The Heifer",
            "title_arabic":"البقرة","title_transliterated":"Al-Baqarah","title_turkish":"Bakara","title_french":"","title_urdu":null}]""",
        ).first() as kotlinx.serialization.json.JsonObject,
      )
    assertEquals("Bakara", chapter.title(Translation.Turkish))
    assertEquals("The Heifer", chapter.title(Translation.French))
    assertEquals("The Heifer", chapter.title(Translation.Urdu))
    assertTrue(chapter.opensWithBasmalah)
  }

  @Test fun parsesAKeyAndKnowsItsSura() {
    assertEquals(VerseKey(2, 255), VerseKey.parse("2:255"))
    assertNull(VerseKey.parse("115:1"))
    assertNull(VerseKey.parse("2:255:1"))
    assertEquals(286, VerseKey.count(2))
    assertEquals(0, VerseKey.count(115))
  }

  @Test fun groupsByWhen() {
    val zone = ZoneOffset.UTC
    val today = LocalDate.parse("2026-12-10")
    val at = { day: String -> Instant.parse("${day}T12:00:00Z") }
    val days = listOf("2026-12-10", "2026-12-09", "2026-12-05", "2026-12-03", "2026-11-15", "2026-10-02", "2025-12-25")
    val groups = byWhen(days, today, zone) { at(it) }
    assertEquals(
      listOf(
        When.Today to listOf("2026-12-10"),
        When.Yesterday to listOf("2026-12-09"),
        When.Week to listOf("2026-12-05", "2026-12-03"),
        When.Month to listOf("2026-11-15"),
        When.MonthOf(10, 2026, thisYear = true) to listOf("2026-10-02"),
        When.MonthOf(12, 2025, thisYear = false) to listOf("2025-12-25"),
      ),
      groups,
    )
  }

  /** Every table and column a read names, taken as the backend would be asked for them. */
  private class Asked : Tables {
    val columns = mutableMapOf<String, MutableSet<String>>()

    override suspend fun rows(table: String, vararg query: Pair<String, String>): JsonArray {
      val named = columns.getOrPut(table) { mutableSetOf() }
      for ((name, value) in query) {
        when (name) {
          "select" -> named += value.split(",")
          "order" -> named += value.split(",").map { it.substringBefore('.') }
          else -> named += name
        }
      }
      return JsonArray(emptyList())
    }
  }

  /**
   * The reads against the generated description of the database, the one the site compiles
   * against: a table or a column this app names and the schema lacks fails here, not on a phone.
   */
  @Test fun asksOnlyForColumnsTheSchemaHas() = runTest {
    val asked = Asked()
    val quran = NetworkQuran(asked)
    quran.chapters()
    for (translation in Translation.entries) {
      quran.sura(2, translation)
      quran.texts(listOf(VerseKey(2, 255)), translation)
    }
    val types = Repository.text("packages/db/src/types.gen.ts").lines()
    assertEquals(setOf("quran_chapters", "quran_verses", "quran_subtitles", "quran_footnotes"), asked.columns.keys)
    for ((table, columns) in asked.columns) {
      val at = types.indexOfFirst { it.contains("},\"$table\": {") }
      assertTrue("$table is in the schema", at >= 0 && types[at + 1].trim() == "Row: {")
      val has = Regex("\"(\\w+)\":").findAll(types[at + 2]).map { it.groupValues[1] }.toSet()
      assertEquals("$table lacks a column the app reads", emptySet<String>(), columns - has)
    }
  }

  /** The translations and the verse counts are the site's, read from its source. */
  @Test fun keepsTheSitesTranslationsAndVerseCounts() {
    val translations = Repository.text("packages/quran/src/translations.ts")
    val listed =
      Regex("""^ {2}(\w+): \{ label:""", RegexOption.MULTILINE)
        .findAll(translations.substringAfter("export const TRANSLATIONS = {").substringBefore("} as const"))
        .map { it.groupValues[1] }.toList()
    assertEquals(listed, Translation.entries.map { it.column })

    val keys = Repository.text("packages/quran/src/keys.ts")
    val counts =
      Regex("""\d+""").findAll(keys.substringAfter("VERSE_COUNTS: readonly number[] = [").substringBefore("];"))
        .map { it.value.toInt() }.toList()
    assertEquals(counts, VerseKey.counts)
  }
}
