package org.wikisubmission.android

import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.wikisubmission.android.backend.Tables
import org.wikisubmission.android.features.quran.DayVerse
import org.wikisubmission.android.features.quran.DayVerses
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.android.features.topics.TopicReads
import org.wikisubmission.android.offline.Kept
import org.wikisubmission.android.offline.reading

/** The last answer of a read stands in when the read fails, and at once with no connection. */
class KeptTest {
  @get:Rule val folder = TemporaryFolder()

  private fun json(text: String): JsonElement = Json.parseToJsonElement(text)

  @Test fun keepsAnAnswerAndGivesItBackWhenTheReadFails() = runTest {
    val kept = Kept(folder.root)
    assertEquals(json("""[{"a":1}]"""), kept.read("one") { json("""[{"a":1}]""") })
    assertEquals(json("""[{"a":1}]"""), kept.read("one") { throw IOException("offline") })
    // A newer answer takes the copy's place.
    assertEquals(json("""[{"a":2}]"""), kept.read("one") { json("""[{"a":2}]""") })
    assertEquals(json("""[{"a":2}]"""), kept.read("one") { throw IOException("offline") })
  }

  @Test fun aFailureWithNothingKeptIsTheFailure() = runTest {
    val kept = Kept(folder.root)
    try {
      kept.read("none") { throw IOException("offline") }
      fail("the failure should stand")
    } catch (failed: IOException) {
      assertEquals("offline", failed.message)
    }
    // One read's copy is never another's.
    kept.read("one") { json("[1]") }
    try {
      kept.read("two") { throw IOException("offline") }
      fail("another read's copy answered")
    } catch (failed: IOException) {
      assertEquals("offline", failed.message)
    }
  }

  @Test fun withNoConnectionTheCopyAnswersWithoutAsking() = runTest {
    var online = true
    var asked = 0
    val kept = Kept(folder.root, online = { online })
    kept.read("one") { asked++; json("[1]") }
    online = false
    assertEquals(json("[1]"), kept.read("one") { asked++; json("[2]") })
    assertEquals(1, asked)
    // With none kept the read is still made, since the system may be wrong about the network.
    assertEquals(json("[3]"), kept.read("other") { asked++; json("[3]") })
    assertEquals(2, asked)
  }

  @Test fun aCancelledReadStaysCancelled() = runTest {
    val kept = Kept(folder.root)
    kept.read("one") { json("[1]") }
    try {
      kept.read("one") { throw CancellationException("left") }
      fail("a cancelled read gave the copy")
    } catch (cancelled: CancellationException) {
      assertEquals("left", cancelled.message)
    }
  }

  @Test fun aNameIsMadeSafeForAFile() {
    val kept = Kept(folder.root)
    assertEquals("library-topic-the_soul.json", kept.file("library-topic-the_soul").name)
    // A root's letters, a slash and a dot are escaped, and stay apart from one another.
    val root = kept.file("root-\u0631\u062D\u0645").name
    assertTrue(root, root.matches(Regex("root-(%[0-9A-F]{2})+\\.json")))
    assertNotEquals(kept.file("root-\u0631\u062D\u0645").name, kept.file("root-\u0631\u062D\u0646").name)
    assertEquals("a%2F%2E%2E%2Fb.json", kept.file("a/../b").name)
    assertEquals(folder.root, kept.file("a/../b").parentFile)
    // A name too long for a file is kept under its digest, each its own.
    val long = kept.file("x".repeat(400)).name
    assertEquals(64 + ".json".length, long.length)
    assertNotEquals(long, kept.file("x".repeat(401)).name)
  }

  @Test fun pruneRemovesWhatWasNotWrittenInItsLife() = runTest {
    var now = 1_000_000_000_000L
    val kept = Kept(folder.root, now = { now })
    kept.read("old") { json("[1]") }
    now += Kept.LIFE / 2
    kept.read("young") { json("[2]") }
    now += Kept.LIFE / 2 + 1
    kept.prune()
    assertFalse(kept.file("old").exists())
    assertTrue(kept.file("young").exists())
    // Read again with a connection, a copy is written again and stays.
    kept.read("young") { json("[2]") }
    now += Kept.LIFE - 1
    kept.prune()
    assertTrue(kept.file("young").exists())
  }

  @Test fun anAccountsCopiesAreItsOwn() = runTest {
    var who: String? = "a"
    val kept = Kept(folder.root, owner = { who })
    kept.read("library-topic-mercy", account = true) { json("""{"private":true}""") }
    assertTrue(kept.file("library-topic-mercy", "a").exists())
    assertFalse(kept.file("library-topic-mercy").exists())
    // The account reads its own copy back; a guest and another account are never given it.
    assertEquals(json("""{"private":true}"""), kept.read("library-topic-mercy", account = true) { throw IOException("offline") })
    for (other in listOf(null, "b")) {
      who = other
      assertTrue(runCatching { kept.read("library-topic-mercy", account = true) { throw IOException("offline") } }.exceptionOrNull() is IOException)
    }
    // A guest's read of the same is the public's, kept where anyone's is.
    who = null
    kept.read("library-topic-mercy", account = true) { json("""{"private":false}""") }
    assertEquals(json("""{"private":false}"""), kept.read("library-topic-mercy", account = true) { throw IOException("offline") })
    who = "a"
    assertEquals(json("""{"private":true}"""), kept.read("library-topic-mercy", account = true) { throw IOException("offline") })
    // A read that is nobody's own stays in the shared folder whoever is signed in.
    kept.read("root-x") { json("[1]") }
    assertTrue(kept.file("root-x").exists())
  }

  @Test fun anAnswerThatLandsAfterTheReaderChangedIsNeitherKeptNorShown() = runTest {
    var who: String? = "a"
    val kept = Kept(folder.root, owner = { who })
    // Signed out while the read ran: the account's answer goes nowhere.
    assertTrue(runCatching { kept.read("t", account = true) { who = null; json("""{"private":true}""") } }.exceptionOrNull() is Kept.OwnerChanged)
    assertFalse(kept.file("t", "a").exists())
    assertFalse(kept.file("t").exists())
    // Signed in while a guest's read ran: what came back may be the account's, so it is not filed as anyone's.
    assertTrue(runCatching { kept.read("t", account = true) { who = "b"; json("""{"private":true}""") } }.exceptionOrNull() is Kept.OwnerChanged)
    assertFalse(kept.file("t").exists())
    assertFalse(kept.file("t", "b").exists())
    // A read that failed as the reader changed gives no one's copy.
    who = "a"
    kept.read("t", account = true) { json("[1]") }
    assertTrue(runCatching { kept.read("t", account = true) { who = null; throw IOException("offline") } }.exceptionOrNull() is Kept.OwnerChanged)
  }

  @Test fun onlyTheAccountSignedInKeepsItsCopies() = runTest {
    var who: String? = "a"
    var now = 1_000_000_000_000L
    val kept = Kept(folder.root, owner = { who }, now = { now })
    kept.read("t", account = true) { json("[1]") }
    kept.read("shared") { json("[0]") }
    who = "b"
    kept.read("t", account = true) { json("[2]") }
    kept.keepOnly("b")
    assertFalse(kept.file("t", "a").exists())
    assertTrue(kept.file("t", "b").exists())
    // An account's copies age as the shared ones do.
    now += Kept.LIFE + 1
    kept.prune()
    assertFalse(kept.file("t", "b").exists())
    assertFalse(kept.file("shared").exists())
    // Signed out, every account's go, and what anyone may read stays.
    kept.read("t", account = true) { json("[2]") }
    kept.read("shared") { json("[0]") }
    kept.keepOnly(null)
    assertFalse(kept.file("t", "b").exists())
    assertTrue(kept.file("shared").exists())
  }

  @Test fun theTablesAreReadAsWhoeverIsSignedIn() = runTest {
    class Named(val name: String, val refuses: Int? = null) : Tables {
      var asked = 0

      override suspend fun rows(table: String, vararg query: Pair<String, String>): JsonArray {
        asked++
        refuses?.let { throw org.wikisubmission.android.backend.RestException(it, "refused") }
        return json("""["$name"]""").jsonArray
      }

      override suspend fun call(function: String, arguments: JsonObject): JsonArray = rows(function)

      override suspend fun value(function: String, arguments: JsonObject): JsonElement = rows(function)
    }
    val open = Named("public")
    var account: Tables? = null
    val tables = org.wikisubmission.android.backend.AccountTables(open) { account }
    // A guest reads as the public does.
    assertEquals(json("""["public"]"""), tables.rows("library_works"))
    // A member reads as the account, by table, function and value alike.
    account = Named("member")
    assertEquals(json("""["member"]"""), tables.rows("library_works"))
    assertEquals(json("""["member"]"""), tables.call("library_topic_lines", JsonObject(emptyMap())))
    assertEquals(json("""["member"]"""), tables.value("library_topic", JsonObject(emptyMap())))
    assertEquals(1, open.asked)
    // A token the backend no longer takes reads as the public does; any other refusal stands.
    account = Named("expired", refuses = 401)
    assertEquals(json("""["public"]"""), tables.rows("library_works"))
    account = Named("failing", refuses = 500)
    assertTrue(runCatching { tables.rows("library_works") }.exceptionOrNull() is org.wikisubmission.android.backend.RestException)
    assertEquals(2, open.asked)
  }

  @Test fun aFileIsAskedForAsTheAccountOnlyOfTheSiteThatKeepsIt() {
    val site = "https://wikisubmission.org"
    val file = "https://wikisubmission.org/library/file/01a1/Book.pdf"
    assertEquals("Bearer abc", org.wikisubmission.android.backend.fileBearer(file, site, "abc"))
    // Signed out, or for an address elsewhere, the request carries nothing.
    assertNull(org.wikisubmission.android.backend.fileBearer(file, site, null))
    assertNull(org.wikisubmission.android.backend.fileBearer(file, site, ""))
    assertNull(org.wikisubmission.android.backend.fileBearer("https://example.com/library/file/01a1/Book.pdf", site, "abc"))
    assertNull(org.wikisubmission.android.backend.fileBearer("https://wikisubmission.org.example.com/x.pdf", site, "abc"))
    assertNull(org.wikisubmission.android.backend.fileBearer("not an address", site, "abc"))
  }

  @Test fun aReaderWithoutCopiesReadsAsBefore() = runTest {
    val none: Kept? = null
    assertEquals(json("[1]"), none.reading("one") { json("[1]") })
  }

  /** The tables answering every read alike, until told to fail. */
  private class Answers(private val rows: String, private val value: String = "null") : Tables {
    var fails = false

    override suspend fun rows(table: String, vararg query: Pair<String, String>): JsonArray {
      if (fails) throw IOException("offline")
      return Json.parseToJsonElement(rows).jsonArray
    }

    override suspend fun call(function: String, arguments: JsonObject): JsonArray = rows(function)

    override suspend fun value(function: String, arguments: JsonObject): JsonElement {
      if (fails) throw IOException("offline")
      return Json.parseToJsonElement(value)
    }
  }

  @Test fun theDaysVerseStandsWithNoConnection() = runTest {
    val tables = Answers("""[{"theme":"Patience","verse_id":"2:153"}]""")
    val days = DayVerses(tables, Kept(folder.root))
    assertEquals(DayVerse("Patience", VerseKey(2, 153)), days.today())
    tables.fails = true
    assertEquals(DayVerse("Patience", VerseKey(2, 153)), days.today())
    // With none kept, a failed read still gives none, and the front draws its own.
    assertNull(DayVerses(tables, Kept(folder.newFolder())).today())
  }

  @Test fun theSubjectsLinesAndATopicsPageStandWithNoConnection() = runTest {
    val tables = Answers("""[{"slug":"mercy","line":"God's mercy encompasses all things."}]""", """{"slug":"mercy","title":"Mercy","kind":"theme"}""")
    val topics = TopicReads(tables, Kept(folder.root))
    assertEquals(mapOf("mercy" to "God's mercy encompasses all things."), topics.lines())
    assertEquals("Mercy", topics.page("mercy")?.title)
    tables.fails = true
    assertEquals(mapOf("mercy" to "God's mercy encompasses all things."), topics.lines())
    assertEquals("Mercy", topics.page("mercy")?.title)
    // Another topic, never opened, has nothing kept.
    assertTrue(runCatching { topics.page("justice") }.isFailure)
  }
}
