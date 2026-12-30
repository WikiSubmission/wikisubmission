package org.wikisubmission.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.wikisubmission.android.design.deal
import org.wikisubmission.android.features.assistant.AiText
import org.wikisubmission.android.features.assistant.Allowance
import org.wikisubmission.android.features.assistant.AllowanceStore
import org.wikisubmission.android.features.assistant.Conversations
import org.wikisubmission.android.features.assistant.AssistantClient
import org.wikisubmission.android.features.assistant.AssistantClient.Part
import org.wikisubmission.android.features.assistant.ChatSession
import org.wikisubmission.android.features.assistant.ChatSubject
import org.wikisubmission.android.features.assistant.Scopes
import org.wikisubmission.android.features.assistant.Scope
import org.wikisubmission.android.features.assistant.WorkScope
import org.wikisubmission.android.features.quran.VerseKey
import java.time.Instant
import java.time.ZoneOffset
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject

class AssistantTest {
  @Test fun aKeptSearchSaysWhereItRan() {
    val scopes = listOf(Scope(Scope.EVERYTHING, "Everything", ""), Scope("scripture", "Scripture", ""))
    assertEquals("Scripture", Scopes.label("scripture", scopes, "Communities"))
    // The communities' own search is none of the Library's sections, and is named for itself.
    assertEquals("Communities", Scopes.label(Scopes.COMMUNITIES, scopes, "Communities"))
    // A section since removed reads as Everything, as the iOS app's row does.
    assertEquals("Everything", Scopes.label("gone", scopes, "Communities"))
  }

  @Test fun aSendThatEndsWithoutAnAnswerWaitsForTheOneBeingWritten() {
    val busy = AssistantClient.Refusal(error = "limit", reason = "busy", retryAfter = 2.0)
    val lost = AssistantClient.Refusal.unanswered
    val answered = AssistantClient.Refusal(error = "input", message = "That message has its answer already.")
    fun stored(status: String) = Conversations.Stored(3, ChatSession.ASSISTANT, "The answer", emptyList(), status, false)
    val whole = Conversations.Kept(asked = true, answer = stored("done"))
    val cut = Conversations.Kept(asked = true, answer = stored("stopped"))
    val writing = Conversations.Kept(asked = true, answer = null)
    val never = Conversations.Kept(asked = false, answer = null)
    val next = ChatSession::next

    // A guest's send, or a conversation that could not be read: held, it goes again after the
    // service's wait; lost, it stands with Try again.
    assertEquals(ChatSession.Next.Again(2_000), next(busy, null, 0, false))
    assertEquals(ChatSession.Next.Again(1_000), next(busy.copy(retryAfter = 0.2), null, 0, false))
    assertEquals(ChatSession.Next.Stand, next(lost, null, 0, false))

    // Its own first answer still being written: looked for again, whichever way the send ended.
    assertEquals(ChatSession.Next.Look, next(busy, writing, 10_000, false))
    assertEquals(ChatSession.Next.Look, next(lost, writing, 10_000, false))

    // The answer kept whole stands, also for a send told it is answered already.
    assertEquals(ChatSession.Next.Show(whole.answer!!), next(busy, whole, 10_000, false))
    assertEquals(ChatSession.Next.Show(whole.answer!!), next(lost, whole, 10_000, false))
    assertEquals(ChatSession.Next.Show(whole.answer!!), next(answered, whole, 10_000, false))

    // Cut short, it stands for a lost connection, and is asked again where the reader is waiting on a send.
    assertEquals(ChatSession.Next.Show(cut.answer!!), next(lost, cut, 10_000, false))
    assertEquals(ChatSession.Next.Again(2_000), next(busy, cut, 10_000, false))

    // A question that never arrived is held by another answer: it goes again, and a lost one stands.
    assertEquals(ChatSession.Next.Again(2_000), next(busy, never, 10_000, false))
    assertEquals(ChatSession.Next.Stand, next(lost, never, 10_000, false))

    // Nothing is waited for past the longest the service holds a reader, which a deeper answer doubles.
    assertEquals(ChatSession.Next.Stand, next(busy, writing, 150_000, false))
    assertEquals(ChatSession.Next.Look, next(busy, writing, 150_000, true))
    assertEquals(ChatSession.Next.Stand, next(lost, writing, 300_000, true))

    // Any other refusal stands as it is.
    assertEquals(ChatSession.Next.Stand, next(AssistantClient.Refusal(error = "limit", reason = "member_daily"), null, 0, false))
  }

  @Test fun aSourceNumberAloneDoesNotMakeAVerseItsFootnote() {
    val reply = AssistantClient.part("""{"type":"done","text":"Answer","sources":[{"kind":"verse","label":"2:1","chapter":2,"verse":1,"footnote":1},{"kind":"verse","label":"2:1","chapter":2,"verse":1,"footnote":2,"note":true}]}""") as Part.Done
    assertEquals(listOf(false, true), reply.sources.map { it.isVerseNote })
  }

  @Test fun readsTheStreamLineByLine() {
    assertEquals(Part.Text("In the name"), AssistantClient.part("""{"type":"text","text":"In the name"}"""))
    assertEquals(Part.Reset, AssistantClient.part("""{"type":"reset"}"""))
    val done = AssistantClient.part("""{"type":"done","text":"All.","seal":"s1","sources":[{"kind":"verse","label":"2:255","chapter":2,"verse":255,"footnote":1},{"kind":"appendix","label":"Appendix 1","number":1,"block":3}]}""") as Part.Done
    assertEquals("All.", done.text)
    assertEquals("s1", done.sealed)
    assertEquals(VerseKey(2, 255), done.sources[0].verseKey)
    assertEquals(1, done.sources[0].footnote)
    assertEquals(3, done.sources[1].block)
    assertNull(done.sources[1].verseKey)
    assertEquals(Part.FollowUps(listOf("Why?", "How?")), AssistantClient.part("""{"type":"followups","questions":["Why?","How?"]}"""))
    assertNull(AssistantClient.part(""))
    assertNull(AssistantClient.part("""{"type":"something new"}"""))
    assertNull(AssistantClient.part("not json"))
  }

  @Test fun readsARefusalInTheStream() {
    val part = AssistantClient.part("""{"type":"error","error":"limit","reason":"deep_daily","resetsAt":"2026-12-12T00:00:00Z"}""") as Part.Refused
    assertTrue(part.refusal.deepSpent)
    assertTrue(part.refusal.limited)
    assertFalse(part.refusal.retryable)
    assertEquals(java.time.Instant.parse("2026-12-12T00:00:00Z"), part.refusal.reset)
  }

  @Test fun saysWhatToDoAfterARefusal() {
    assertTrue(AssistantClient.Refusal(reason = "guest_daily").asksSignIn)
    assertTrue(AssistantClient.Refusal(reason = "burst", retryAfter = 12.0).retryable)
    assertFalse(AssistantClient.Refusal(reason = "burst").limited)
    assertTrue(AssistantClient.Refusal.unanswered.retryable)
    assertFalse(AssistantClient.Refusal(error = "declined").retryable)
    assertFalse(AssistantClient.Refusal(error = "input").retryable)
    assertNull(AssistantClient.Refusal(resetsAt = "soon").reset)
  }

  @Test fun namesTheVerseOrSuraAFirstQuestionIsAbout() {
    val verse: (String) -> String = { "About verse $it: " }
    val sura: (String) -> String = { "About sura $it: " }
    val key = VerseKey(2, 255)
    assertEquals("About verse 2:255: What is the throne?", ChatSession.naming("What is the throne?", key, null, true, verse, sura))
    assertEquals("Is 2:255 literal?", ChatSession.naming("Is 2:255 literal?", key, null, true, verse, sura))
    assertEquals("Later", ChatSession.naming("Later", key, null, false, verse, sura))
    assertEquals("About sura 78: Summary?", ChatSession.naming("Summary?", null, 78, true, verse, sura))
    assertTrue(ChatSession.names("Is Sura 78 about the Day?", 78))
    assertFalse(ChatSession.names("sura 780", 78))
    assertFalse(ChatSession.names("sura 78:1", 78))
    assertFalse(ChatSession.names("Is 2:2550 there?", key))
    assertFalse(ChatSession.names("12:255", key))
  }

  @Test fun cutsTheAddressesOutOfAWorksText() {
    assertEquals(
      listOf("See " to false, "https://example.org/a/2:255" to true, ". Then (" to false, "https://example.org/b" to true, ")." to false),
      AiText.addresses("See https://example.org/a/2:255. Then (https://example.org/b)."),
    )
    assertEquals(
      listOf("https://en.wikipedia.org/wiki/Caliph_(title)" to true, ", and 2:255." to false),
      AiText.addresses("https://en.wikipedia.org/wiki/Caliph_(title), and 2:255."),
    )
    assertEquals(listOf("No address here." to false), AiText.addresses("No address here."))
  }

  @Test fun cutsTheFootnotesOutOfARun() {
    val pieces = AiText.footnotes("God is one¹ and near¹².")
    assertEquals(listOf(null, 1, null, 12, null), pieces.map { it.note })
    assertEquals("God is one", pieces[0].text)
  }

  /** The cases of the site's `ai-markup.test.ts`. */
  @Test fun readsACitationAloneAsItsVerses() {
    fun cards(text: String) = AiText.verseCards(text)?.keys?.map { it.toString() }
    assertEquals(listOf("20:71"), cards("(20:71)"))
    assertEquals(listOf("20:71"), cards("(20:71)."))
    assertEquals(listOf("20:71", "20:72", "20:73"), cards("(20:71-73)"))
    assertEquals(listOf("2:255", "3:18"), cards("(2:255, 3:18; 2:255)"))
    for (text in listOf("He said so (20:71).", "20:71", "(20:136)", "(115:1)", "(20:73-71)", "(2:1-6)", "(2:1-3, 3:1-3)")) assertEquals(text, null, cards(text))
  }

  @Test fun readsTheWordsQuotedAfterACitationAsMarked() {
    for (text in listOf("(20:71) \"without my permission\"", "(20:71) \u201Cwithout my permission\u201D.", "(20:71). \u00ABwithout my permission\u00BB"))
      assertEquals(text, AiText.VerseCards(listOf(VerseKey(20, 71)), "without my permission"), AiText.verseCards(text))
    for (text in listOf("(20:71) \"Never\", they said.", "(20:71) without", "(20:71) \"without", "(115:1) \"a\"")) assertNull(text, AiText.verseCards(text))
  }

  @Test fun holdsACardStillBeingWritten() {
    for (part in listOf("(", "(20:", "(20:71", "(20:71)", "(20:71-", "(20:71) \"I will", "(20:71) \"I will\"")) assertEquals(part, "Before.", AiText.withoutOpenCard("Before.\n\n$part"))
    for (whole in listOf("Before.\n\n(20:71)\n\nThey", "Before (20:71)", "Before.\n\n(as", "Before.\n\n(20:71) says")) assertEquals(whole, AiText.withoutOpenCard(whole))
  }

  @Test fun waitsAtTheFirstCardWhoseVerseIsNotRead() {
    val blocks = AiText.blocks("One.\n\n(20:71) \"I will\"\n\nTwo (3:18).\n\n(20:72-73)\n\nThree.")
    val keys = (71..73).map { VerseKey(20, it) }
    assertEquals(keys, AiText.cardsIn(blocks))
    assertEquals(1, AiText.upToUnreadCard(blocks, emptySet()).size)
    assertEquals(3, AiText.upToUnreadCard(blocks, keys.take(2).toSet()).size)
    assertEquals(blocks, AiText.upToUnreadCard(blocks, keys.toSet()))
  }

  @Test fun readsALinkedWork() {
    val runs = AiText.runs("See [Submitters Perspective](/library/work/sp?t=30) and **this**.")
    assertEquals("Submitters Perspective", runs[1].text)
    assertEquals("/library/work/sp?t=30", runs[1].link)
    assertTrue(runs[3].bold)
  }

  @Test fun dealsTheWallIntoRowsNearOneLength() {
    val rows = deal(listOf("a long question here", "short", "mid one", "tiny", "another long one"), 3)
    assertEquals(3, rows.size)
    assertEquals(5, rows.sumOf { it.size })
    assertEquals(listOf(listOf("only")), deal(listOf("only"), 3))
    assertTrue(deal(emptyList(), 3).isEmpty())
  }

  @Test fun readsTheDaysAllowanceAndHowNearItsLimitIs() {
    val day = Allowance.of(Json.parseToJsonElement("""{"messages":20,"deeper":5,"messagesUsed":18,"deeperUsed":1,"resetsAt":"2026-12-12T00:00:00Z"}""").jsonObject)!!
    assertEquals(2, day.messagesLeft)
    // Each deeper answer is a message too, so never more are left than messages.
    assertEquals(2, day.deeperLeft)
    assertEquals(Allowance.Level.Low, day.level)
    assertEquals(Instant.parse("2026-12-12T00:00:00Z"), day.resetsAt)
    assertEquals(Allowance.Level.Half, day.copy(messagesUsed = 12).level)
    assertEquals(Allowance.Level.Ample, day.copy(messagesUsed = 0).level)
    assertEquals(Allowance.Level.Low, day.copy(messagesUsed = 25).level)
    assertEquals(0, day.copy(messagesUsed = 25).messagesLeft)
    assertNull(Allowance.of(Json.parseToJsonElement("""{"error":"limit"}""").jsonObject))
  }

  @Test fun saysWhenTheDayTurns() {
    val words = AllowanceStore.Words("now", "in <1m", { "in ${it}m" }, { h, m -> "in ${h}h ${m}m" })
    val at = Instant.parse("2026-12-12T00:00:00Z")
    fun said(secondsBefore: Long) = AllowanceStore.describe(at, at.minusSeconds(secondsBefore), ZoneOffset.UTC, words).substringBefore(",")
    assertEquals("now", said(0))
    assertEquals("in <1m", said(30))
    assertEquals("in 5m", said(5 * 60))
    assertEquals("in 3h 12m", said(3 * 3600 + 12 * 60))
  }

  @Test fun readsAConversationsRowAndTidiesItsTitle() {
    val row = Conversations.Row.of(Json.parseToJsonElement("""{"id":"0B6A4B3E-2F6C-4F7E-9A51-3C2D1E0F9A88","title":"Arabic","updated_at":"2026-12-11T19:00:00.123456+00:00","share_id":null}""").jsonObject)!!
    assertEquals("0b6a4b3e-2f6c-4f7e-9a51-3c2d1e0f9a88", row.id.toString())
    assertEquals(Instant.parse("2026-12-11T19:00:00.123456Z"), row.updatedAt)
    assertNull(row.shareId)
    assertNull(Conversations.Row.of(Json.parseToJsonElement("""{"title":"no id"}""").jsonObject))
    assertEquals("Why Arabic", Conversations.tidy("  Why \n  Arabic "))
    assertEquals(Conversations.TITLE_LIMIT, Conversations.tidy("a".repeat(300)).length)
  }

  @Test fun findsTheSubjectAQuestionWasSentWith() {
    val sent = ChatSession.naming("What does the throne mean?", VerseKey(2, 255), null, true, ChatSubject::verseLead, ChatSubject::suraLead)
    assertEquals("About verse 2:255: What does the throne mean?", sent)
    assertEquals(ChatSubject.Verse(VerseKey(2, 255)) to "What does the throne mean?", ChatSubject.split(sent))
    assertEquals(ChatSubject.Sura(78) to "What is it about?", ChatSubject.split("About sura 78: What is it about?"))
    // A sura's number is read whole, never with leading zeros or past 114.
    assertNull(ChatSubject.split("About sura 078: What is it about?"))
    assertNull(ChatSubject.split("About sura 115: What is it about?"))
    assertNull(ChatSubject.split("About verse 2:255: "))
    assertNull(ChatSubject.split("What does 2:255 say?"))
    // A work comes first, as the service draws on it alone; then a verse, then a sura.
    val work = WorkScope("w1", "Submitters Perspective")
    assertEquals(ChatSubject.Work(work), ChatSubject.of(work, VerseKey(1, 1), 1))
    assertEquals(ChatSubject.Verse(VerseKey(1, 1)), ChatSubject.of(null, VerseKey(1, 1), 1))
    assertEquals(ChatSubject.Sura(1), ChatSubject.of(null, null, 1))
    assertNull(ChatSubject.of(null, null, null))
  }
}
