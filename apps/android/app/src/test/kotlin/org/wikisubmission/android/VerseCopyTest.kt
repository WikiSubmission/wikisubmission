package org.wikisubmission.android

import org.junit.Assert.assertEquals
import org.junit.Test
import org.wikisubmission.android.features.quran.VerseCopy
import org.wikisubmission.android.features.quran.VerseKey

class VerseCopyTest {
  @Test fun namesRunsAsTheSiteDoes() {
    assertEquals("112:1", VerseCopy.label(listOf(VerseKey(112, 1))))
    assertEquals("112:1-2", VerseCopy.label(listOf(VerseKey(112, 2), VerseKey(112, 1))))
    assertEquals("2:255-257 and 3:7", VerseCopy.label(listOf(VerseKey(3, 7), VerseKey(2, 256), VerseKey(2, 255), VerseKey(2, 257))))
    assertEquals("1:1, 1:3, and 1:5-6", VerseCopy.label(listOf(VerseKey(1, 1), VerseKey(1, 3), VerseKey(1, 5), VerseKey(1, 6))))
  }

  @Test
  fun versesFoundBySearchCopyInTheBooksOrder() {
    val found = listOf(VerseKey(43, 32) to "The mercy from your Lord", VerseKey(2, 157) to "blessings and mercy")
    assertEquals("[2:157] blessings and mercy\n\n[43:32] The mercy from your Lord", VerseCopy.pairs(found))
  }
}
