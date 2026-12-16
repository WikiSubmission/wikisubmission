package org.wikisubmission.android

import org.junit.Assert.assertEquals
import org.junit.Test
import org.wikisubmission.android.features.quran.NoteReference
import org.wikisubmission.android.features.quran.NoteReference.Appendix
import org.wikisubmission.android.features.quran.NoteReference.Cited
import org.wikisubmission.android.features.quran.NoteReference.Introduction
import org.wikisubmission.android.features.quran.VerseKey

/** A footnote's references are read as the iOS app's `NoteReference` reads them. */
class NoteReferenceTest {
  private fun links(text: String, chapter: Int = 2) = NoteReference.cut(text, chapter).filterNot { it is NoteReference.Plain }

  @Test
  fun `the cut keeps every character in order`() {
    val text = "See Appendices 1, 2, 24, and 26, and 3:54-55. The meaning is in Verse 2."
    assertEquals(text, NoteReference.cut(text, 2).joinToString("") { it.text })
  }

  @Test
  fun `each appendix of a list is its own link`() {
    assertEquals(
      listOf(Appendix(1, "1"), Appendix(2, "2"), Appendix(24, "24"), Appendix(26, "26")),
      links("(see Appendices 1, 2, 24, and 26)"),
    )
  }

  @Test
  fun `keys and ranges open their first verse, a bare verse the note's own sura`() {
    assertEquals(listOf(Cited(VerseKey(3, 54), "3:54-55"), Cited(VerseKey(2, 2), "2")), links("(3:54-55) as Verse 2 says"))
  }

  @Test
  fun `a key before a colon links, a time of three parts does not`() {
    assertEquals(listOf(Cited(VerseKey(2, 51), "2:51")), links("2:51: \"when we summoned Moses for forty nights\""))
    assertEquals(emptyList<NoteReference>(), links("It runs 1:02:33 in all."))
  }

  @Test
  fun `a list carries its sura to the keys that leave it out`() {
    assertEquals(listOf(Cited(VerseKey(21, 73), "21:73"), Cited(VerseKey(22, 78), "22:78"), Cited(VerseKey(22, 77), "77")), links("(21:73, 22:78, 77)"))
  }

  @Test
  fun `a key no sura has and the bible's citations stay plain`() {
    assertEquals(emptyList<NoteReference>(), links("9:128 and Matthew 5:17 and John 3:16, 4:2"))
  }

  @Test
  fun `the introduction is a link`() {
    assertEquals(listOf(Introduction("Introduction")), links("See the Introduction."))
  }
}
