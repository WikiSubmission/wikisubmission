package org.wikisubmission.android

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.wikisubmission.android.features.assistant.AssistantClient
import org.wikisubmission.android.features.search.RankedHit
import org.wikisubmission.android.features.search.RankedPlace
import org.wikisubmission.android.features.search.ResultKind
import org.wikisubmission.android.features.search.SearchQuery
import org.wikisubmission.android.features.topics.Subject
import org.wikisubmission.android.features.topics.SubjectKind

/** The ranked search's reading and order, as the iOS app's `RankedHit` and the site's `byScope` set them. */
class RankedTest {
  private fun hit(source: String, section: String?, score: Double, kind: String = "excerpt", from: String? = null, text: String = "words") =
    RankedHit(source, section, "$source $score", null, null, score, listOf(RankedPlace("$source$score", AssistantClient.Source(kind, "", from = from), "", text)))

  @Test
  fun scriptureLeadsWhenItComesNearTheClosest() {
    val bodies = RankedHit.byBody(listOf(hit("books", "books", 0.8), hit("quran", "scripture", 0.65, "verse")))
    assertEquals(listOf("scripture", "books"), bodies.map { it.first })
    val far = RankedHit.byBody(listOf(hit("books", "books", 0.9), hit("quran", "scripture", 0.6, "verse")))
    assertEquals(listOf("books", "scripture"), far.map { it.first })
  }

  @Test
  fun appendicesNeverStandAheadOfScripture() {
    val bodies = RankedHit.byBody(listOf(hit("appendices", "scripture", 0.9, "appendix"), hit("books", "books", 0.7), hit("quran", "scripture", 0.4, "verse")))
    assertEquals(listOf("books", "scripture", "appendices"), bodies.map { it.first })
    val scoped = RankedHit.inScope(listOf(hit("appendices", "scripture", 0.9, "appendix"), hit("quran", "scripture", 0.5, "verse")))
    assertEquals(listOf("quran", "appendices"), scoped.map { it.source })
  }

  @Test
  fun aBodyHoldsMoreOnceASourceGaveItsFew() {
    assertTrue(RankedHit.holdsMore(List(3) { hit("books", "books", 0.5 - it / 10.0) }))
    assertFalse(RankedHit.holdsMore(listOf(hit("books", "books", 0.5), hit("talks", "books", 0.4))))
  }

  @Test
  fun aResultIsSetAsItsSourceLives() {
    assertEquals(ResultKind.Verse, hit("quran", "scripture", 1.0, "verse").kind)
    assertEquals(ResultKind.Footnote, hit("quran", "scripture", 1.0, "verse", text = "Verse words Footnotes: *2:3 a ⟦note⟧").kind)
    assertEquals(ResultKind.Document, hit("appendices", "scripture", 1.0, "appendix").kind)
    assertEquals(ResultKind.Recording, hit("talks", "archives", 1.0, from = "recording").kind)
    assertEquals(ResultKind.Issue, hit("sp", "archives", 1.0, from = "newsletter").kind)
    assertEquals(ResultKind.Book, hit("books", "books", 1.0, from = "book").kind)
    assertEquals("appendices", hit("appendices", "scripture", 1.0).body)
    assertEquals("other", hit("x", null, 1.0).body)
  }

  @Test
  fun aHitIsReadFromTheService() {
    val json =
      Json.parseToJsonElement(
        """{"source":"books","section":"books","title":"A book","credit":"An author","score":0.6,"places":[{"id":"p","at":{"kind":"excerpt","label":"A book","from":"book","url":"/library/work/a?page=3"},"locator":"Page 3","text":"t"}]}""",
      ).jsonObject
    val read = RankedHit.of(json)!!
    assertEquals("An author", read.credit)
    assertEquals("/library/work/a?page=3", read.places.single().at.url)
    assertEquals(ResultKind.Book, read.kind)
  }

  @Test
  fun aWindowKeepsWholeSentencesAroundTheMatch() {
    val text = "One sentence first. " + "filler ".repeat(40) + "ends here. The ⟦match⟧ stands in this sentence. And one more."
    val window = SearchQuery.window(text)
    assertTrue(window.startsWith("... The ⟦match⟧"))
    assertTrue(window.endsWith("And one more."))
    assertEquals("short and ⟦whole⟧", SearchQuery.window("short and ⟦whole⟧"))
  }

  @Test
  fun aWindowCuttingAMatchStillMarksIt() {
    val text = "⟦" + "word ".repeat(50).trim() + "⟧"
    val window = SearchQuery.window(text)
    assertTrue(window.startsWith("⟦"))
    assertTrue(window.endsWith("⟧ ..."))
  }

  @Test
  fun aNoteMatchedAloneIsTheNote() {
    val (note, isNote) = SearchQuery.versePreview("The verse itself. Footnote: *2:238 All five ⟦prayers⟧")
    assertTrue(isNote)
    assertEquals("All five ⟦prayers⟧", SearchQuery.droppingKey(note))
    assertFalse(SearchQuery.versePreview("The ⟦verse⟧ itself. Footnote: a note").second)
  }

  @Test
  fun topicsAreNamedByTheWords() {
    fun subject(title: String, positions: Int = 1) = Subject(title.lowercase(), title, SubjectKind.Topic, positions, 0, 0)
    val all = listOf(subject("Contact Prayers", 5), subject("Prayer"), subject("The Messenger of the Covenant"), subject("Zakat"))
    assertEquals(listOf("Contact Prayers", "Prayer"), SearchQuery.topicsNamed(all, "contact prayers").map { it.title })
    assertEquals(listOf("Zakat"), SearchQuery.topicsNamed(all, "zakat").map { it.title })
    assertTrue(SearchQuery.topicsNamed(all, "go").isEmpty())
  }
}
