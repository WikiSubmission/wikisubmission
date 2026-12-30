package org.wikisubmission.android

import java.io.File
import java.text.Bidi
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.wikisubmission.android.app.LocalStore
import org.wikisubmission.android.features.quran.Chapter
import org.wikisubmission.android.features.quran.Translation
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.android.features.history.History
import org.wikisubmission.android.features.search.SearchQuery
import org.wikisubmission.android.features.search.SearchQuery.Reference
import org.wikisubmission.android.features.search.SearchResults
import org.wikisubmission.android.features.search.Suggestion

/** A query is read as the site and the iOS app read it (`SearchQuery`, `Suggestion.list`). */
class SearchQueryTest {
  private companion object {
    /** The left-to-right isolate and the mark that ends it. */
    const val ISOLATES = "\u2066\u2069"
  }

  @get:Rule val folder = TemporaryFolder()

  private val heifer = Chapter(2, 286, 87, "The Heifer", "البقرة", "Al-Baqarah", mapOf(Translation.Turkish to "Düve"))

  @Test
  fun `references read in every spelling the site takes`() {
    assertEquals(Reference(2, 255, 255), SearchQuery.reference("2:255"))
    assertEquals(Reference(1, 1, 7), SearchQuery.reference("1:1-7"))
    assertEquals(Reference(97, 5, 5), SearchQuery.reference("97 5"))
    assertEquals(Reference(2, 255, 255), SearchQuery.reference(" 2.255 "))
    assertNull(SearchQuery.reference("115:1"))
    assertNull(SearchQuery.reference("2:7-3"))
  }

  @Test
  fun `a passage's range reads left to right after a name written from the right`() {
    // The names are Persian, spelled by code point so that this file reads one way.
    val plain = "\u0645\u0637\u0644\u0642, 112:1-4"
    val heading = Reference(112, 1, 4).heading("\u0645\u0637\u0644\u0642")
    assertEquals(plain, heading.filterNot { it in ISOLATES })
    assertTrue(drawn(heading).contains("112:1-4"))
    // The label alone after the name is what read from the right.
    assertTrue(drawn(plain).contains("4-112:1"))
    assertTrue(drawn(Reference(2, 255, 255).heading("\u06AF\u0648\u0633\u0627\u0644\u0647")).contains("2:255"))
    assertEquals("The Heifer, 2:284-286", drawn(Reference(2, 284, 286).heading("The Heifer")))
    assertEquals("1:1-7", drawn(Reference(1, 1, 7).heading(null)))
  }

  /** A line's characters in the order they are drawn, left to right, its isolates dropped. */
  private fun drawn(text: String): String {
    val bidi = Bidi(text, Bidi.DIRECTION_DEFAULT_LEFT_TO_RIGHT)
    val levels = ByteArray(text.length) { bidi.getLevelAt(it).toByte() }
    val chars = text.map { it.toString() }.toTypedArray<Any>()
    Bidi.reorderVisually(levels, 0, chars, 0, chars.size)
    return chars.joinToString("").filterNot { it in ISOLATES }
  }

  @Test
  fun `several references are passages, one key alone is not`() {
    assertEquals(listOf(Reference(2, 255, 255), Reference(3, 18, 19)), SearchQuery.passages("2:255, 3:18-19"))
    assertNull(SearchQuery.passages("2:255"))
    assertEquals(listOf(Reference(1, 1, 7)), SearchQuery.passages("1:1-7"))
  }

  @Test
  fun `what is named outright opens with no search`() {
    assertEquals(Suggestion.Verse(VerseKey(5, 3)), SearchQuery.destination("5:3"))
    assertEquals(Suggestion.Sura(9), SearchQuery.destination("9:130"))
    assertEquals(Suggestion.Sura(36), SearchQuery.destination("36"))
    assertEquals(Suggestion.Appendix(19), SearchQuery.destination("Appendix 19"))
    assertNull(SearchQuery.destination("mercy"))
  }

  @Test
  fun `the words are at most twelve and none when too short`() {
    assertEquals(emptyList<String>(), SearchQuery.words("a"))
    assertEquals(listOf("god's", "\"mercy\""), SearchQuery.words("God's \"Mercy\""))
    assertEquals(12, SearchQuery.words((1..20).joinToString(" ") { "w$it" }).size)
    assertEquals(listOf("mercy"), SearchQuery.shown(listOf("\"mercy\"")))
  }

  @Test
  fun `the field offers the search, the word alone and the suras named`() {
    assertEquals(
      listOf(Suggestion.Search("heifer"), Suggestion.Ask("heifer"), Suggestion.Word("heifer"), Suggestion.Sura(2)),
      Suggestion.list("heifer", listOf(heifer)),
    )
    assertEquals(listOf(Suggestion.Search("düve"), Suggestion.Ask("düve"), Suggestion.Word("düve"), Suggestion.Sura(2)), Suggestion.list("düve", listOf(heifer)))
    // A question is asked first and searched second.
    assertEquals(listOf(Suggestion.Ask("why do we fast"), Suggestion.Search("why do we fast")), Suggestion.list("why do we fast", emptyList()).take(2))
    assertEquals(Suggestion.Ask("what is zakat"), Suggestion.list("what is zakat", emptyList()).first())
    assertEquals(listOf(Suggestion.Verse(VerseKey(2, 255)), Suggestion.Sura(2)), Suggestion.list("2:255", emptyList()))
    assertEquals(listOf(Suggestion.Passage(Reference(1, 1, 7)), Suggestion.Sura(1)), Suggestion.list("1:1-7", emptyList()))
  }

  @Test
  fun `words read as a question as the iOS app reads them`() {
    assert(SearchQuery.asksQuestion("patience?"))
    assert(SearchQuery.asksQuestion("How should I pray"))
    assert(!SearchQuery.asksQuestion("how to"))
    assert(!SearchQuery.asksQuestion("the cow and the calf"))
  }

  @Test
  fun `words that name no topic are asked as the site asks them`() {
    assertEquals("What does the Quran teach about solar eclipse?", SearchQuery.askTopic("  solar   eclipse "))
    assertEquals("why do we fast", SearchQuery.askTopic("why do we fast"))
    assertEquals("patience?", SearchQuery.askTopic("patience?"))
  }

  @Test
  fun `a hit loses its marks and a footnote its key`() {
    val rows = Json.parseToJsonElement("""[{"chapter_number":2,"verse_number":1,"body":"±2:1 These initials","score":10,"total":7}]""").jsonArray
    val hit = SearchResults.hits(rows).single()
    assertEquals(VerseKey(2, 1), hit.key)
    assertEquals("These initials", hit.body)
    assertEquals(7, hit.total)
  }

  @Test
  fun `the words are found folded, curly quotes as straight`() {
    assertEquals(listOf(6..10, 15..19), SearchQuery.ranges("God’s Mercy is mercy", listOf("mercy")))
    assertEquals(listOf(0..4), SearchQuery.ranges("God’s way", listOf("god's")))
  }

  @Test
  fun `a search is kept in history once within two minutes, from two letters`() {
    var clock = java.time.Instant.parse("2026-12-11T08:00:00Z")
    val file = File(folder.root, "history.json")
    val history = History(LocalStore(file), kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.Unconfined)) { clock }
    history.recordSearch("m")
    history.recordSearch("mercy")
    history.recordSearch("Mercy")
    clock = clock.plusSeconds(180)
    history.recordSearch("mercy")
    assertEquals(listOf("mercy", "mercy"), History(LocalStore(file), kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.Unconfined)).searches.value.map { it.query })
    history.forget(History.Part.Searches)
    assertEquals(emptyList<String>(), history.searches.value.map { it.query })
  }

}
