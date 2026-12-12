package org.wikisubmission.android

import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.wikisubmission.android.features.notices.Notice
import org.wikisubmission.android.features.notices.NoticeMarkup
import org.wikisubmission.android.features.notices.NoticePriority
import org.wikisubmission.android.features.notices.NoticesStore
import org.wikisubmission.android.features.notices.WhatsNew
import org.wikisubmission.android.features.notices.WhatsNewStore

class NoticesTest {
  private fun edition(version: String, published: Boolean = true, features: Int = 1) =
    WhatsNewStore.Edition(
      id = version,
      version = version,
      publishedAt = if (published) "2026-12-01T00:00:00Z" else null,
      features = List(features) { WhatsNewStore.Feature("$version-$it", "A feature", "What it does") },
    )

  private fun notice(id: String, priority: NoticePriority, dismissible: Boolean = true) =
    Notice(id, "Title", "Body", priority, dismissible = dismissible, startsAt = "2026-12-12T10:00:00+00:00")

  @Test
  fun readsVersions() {
    assertEquals(listOf(4, 5, 0), WhatsNew.parts("4.5"))
    assertEquals(listOf(4, 5, 2), WhatsNew.parts("4.5.2 (31)"))
    assertNull(WhatsNew.parts("beta"))
    assertTrue(WhatsNew.isNewer("4.10", "4.9"))
    assertFalse(WhatsNew.isNewer("4.5.0", "4.5"))
    assertTrue(WhatsNew.isNewer("1.0", null))
  }

  @Test
  fun oneEditionIsNew() {
    val editions = listOf(edition("1.0"), edition("1.1"), edition("1.2"), edition("1.3", published = false), edition("1.4"), edition("1.1.5", features = 0))
    // The newest at or under the build, never a draft or a future version or one with nothing in it.
    assertEquals("1.2", WhatsNew.next(editions, build = "1.2", seen = null)?.version)
    assertEquals("1.2", WhatsNew.next(editions, build = "1.2", seen = "1.1")?.version)
    assertNull(WhatsNew.next(editions, build = "1.2", seen = "1.2"))
    assertEquals(listOf("1.2", "1.1"), WhatsNew.recent(editions, build = "1.2", count = 2).map { it.version })
  }

  @Test
  fun noticesKeepTheirPlaces() {
    val held =
      NoticesStore.Held(
        notices = listOf(notice("a", NoticePriority.High), notice("b", NoticePriority.Normal), notice("c", NoticePriority.Low)),
        closed = setOf("b"),
      )
    assertEquals(listOf("a"), held.cards.map { it.id })
    // The cards in front are not counted; a closed one is listed and counted until seen.
    assertEquals(2, held.unseen)
    assertEquals("a", held.toRaise?.id)
    assertNull(held.copy(raised = setOf("a")).toRaise)
    assertFalse(held.copy(seen = setOf("a", "b", "c")).hasUnseen)
  }

  @Test
  fun saysHowLongANoticeHasShown() {
    val words = NoticesStore.Ago("now", { "${it}m ago" }, { "${it}h ago" }, { "${it}d ago" }, { "the day" })
    val start = Instant.parse("2026-12-12T10:00:00Z")
    assertEquals("now", NoticesStore.ago(start, start.plusSeconds(30), words))
    assertEquals("5m ago", NoticesStore.ago(start, start.plusSeconds(300), words))
    assertEquals("2h ago", NoticesStore.ago(start, start.plusSeconds(7200), words))
    assertEquals("3d ago", NoticesStore.ago(start, start.plusSeconds(3 * 86_400), words))
    assertEquals("the day", NoticesStore.ago(start, start.plusSeconds(8 * 86_400), words))
  }

  @Test
  fun readsANoticesMarkdown() {
    val runs = NoticeMarkup.runs("Read **the new** [appendix](/appendices/1) and *more* at [x](javascript:alert)")
    assertEquals("the new", runs.single { it.bold }.text)
    assertEquals("/appendices/1", runs.single { it.href != null }.href)
    assertEquals("more", runs.single { it.italic }.text)
    // A link a notice may not make is its words alone.
    assertTrue(runs.any { it.text == "x" && it.href == null })
    assertTrue(NoticeMarkup.allowed("mailto:help@example.org"))
    assertFalse(NoticeMarkup.allowed("//elsewhere.example"))
  }
}
