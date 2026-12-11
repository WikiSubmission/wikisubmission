package org.wikisubmission.android

import java.io.File
import java.io.IOException
import java.time.Instant
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.wikisubmission.android.app.LocalStore
import org.wikisubmission.android.features.quran.Bookmark
import org.wikisubmission.android.features.quran.BookmarkAccount
import org.wikisubmission.android.features.quran.Bookmarks

/** The bookmarks follow the account as the iOS app's do: up at a sign-in, in order, nothing lost offline. */
class AccountBookmarksTest {
  @get:Rule val folder = TemporaryFolder()

  private val file: File by lazy { File(folder.root, "local.json") }
  private var clock = Instant.parse("2026-12-10T08:00:00Z")

  /** The account's table, as `set_bookmark` and `remove_bookmark` keep it. */
  private class Table : BookmarkAccount {
    val rows = mutableListOf<Bookmark>()
    val calls = mutableListOf<String>()
    var reachable = true

    override suspend fun keep(bookmark: Bookmark) {
      if (!reachable) throw IOException("offline")
      calls += "set ${bookmark.ref} ${bookmark.createdAt}"
      if (rows.none { it.kind == bookmark.kind && it.ref == bookmark.ref }) rows += bookmark
    }

    override suspend fun remove(kind: Bookmark.Kind, ref: String) {
      if (!reachable) throw IOException("offline")
      calls += "remove $ref"
      rows.removeAll { it.kind == kind && it.ref == ref }
    }

    override suspend fun page(from: Int, size: Int): List<Bookmark> {
      if (!reachable) throw IOException("offline")
      return rows.sortedByDescending { Instant.parse(it.createdAt) }.drop(from).take(size)
    }
  }

  private fun TestScope.launch() = Bookmarks(LocalStore(file), this) { clock }

  private fun verse(ref: String, at: String) = Bookmark(Bookmark.Kind.Verse, ref, createdAt = at)

  @Test fun aSignInSendsTheGuestsUpWithTheirTimesAndTakesTheAccounts() = runTest {
    val table = Table().apply { rows += verse("1:1", "2026-12-09T08:00:00Z") }
    val bookmarks = launch()
    bookmarks.toggle(Bookmark.Kind.Verse, "2:255")
    clock = clock.plusSeconds(60)
    bookmarks.toggle(Bookmark.Kind.Chapter, "36")

    assertEquals(3, bookmarks.signedIn(table))
    assertEquals(listOf("36", "2:255", "1:1"), bookmarks.list.value.map { it.ref })
    assertTrue(table.calls.contains("set 2:255 2026-12-10T08:00:00Z"))
    assertEquals(emptyList<Bookmarks.Pending>(), bookmarks.pending())
  }

  @Test fun aChangeMadeOfflineWaitsAndGoesAtTheNextSync() = runTest {
    val table = Table()
    val bookmarks = launch()
    bookmarks.signedIn(table)
    table.reachable = false
    bookmarks.toggle(Bookmark.Kind.Verse, "3:7")
    advanceUntilIdle()
    assertEquals(listOf(Bookmarks.Pending(Bookmarks.Change.Add, Bookmark.Kind.Verse, "3:7")), bookmarks.pending())

    // A launch later, still the account's, and still on the phone.
    val later = launch()
    assertEquals(listOf("3:7"), later.list.value.map { it.ref })
    table.reachable = true
    later.sync(table)
    assertEquals(listOf("3:7"), table.rows.map { it.ref })
    assertEquals(emptyList<Bookmarks.Pending>(), later.pending())
  }

  @Test fun aRemovalOnTheSiteStands() = runTest {
    val table = Table()
    val bookmarks = launch()
    bookmarks.signedIn(table)
    bookmarks.toggle(Bookmark.Kind.Verse, "2:255")
    advanceUntilIdle()
    table.rows.clear()
    assertEquals(0, bookmarks.sync(table))
    assertEquals(emptyList<Bookmark>(), bookmarks.list.value)
  }

  @Test fun aQuickKeepAndLetGoLandInOrder() = runTest {
    val table = Table()
    val bookmarks = launch()
    bookmarks.signedIn(table)
    bookmarks.toggle(Bookmark.Kind.Verse, "2:255")
    bookmarks.toggle(Bookmark.Kind.Verse, "2:255")
    bookmarks.toggle(Bookmark.Kind.Verse, "2:255")
    advanceUntilIdle()
    assertEquals(listOf("set 2:255 2026-12-10T08:00:00Z", "remove 2:255", "set 2:255 2026-12-10T08:00:00Z"), table.calls)
    assertEquals(listOf("2:255"), table.rows.map { it.ref })
    assertEquals(emptyList<Bookmarks.Pending>(), bookmarks.pending())
  }

  @Test fun signingOutClearsThePhonesAndSendsNothingAfter() = runTest {
    val table = Table()
    val bookmarks = launch()
    bookmarks.signedIn(table)
    bookmarks.toggle(Bookmark.Kind.Verse, "2:255")
    advanceUntilIdle()
    bookmarks.clear()
    assertEquals(emptyList<Bookmark>(), bookmarks.list.value)
    bookmarks.toggle(Bookmark.Kind.Verse, "1:1")
    advanceUntilIdle()
    assertEquals(listOf("2:255"), table.rows.map { it.ref })
    assertEquals(emptyList<Bookmarks.Pending>(), bookmarks.pending())
  }

  @Test fun aRowReadsAsThePhoneKeepsIt() {
    val row = Json.parseToJsonElement("""{"kind":"chapter","ref":"36","note":"","tags":["Yasin"],"created_at":"2026-03-14T10:00:00.123+00:00"}""") as JsonObject
    val bookmark = Bookmark.fromRow(row)!!
    assertEquals(Bookmark.Kind.Chapter, bookmark.kind)
    assertEquals(listOf("Yasin"), bookmark.tags)
    assertEquals(Instant.parse("2026-03-14T10:00:00.123Z"), bookmark.at)
    assertEquals(null, Bookmark.fromRow(Json.parseToJsonElement("""{"kind":"surah","ref":"36","created_at":"2026-03-14T10:00:00+00:00"}""") as JsonObject))
  }
}
