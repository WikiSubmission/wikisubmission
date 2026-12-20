package org.wikisubmission.android

import org.junit.Assert.assertEquals
import org.junit.Test
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.android.features.search.ChosenResult

/** What Search's chosen results copy and ask, as the iOS app's `ChosenResult` and the site's selection set them. */
class ChosenResultTest {
  @Test
  fun `sets a verse's subtitle before it and its footnote after, other passages last`() {
    val text =
      ChosenResult.text(
        listOf(
          ChosenResult.passage("a1", "Appendix 1, One of the Great Miracles", "The Quran is characterized."),
          ChosenResult.footnote(VerseKey(2, 255), "A note."),
          ChosenResult.verse(VerseKey(2, 255), "The verse."),
          ChosenResult.subtitle(VerseKey(2, 255), "The Footstool"),
          ChosenResult.verse(VerseKey(1, 1), "First."),
        )
      )
    assertEquals(
      listOf(
        "[1:1] First.",
        "The Footstool",
        "[2:255] The verse.",
        "*2:255 A note.",
        "Appendix 1, One of the Great Miracles\n\nThe Quran is characterized.",
      ).joinToString("\n\n"),
      text,
    )
  }

  @Test
  fun `names every kind chosen in a question, the book's own first`() {
    assertEquals(
      "Explain verse 2:255, the footnote to 2:255, and Appendix 1.",
      ChosenResult.question(
        listOf(
          ChosenResult.passage("a1", "Appendix 1", "Words."),
          ChosenResult.verse(VerseKey(2, 255), ""),
          ChosenResult.footnote(VerseKey(2, 255), "A note."),
        )
      ),
    )
    assertEquals("Explain verses 2:255-256.", ChosenResult.question(listOf(ChosenResult.verse(VerseKey(2, 256), ""), ChosenResult.verse(VerseKey(2, 255), ""))))
  }
}
