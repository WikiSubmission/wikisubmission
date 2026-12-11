package org.wikisubmission.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.wikisubmission.android.features.quran.Bookmark
import org.wikisubmission.android.features.quran.BookmarkFilter

class BookmarkFilterTest {
  private val at = "2026-12-11T08:00:00Z"
  private val all = listOf(
    Bookmark(Bookmark.Kind.Verse, "112:1", "The one and only", listOf("Oneness"), at),
    Bookmark(Bookmark.Kind.Verse, "2:255", "", listOf("Throne"), at),
    Bookmark(Bookmark.Kind.Chapter, "36", "", listOf("Oneness"), at),
  )
  private val words = mapOf("112:1" to "Proclaim, He is the One", "2:255" to "Al-Kursî")

  private fun shown(filter: BookmarkFilter, query: String) = filter.shown(query) { listOf(it.ref, words[it.ref].orEmpty()) }.map { it.ref }

  @Test fun findsByWordsNoteAndTagIgnoringCaseAndMarks() {
    val filter = BookmarkFilter(all, null, null)
    assertEquals(listOf("112:1"), shown(filter, "only"))
    assertEquals(listOf("2:255"), shown(filter, "kursi"))
    assertEquals(listOf("112:1", "36"), shown(filter, "#oneness"))
    assertEquals(listOf("112:1"), shown(filter, "oneness proclaim"))
  }

  @Test fun aKindOrTagNoLongerHeldFallsBackToAll() {
    val tagged = BookmarkFilter(all, Bookmark.Kind.Chapter, "Oneness")
    assertEquals(listOf("36"), shown(tagged, ""))
    val gone = BookmarkFilter(all, Bookmark.Kind.Appendix, "Patience")
    assertNull(gone.tag)
    assertNull(gone.kind)
    assertEquals(3, shown(gone, "").size)
  }
}
