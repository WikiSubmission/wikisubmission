package org.wikisubmission.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.wikisubmission.android.design.deal
import org.wikisubmission.android.features.assistant.AiText
import org.wikisubmission.android.features.assistant.AssistantClient
import org.wikisubmission.android.features.assistant.AssistantClient.Part
import org.wikisubmission.android.features.assistant.ChatSession
import org.wikisubmission.android.features.quran.VerseKey

class AssistantTest {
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

  @Test fun cutsTheFootnotesOutOfARun() {
    val pieces = AiText.footnotes("God is one¹ and near¹².")
    assertEquals(listOf(null, 1, null, 12, null), pieces.map { it.note })
    assertEquals("God is one", pieces[0].text)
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
}
