package org.wikisubmission.android.features.search

import org.wikisubmission.android.features.quran.Marks
import org.wikisubmission.android.features.quran.VerseCopy
import org.wikisubmission.android.features.quran.VerseKey

/**
 * One result chosen while choosing among Search's results, as the iOS app's `ChosenResult` and the
 * site's `ChosenItem`: a verse, a subtitle or a footnote, each where it stands in the book; or any
 * other passage found (the introduction, an appendix, a recording, a book, a newsletter, an
 * article), by its title. What Copy, Share, Text and Ask take of them is [text] and [question].
 */
data class ChosenResult(
  /** One verse found twice (as a ranked result and in the word search) is one choice. */
  val id: String,
  /** Where it stands in the book; null for a passage outside it. */
  val key: VerseKey?,
  val part: Part?,
  /** What a question names it: a passage's title, or the part's own words for a verse's. */
  val name: String,
  /** Its words as Copy takes them. */
  val text: String,
) {
  /** What it is in the book, in the order the book prints the parts of one verse. */
  enum class Part { Subtitle, Verse, Footnote }

  val isVerse: Boolean get() = part == Part.Verse

  companion object {
    fun verse(key: VerseKey, words: String) =
      ChosenResult("verse $key", key, Part.Verse, "verse $key", VerseCopy.pairs(listOf(key to words)))

    fun subtitle(key: VerseKey, words: String) =
      ChosenResult("subtitle $key $words", key, Part.Subtitle, "the subtitle at $key", Marks.plain(words))

    fun footnote(key: VerseKey, words: String) =
      ChosenResult("footnote $key $words", key, Part.Footnote, "the footnote to $key", Marks.notePlain(key, Marks.plain(words)))

    /** A passage outside the book's verses: its title, then its words. */
    fun passage(id: String, title: String, words: String) =
      ChosenResult("passage $id", null, null, title, "$title\n\n${Marks.plain(words)}")

    /**
     * The chosen as one text: the book's own first, in its order whatever the order they were
     * chosen in, a verse's subtitle before it and its footnote after; then every other passage in
     * the order it was chosen; a blank line between each.
     */
    fun text(chosen: List<ChosenResult>): String = ordered(chosen).joinToString("\n\n") { it.text }

    /**
     * What SubmissionAI is asked: the verses alone as the reader asks about them, else every one
     * named in that order ("Explain verse 2:255, the footnote to 2:255, and Appendix 1.").
     */
    fun question(chosen: List<ChosenResult>): String {
      val verses = chosen.filter { it.isVerse }.mapNotNull { it.key }
      val label = VerseCopy.label(verses)
      if (verses.size == chosen.size) return if (verses.size == 1) "Explain verse $label." else "Explain verses $label."
      val names = buildList {
        if (verses.isNotEmpty()) add(if (verses.size == 1) "verse $label" else "verses $label")
        addAll(ordered(chosen.filter { !it.isVerse }).map { it.name })
      }
      val listed =
        when (names.size) {
          1 -> names[0]
          2 -> "${names[0]} and ${names[1]}"
          else -> names.dropLast(1).joinToString(", ") + ", and " + names.last()
        }
      return "Explain $listed."
    }

    private fun ordered(chosen: List<ChosenResult>): List<ChosenResult> {
      val book = chosen.filter { it.key != null }.sortedWith(compareBy({ it.key!!.chapter }, { it.key!!.verse }, { it.part }))
      return book + chosen.filter { it.key == null }
    }
  }
}
