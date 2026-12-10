package org.wikisubmission.android

import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.jsonArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.wikisubmission.android.backend.Tables
import org.wikisubmission.android.features.quran.NetworkQuran
import org.wikisubmission.android.features.quran.Translation
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.android.features.quran.VerseNote
import org.wikisubmission.android.features.quran.VerseStudy
import org.wikisubmission.android.features.quran.Word

class VerseStudyTest {
  private fun rows(json: String): JsonArray = Json.parseToJsonElement(json).jsonArray

  @Test
  fun `words keep their order and a missing gloss`() {
    val words =
      Word.from(
        rows(
          """[{"verse_number":255,"arabic":["a","b","c"],"transliterated":["x","y",null],"glosses":["one",null,"three"],"roots":[null,null,null]}]""",
        ),
      )
    assertEquals(listOf("a", "b", "c"), words.map { it.arabic })
    assertEquals(listOf("one", null, "three"), words.map { it.gloss })
    assertEquals("", words[2].transliterated)
  }

  @Test
  fun `a verse with no words has none`() {
    assertTrue(Word.from(rows("[]")).isEmpty())
  }

  @Test
  fun `a note reads its related verses and topics`() {
    val notes =
      VerseNote.from(
        rows("""[{"verse_id":"2:255","gist":"God alone.","related":["3:2","20:110","bad"],"topics":["Intercession",""]}]"""),
      )
    val note = notes.getValue(VerseKey(2, 255))
    assertEquals(listOf(VerseKey(3, 2), VerseKey(20, 110)), note.related)
    assertEquals(listOf("Intercession"), note.topics)
    assertEquals("God alone.", note.gist)
  }

  /** The tables answering each read by its table, as a stand-in for the backend. */
  private class Book(private val answers: Map<String, String>) : Tables {
    val asked = mutableListOf<String>()

    override suspend fun rows(table: String, vararg query: Pair<String, String>): JsonArray {
      asked += table
      val answer = answers[table] ?: error("no answer for $table")
      return Json.parseToJsonElement(answer).jsonArray
    }
  }

  @Test
  fun `a study reads the words, the note and the related verses`() = runTest {
    val book =
      Book(
        mapOf(
          "rpc/quran_chapter_words" to """[{"verse_number":255,"arabic":["a"],"transliterated":["x"],"glosses":["one"]}]""",
          "quran_verse_notes" to """[{"verse_id":"2:255","gist":"G","related":["3:2"],"topics":[]},{"verse_id":"3:2","gist":"Its gist","related":[],"topics":[]}]""",
          "quran_verses" to """[{"verse_id":"3:2","english":"GOD: there is no god except He"}]""",
        ),
      )
    val study = VerseStudy.read(NetworkQuran(book), VerseKey(2, 255), Translation.English)
    assertEquals(1, study.words.size)
    assertEquals(listOf(VerseKey(3, 2)), study.note?.related)
    assertEquals("GOD: there is no god except He", study.relatedTexts[VerseKey(3, 2)])
    assertEquals("Its gist", study.gists[VerseKey(3, 2)])
  }

  @Test
  fun `a study keeps what it read when a part fails`() = runTest {
    val book = Book(mapOf("quran_verse_notes" to "[]"))
    val study = VerseStudy.read(NetworkQuran(book), VerseKey(2, 255), Translation.English)
    assertTrue(study.words.isEmpty())
    assertNull(study.note)
  }
}
