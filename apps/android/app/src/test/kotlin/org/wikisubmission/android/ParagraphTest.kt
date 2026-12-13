package org.wikisubmission.android

import org.junit.Assert.assertEquals
import org.junit.Test
import org.wikisubmission.android.features.quran.Paragraph
import org.wikisubmission.android.features.quran.SuraText
import org.wikisubmission.android.features.quran.Verse

/** Reading's paragraphs keep the site's and the iOS app's rules (`gather()`). */
class ParagraphTest {
  private fun verse(n: Int, words: Int) = Verse(2, n, "", List(words) { "word" }.joinToString(" "))

  private fun firsts(text: SuraText) = Paragraph.gather(text).map { p -> p.verses.map { it.number } }

  @Test
  fun `a subtitle starts a paragraph and stands at its head`() {
    val text = SuraText(listOf(verse(1, 5), verse(2, 5), verse(3, 5)), mapOf(3 to "A heading"), emptyMap())
    assertEquals(listOf(listOf(1, 2), listOf(3)), firsts(text))
    assertEquals("A heading", Paragraph.gather(text)[1].subtitle)
  }

  @Test
  fun `a footnote ends a paragraph only once it holds sixty words`() {
    val text = SuraText(listOf(verse(1, 30), verse(2, 30), verse(3, 10), verse(4, 10)), emptyMap(), mapOf(1 to listOf("a"), 2 to listOf("b")))
    assertEquals(listOf(listOf(1, 2), listOf(3, 4)), firsts(text))
    assertEquals(2, Paragraph.gather(text)[0].footnotes.size)
  }

  @Test
  fun `a paragraph ends after a hundred and seventy words in any case`() {
    val text = SuraText((1..5).map { verse(it, 60) }, emptyMap(), emptyMap())
    assertEquals(listOf(listOf(1, 2, 3), listOf(4, 5)), firsts(text))
  }

  @Test
  fun `with texts beside it a paragraph is thirty to eighty words`() {
    val noted = SuraText(listOf(verse(1, 30), verse(2, 30), verse(3, 10)), emptyMap(), mapOf(1 to listOf("a")))
    assertEquals(listOf(listOf(1), listOf(2, 3)), Paragraph.gather(noted, paired = true).map { p -> p.verses.map { it.number } })
    val long = SuraText((1..4).map { verse(it, 40) }, emptyMap(), emptyMap())
    assertEquals(listOf(listOf(1, 2), listOf(3, 4)), Paragraph.gather(long, paired = true).map { p -> p.verses.map { it.number } })
  }

  @Test
  fun `with footnotes off none is kept and only the length ends a paragraph`() {
    val text = SuraText(listOf(verse(1, 30), verse(2, 30), verse(3, 10), verse(4, 10)), emptyMap(), mapOf(1 to listOf("a"), 2 to listOf("b")))
    val gathered = Paragraph.gather(text, notes = false)
    assertEquals(listOf(listOf(1, 2, 3, 4)), gathered.map { p -> p.verses.map { it.number } })
    assertEquals(0, gathered[0].footnotes.size)
  }

  @Test
  fun `the basmalah stands apart from the book`() {
    val text = SuraText(listOf(verse(0, 4), verse(1, 4)), emptyMap(), emptyMap())
    assertEquals(listOf(listOf(1)), firsts(text))
  }
}
