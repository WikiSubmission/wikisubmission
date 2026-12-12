package org.wikisubmission.android

import java.io.File
import java.time.Instant
import java.time.ZoneId
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.wikisubmission.android.app.LocalStore
import org.wikisubmission.android.app.Route
import org.wikisubmission.android.backend.RestException
import org.wikisubmission.android.features.assistant.Conversations
import org.wikisubmission.android.features.history.Ago
import org.wikisubmission.android.features.history.History
import org.wikisubmission.android.features.history.HistoryAccount
import org.wikisubmission.android.features.history.HistoryKind
import org.wikisubmission.android.features.history.HistoryRules
import org.wikisubmission.android.features.history.RecentEntry
import org.wikisubmission.android.features.history.SearchEntry
import org.wikisubmission.android.features.history.Visit
import org.wikisubmission.android.features.history.readableSlug
import org.wikisubmission.android.features.history.route

/** History keeps by the iOS app's rules (`HistoryTests`), on the phone and toward the account. */
class HistoryTest {
  @get:Rule val folder = TemporaryFolder()
  private var clock = Instant.parse("2026-12-11T08:00:00Z")
  private val zone = ZoneId.of("UTC")

  private fun launch(recents: List<String> = emptyList()) =
    History(LocalStore(File(folder.root, "history.json")), CoroutineScope(Dispatchers.Unconfined), recents = { recents }) { clock }

  private fun visit(kind: HistoryKind, ref: String, at: Instant = clock, id: String = "v-$ref") = Visit(id, kind, ref, at, at, 10)

  @Test fun aSuraIsFinishedOnlyReadFromItsOpening() {
    val near = Visit("a", HistoryKind.Chapter, "2", clock, clock, 600, progress = 1.0, reached = "286", began = "280")
    assertFalse(near.isFinished(286))
    assertTrue(near.copy(began = "14").isFinished(286))
    assertFalse(near.copy(began = "16").isFinished(286))
    assertEquals("2:280-286", near.verseRange)
    assertEquals("2:7", near.copy(began = "7", reached = "7").verseRange)
  }

  @Test fun howFarOnlyGrowsAndWhereItBeganIsTheLowest() {
    var v = visit(HistoryKind.Chapter, "2")
    v = v.reach(0.5, "140").reach(0.2, "50")
    assertEquals(0.5, v.progress!!, 0.0)
    assertEquals("140", v.reached)
    assertEquals("50", v.began)
  }

  @Test fun aVisitCarriesOnWithinHalfAnHour() {
    val old = visit(HistoryKind.Chapter, "2", clock.minusSeconds(29 * 60))
    assertEquals(old, HistoryRules.continuing(listOf(old), HistoryKind.Chapter, "2", clock))
    assertNull(HistoryRules.continuing(listOf(old.copy(lastAt = clock.minusSeconds(31 * 60))), HistoryKind.Chapter, "2", clock))
  }

  @Test fun aRowSaysHowLongAgo() {
    assertEquals(Ago.JustNow, Ago.since(clock.minusSeconds(30), clock, zone))
    assertEquals(Ago.Minutes(5), Ago.since(clock.minusSeconds(300), clock, zone))
    assertEquals(Ago.Hours(2), Ago.since(clock.minusSeconds(7200), clock, zone))
    assertEquals(Ago.Yesterday, Ago.since(clock.minusSeconds(86_400), clock, zone))
    assertEquals(Ago.Day(java.time.LocalDate.of(2025, 12, 1), true), Ago.since(Instant.parse("2025-12-01T10:00:00Z"), clock, zone))
  }

  @Test fun aVisitOpensWhereItWasLeft() {
    val sura = Visit("a", HistoryKind.Chapter, "2", clock, clock, 60, progress = 0.4, reached = "120", began = "1")
    assertEquals(Route.Sura(2, 120), sura.route(286))
    assertEquals(Route.Sura(2, null), sura.copy(progress = 1.0, reached = "286").route(286))
    assertEquals(Route.Sura(2, 255), visit(HistoryKind.Verse, "2:255").route(null))
    assertEquals(Route.Document(19, 12), visit(HistoryKind.Appendix, "19").copy(reached = "block:12").route(null))
    val work = visit(HistoryKind.Work, "the-computer-speaks-e23e4f5a6b")
    assertEquals(Route.Work(work.ref), work.route(null))
    assertEquals(Route.Work(work.ref, page = 7), work.copy(reached = "page:7").route(null))
    assertEquals(Route.Work(work.ref, at = 95), work.copy(reached = "t:95").route(null))
    assertEquals("The computer speaks", readableSlug("the-computer-speaks-e23e4f5a6b"))
  }

  @Test fun recentHoldsEachThingAndSearchOnceTheLatestFirst() {
    val a = visit(HistoryKind.Chapter, "2", clock.minusSeconds(10), "1")
    val b = visit(HistoryKind.Chapter, "2", clock.minusSeconds(100), "2")
    val s = SearchEntry("s", "Mercy", "", clock)
    val again = SearchEntry("t", "mercy", "", clock.minusSeconds(500))
    assertEquals(listOf("s", "1"), RecentEntry.latest(listOf(a, b), listOf(s, again), paused = false).map { it.id })
    assertTrue(RecentEntry.latest(listOf(a), listOf(s), paused = true).isEmpty())
  }

  @Test fun recentHoldsTheChatsAmongTheRestAndAlonePaused() {
    val a = visit(HistoryKind.Chapter, "2", clock.minusSeconds(100), "1")
    val id = java.util.UUID.fromString("00000000-0000-0000-0000-000000000001")
    val chat = Conversations.Row(id, "Mercy", clock.minusSeconds(10), null)
    assertEquals(listOf(id.toString(), "1"), RecentEntry.latest(listOf(a), emptyList(), paused = false, chats = listOf(chat)).map { it.id })
    assertEquals(listOf(id.toString()), RecentEntry.latest(listOf(a), emptyList(), paused = true, chats = listOf(chat)).map { it.id })
  }

  @Test fun aChatsQuestionsOnADayAreOneRowTheLatestFirst() {
    val one = java.util.UUID.fromString("00000000-0000-0000-0000-000000000001")
    val two = java.util.UUID.fromString("00000000-0000-0000-0000-000000000002")
    val zone = ZoneId.of("UTC")
    val day = Instant.parse("2026-12-11T12:00:00Z")
    val asked = listOf(
      Triple(one, "And then?", day),
      Triple(two, "Why fast?", day.minusSeconds(60)),
      Triple(one, "What is mercy?", day.minusSeconds(120)),
      Triple(one, "Yesterday's", day.minusSeconds(86_400)),
    )
    val rows = Conversations.gather(asked, zone)
    assertEquals(listOf("And then?", "Why fast?", "Yesterday's"), rows.map { it.latest })
    assertEquals(listOf(2, 1, 1), rows.map { it.count })
  }

  @Test fun aGuestsHistoryStaysOnThePhoneAndForgets() {
    val history = launch(recents = listOf("mercy", "Abraham"))
    assertEquals(listOf("mercy", "Abraham"), history.searches.value.map { it.query })
    history.record(visit(HistoryKind.Chapter, "36"))
    history.record(visit(HistoryKind.Chapter, "999"))
    history.recordSearch("mercy")
    assertEquals(2, history.searches.value.size)
    val again = launch()
    assertEquals(listOf("36"), again.visits.value.map { it.ref })
    assertEquals(2, again.searches.value.size)
    again.forget(History.Part.All, clock.minusSeconds(60))
    assertTrue(again.visits.value.isEmpty())
    again.setPaused(true)
    again.record(visit(HistoryKind.Verse, "2:255"))
    assertTrue(again.visits.value.isEmpty())
  }

  @Test fun signingInSendsTheGuestsUpAndKeepsWhatWasRefusedOutright() = runBlocking {
    val history = launch()
    history.record(visit(HistoryKind.Chapter, "36"))
    history.record(visit(HistoryKind.Verse, "2:255"))
    val account = Fake()
    history.signedIn(account)
    assertEquals(listOf("v-36", "v-2:255"), account.sent.map { it["p_id"]!!.jsonPrimitive.content }.sortedDescending().reversed().sortedBy { if (it == "v-36") 0 else 1 })
    assertTrue(account.sent.all { it["p_client"]!!.jsonPrimitive.content == "android" })
    // What the account answered stands, the phone's sent copies gone from its file.
    assertEquals(setOf("36", "2:255"), history.visits.value.map { it.ref }.toSet())
    history.signedOut()
    assertTrue(history.visits.value.isEmpty() && launch().visits.value.isEmpty())
  }

  @Test fun aSendTheAccountCouldNotReachWaitsForTheNext() = runBlocking {
    val history = launch()
    val account = Fake(reachable = false)
    history.signedIn(account)
    history.record(visit(HistoryKind.Chapter, "36"))
    account.reachable = true
    history.refresh()
    assertEquals(listOf("v-36"), account.sent.map { it["p_id"]!!.jsonPrimitive.content })
  }

  private inner class Fake(var reachable: Boolean = true) : HistoryAccount {
    override val user = "u1"
    val sent = mutableListOf<JsonObject>()
    val kept = mutableListOf<Visit>()

    override suspend fun call(function: String, arguments: JsonObject) {
      if (!reachable) throw java.io.IOException("offline")
      if (function == "record_reading") {
        sent += arguments
        kept.removeAll { it.id == arguments["p_id"]!!.jsonPrimitive.content }
        kept += Visit.from(JsonObject(arguments.mapKeys { it.key.removePrefix("p_") }.filterKeys { it != "client" }))!!
      }
    }

    override suspend fun visits(): List<Visit>? = if (reachable) kept.toList() else null

    override suspend fun searches(): List<SearchEntry>? = if (reachable) emptyList() else null

    override suspend fun paused(): Boolean? = if (reachable) false else null
  }
}
