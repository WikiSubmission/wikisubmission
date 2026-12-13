package org.wikisubmission.android

import org.junit.Assert.assertEquals
import org.junit.Test
import org.wikisubmission.android.features.quran.Additional
import org.wikisubmission.android.features.quran.BookEdition
import org.wikisubmission.android.features.quran.ReaderChoices
import org.wikisubmission.android.features.quran.ReadingMode
import org.wikisubmission.android.features.quran.Translation
import org.wikisubmission.android.features.quran.book

class BookEditionTest {
  @Test fun `an edition is keyed as the site spells it`() {
    assertEquals("english", BookEdition(Translation.English, arabic = false).key)
    assertEquals("turkish+arabic", BookEdition(Translation.Turkish, arabic = true).key)
  }

  @Test fun `the book carries the arabic only where the page shows it`() {
    assertEquals(BookEdition(Translation.English, true), ReaderChoices(mode = ReadingMode.Verses, additional = listOf(Additional.Arabic)).book)
    assertEquals(BookEdition(Translation.English, false), ReaderChoices(mode = ReadingMode.Verses, additional = emptyList()).book)
    assertEquals(BookEdition(Translation.English, false), ReaderChoices(mode = ReadingMode.Reading, additional = listOf(Additional.Arabic)).book)
    assertEquals(BookEdition(Translation.English, true), ReaderChoices(mode = ReadingMode.Reading, pairs = listOf(Additional.Arabic)).book)
    assertEquals(BookEdition(Translation.French, true), ReaderChoices(mode = ReadingMode.Reading, primary = Translation.French, original = true).book)
  }
}
