package org.wikisubmission.android

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.wikisubmission.android.app.LocalStore
import org.wikisubmission.android.features.quran.Bookmark
import org.wikisubmission.android.features.quran.Bookmarks
import org.wikisubmission.android.features.quran.ReaderChoices
import org.wikisubmission.android.features.quran.ReaderSettings
import org.wikisubmission.android.features.quran.RecentReads
import org.wikisubmission.android.features.quran.VerseKey
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import org.wikisubmission.android.features.history.History

/** Reset clears what the iOS app's Reset clears, on the phone and in what is shown, and keeps the bookmarks. */
class ResetTest {
  @get:Rule val folder = TemporaryFolder()
  private lateinit var file: File

  @Before
  fun setUp() {
    file = File(folder.root, "local.json")
  }

  @Test
  fun `reset clears the settings and history and keeps the bookmarks`() {
    val store = LocalStore(file)
    val bookmarks = Bookmarks(store)
    val settings = ReaderSettings(store)
    val recent = RecentReads(store)
    val history = History(LocalStore(File(folder.root, "history.json")), CoroutineScope(Dispatchers.Unconfined))
    bookmarks.toggle(Bookmark.Kind.Verse, "2:255")
    settings.update { it.copy(repeats = true, footnotes = false) }
    recent.add(VerseKey(2, 255))
    history.recordSearch("mercy")

    settings.reset()
    recent.reset()
    history.signedOut()

    assertEquals(ReaderChoices(), settings.choices.value)
    assertTrue(recent.all.value.isEmpty() && history.searches.value.isEmpty())
    val again = LocalStore(file)
    assertEquals(ReaderChoices(), ReaderSettings(again).choices.value)
    assertTrue(RecentReads(again).all.value.isEmpty() && History(LocalStore(File(folder.root, "history.json")), CoroutineScope(Dispatchers.Unconfined)).searches.value.isEmpty())
    assertEquals(listOf("2:255"), Bookmarks(again).list.value.map { it.ref })
    val kept = file.readText()
    assertFalse(kept.contains("reader_settings") || kept.contains("recent_reads") || kept.contains("recent_searches"))
  }
}
