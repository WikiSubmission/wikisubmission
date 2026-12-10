package org.wikisubmission.android

import java.io.File
import java.time.Instant
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.wikisubmission.android.app.LocalStore
import org.wikisubmission.android.features.quran.Bookmark
import org.wikisubmission.android.features.quran.Bookmarks

class BookmarksTest {
  @get:Rule val folder = TemporaryFolder()

  private val file: File by lazy { File(folder.root, "local.json") }
  private var clock = Instant.parse("2026-12-10T08:00:00Z")

  /** The bookmarks as a launch finds them: a new store over the same file. */
  private fun launch() = Bookmarks(LocalStore(file)) { clock }

  @Test fun keepsAVerseAcrossARestart() {
    val first = launch()
    assertTrue(first.toggle(Bookmark.Kind.Verse, "2:255"))
    assertTrue(first.isKept(Bookmark.Kind.Verse, "2:255"))

    val second = launch()
    assertEquals(listOf("2:255"), second.list.value.map { it.ref })
    assertEquals(clock, second.list.value.single().at)
  }

  @Test fun letsGoOnASecondPress() {
    val bookmarks = launch()
    bookmarks.toggle(Bookmark.Kind.Verse, "2:255")
    assertFalse(bookmarks.toggle(Bookmark.Kind.Verse, "2:255"))
    assertTrue(launch().list.value.isEmpty())
  }

  @Test fun listsTheLatestFirst() {
    val bookmarks = launch()
    bookmarks.toggle(Bookmark.Kind.Verse, "1:1")
    clock = clock.plusSeconds(60)
    bookmarks.toggle(Bookmark.Kind.Verse, "36:1")
    assertEquals(listOf("36:1", "1:1"), bookmarks.list.value.map { it.ref })
    assertEquals(listOf("36:1", "1:1"), launch().list.value.map { it.ref })
  }

  /** The record is the table's row and the site's guest copy: `{kind, ref, note, tags, created_at}`. */
  @Test fun writesTheSharedShape() {
    launch().toggle(Bookmark.Kind.Verse, "2:255")
    val contents = Json.parseToJsonElement(file.readText()).jsonObject
    assertEquals(1, contents.getValue("version").jsonPrimitive.content.toInt())
    val row = contents.getValue("bookmarks").jsonArray.single().jsonObject
    assertEquals(setOf("kind", "ref", "note", "tags", "created_at"), row.keys)
    assertEquals("verse", row.getValue("kind").jsonPrimitive.content)
    assertEquals("2:255", row.getValue("ref").jsonPrimitive.content)
    assertEquals("", row.getValue("note").jsonPrimitive.content)
    assertEquals("2026-12-10T08:00:00Z", row.getValue("created_at").jsonPrimitive.content)
  }

  @Test fun refusesAReferenceTheTableWould() {
    val bookmarks = launch()
    for (ref in listOf("2:0", "115:1", "02:255", "2:255:1", "2", "")) {
      assertFalse(ref, bookmarks.toggle(Bookmark.Kind.Verse, ref))
    }
    assertTrue(bookmarks.list.value.isEmpty())
    assertTrue(Bookmark.isValid(Bookmark.Kind.Chapter, "114"))
    assertFalse(Bookmark.isValid(Bookmark.Kind.Chapter, "115"))
    assertTrue(Bookmark.isValid(Bookmark.Kind.Appendix, "38"))
    assertTrue(Bookmark.isValid(Bookmark.Kind.Work, "quran-the-final-testament"))
    assertFalse(Bookmark.isValid(Bookmark.Kind.Work, "Not A Slug"))
  }

  /** What another build or the iOS app's shape may hold reads, and what does not hold is dropped. */
  @Test fun readsWhatItCanAndDropsTheRest() {
    file.writeText(
      """
      {"version":1,"place":{"label":"Tucson"},"bookmarks":[
        {"kind":"verse","ref":"2:255","note":null,"tags":["light"],"created_at":"2026-12-01T10:00:00Z"},
        {"kind":"verse","ref":"2:255","created_at":"2026-12-02T10:00:00Z"},
        {"kind":"chapter","ref":"36","note":"","tags":[],"created_at":"2026-12-03T10:00:00.500Z"},
        {"kind":"verse","ref":"115:1","created_at":"2026-12-03T10:00:00Z"},
        {"kind":"scroll","ref":"1","created_at":"2026-12-03T10:00:00Z"},
        {"kind":"verse","ref":"3:1","created_at":"yesterday"}
      ]}
      """.trimIndent(),
    )
    val bookmarks = launch()
    assertEquals(listOf("36", "2:255"), bookmarks.list.value.map { it.ref })
    assertEquals(listOf("light"), bookmarks.list.value.last().tags)
    assertEquals("", bookmarks.list.value.last().note)

    // A record this build does not know is kept as it stands when the file is written.
    bookmarks.toggle(Bookmark.Kind.Verse, "1:1")
    val contents = Json.parseToJsonElement(file.readText()).jsonObject
    assertEquals("Tucson", contents.getValue("place").jsonObject.getValue("label").jsonPrimitive.content)
    assertEquals(3, contents.getValue("bookmarks").jsonArray.size)
  }

  @Test fun startsEmptyOverAFileThatDoesNotRead() {
    file.writeText("{ not json")
    assertTrue(launch().list.value.isEmpty())
  }
}
