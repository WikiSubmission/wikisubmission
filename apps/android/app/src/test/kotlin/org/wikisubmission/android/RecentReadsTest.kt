package org.wikisubmission.android

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.wikisubmission.android.app.LocalStore
import org.wikisubmission.android.features.quran.Bookmark
import org.wikisubmission.android.features.quran.Bookmarks
import org.wikisubmission.android.features.quran.RecentReads
import org.wikisubmission.android.features.quran.VerseKey

/** The recent reads keep the iOS app's rule: one place a sura, the latest first, eight at most. */
class RecentReadsTest {
  @get:Rule val folder = TemporaryFolder()
  private lateinit var file: File

  @Before
  fun setUp() {
    file = File(folder.root, "local.json")
  }

  @Test
  fun `a sura read again moves to the head at its new verse`() {
    val recent = RecentReads(LocalStore(file))
    recent.add(VerseKey(2, 255))
    recent.add(VerseKey(18, 9))
    recent.add(VerseKey(2, 286))
    assertEquals(listOf(VerseKey(2, 286), VerseKey(18, 9)), recent.all.value)
  }

  @Test
  fun `no more than eight are kept`() {
    val recent = RecentReads(LocalStore(file))
    for (sura in 1..10) recent.add(VerseKey(sura, 1))
    assertEquals((10 downTo 3).map { VerseKey(it, 1) }, recent.all.value)
  }

  @Test
  fun `they are read back after a restart beside the bookmarks`() {
    val store = LocalStore(file)
    Bookmarks(store).toggle(Bookmark.Kind.Verse, "4:1")
    RecentReads(store).add(VerseKey(36, 12))
    val again = LocalStore(file)
    assertEquals(listOf(VerseKey(36, 12)), RecentReads(again).all.value)
    assertEquals(1, Bookmarks(again).list.value.size)
  }
}
