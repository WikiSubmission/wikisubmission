package org.wikisubmission.android

import java.io.File
import java.nio.file.Files
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.wikisubmission.android.app.LocalStore
import org.wikisubmission.android.features.quran.Chapter
import org.wikisubmission.android.features.quran.SuraOrder
import org.wikisubmission.android.features.quran.SuraOrdering
import org.wikisubmission.android.features.quran.finds

class BookSheetTest {
  private fun chapter(number: Int, revealed: Int?) = Chapter(number, 7, revealed, "Sura $number", "", "", emptyMap())

  @Test fun revelationOrderPutsSurasWithoutOneLast() {
    val chapters = listOf(chapter(1, 5), chapter(2, 87), chapter(96, 1), chapter(3, null))
    assertEquals(listOf(96, 1, 2, 3), SuraOrder.Revelation.ordered(chapters).map { it.number })
    assertEquals(listOf(1, 2, 96, 3), SuraOrder.Standard.ordered(chapters).map { it.number })
  }

  @Test fun aNumberFindsItsOwnAndWordsFindAnyName() {
    assertTrue(finds("", 2, listOf("The Heifer")))
    assertTrue(finds("2", 2, listOf("The Heifer")))
    assertFalse(finds("2", 20, listOf("T.H.")))
    assertTrue(finds("heif", 2, listOf("The Heifer")))
    // Accents and case aside, as the iOS app's `localizedStandardContains`.
    assertTrue(finds("imran", 3, listOf("Āli-ʻImrān")))
    assertTrue(finds("FATEHAH", 1, listOf("Al-Fātehah")))
    assertFalse(finds("cow", 2, listOf("The Heifer", "Al-Baqarah")))
  }

  @Test fun theOrderIsKeptAndResetToTheBooks() {
    val file = File(Files.createTempDirectory("order").toFile(), "store.json")
    val ordering = SuraOrdering(LocalStore(file))
    ordering.set(SuraOrder.Revelation)
    assertEquals(SuraOrder.Revelation, SuraOrdering(LocalStore(file)).order.value)
    ordering.reset()
    assertEquals(SuraOrder.Standard, SuraOrdering(LocalStore(file)).order.value)
  }
}
