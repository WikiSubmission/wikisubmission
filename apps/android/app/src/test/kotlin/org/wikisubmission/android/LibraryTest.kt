package org.wikisubmission.android

import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.wikisubmission.android.features.library.LibraryReads
import org.wikisubmission.android.features.library.Work
import org.wikisubmission.android.features.library.WorkOutlineEntry
import org.wikisubmission.android.features.library.WorkResource
import org.wikisubmission.android.features.library.WorkTextPart

/** The Library's records read as the site and the iOS app word them. */
class LibraryTest {
  private fun work(format: String?, published: String?, title: String = "A work") =
    Work("id", "a-work", title, format, null, null, null, published, null, null, null, null, null, null)

  private fun file(kind: String = "pdf", label: String = "", type: String? = null, url: String? = null, size: Long? = null) =
    WorkResource("f", kind, label, type, null, url, size, null)

  private fun part(body: String, kind: String = "paragraph") = WorkTextPart("p", 1, body, kind, null)

  @Test fun aDateIsNoFinerThanTheRecordKnowsIt() {
    assertEquals("1992", work("book", "1992-01-01").date)
    assertEquals("March 1992", work("book", "1992-03-01").date)
    assertEquals("January 1990", work("newsletter", "1990-01-01").date)
    assertEquals("January 1, 1990", work("article", "1990-01-01").date)
    assertEquals("May 19, 2019", work("article", "2019-05-19").date)
    assertEquals("", work("book", null).date)
    assertEquals("1992", work("book", "1992-03-01").year)
  }

  @Test fun anIssueReadsAsItsMastheadOverItsIssue() {
    assertEquals("Submitters Perspective" to "March 1990", work("newsletter", null, "Submitters Perspective, March 1990").issueParts)
    assertEquals("" to "December 2026", work("newsletter", null, "December 2026").issueParts)
  }

  @Test fun anOrganizationIsShortenedToItsInitials() {
    assertEquals("ICS", Work.short("International Community of Submitters"))
    assertEquals("Ahmad", Work.short("Ahmad"))
    assertEquals("Mike Jackson", Work.short("Mike Jackson"))
  }

  @Test fun aFileIsNamedAndSizedAsTheSiteDoes() {
    assertEquals("6.9 MB", file(size = 7_235_174).size)
    assertEquals("512 B", file(size = 512).size)
    assertEquals("", file(size = null).size)
    assertEquals("PDF", file(type = "application/pdf").mediaName)
    assertEquals("WAV", file(type = "audio/wav").mediaName)
  }

  @Test fun aLinkIsCalledByItsNameOrItsHost() {
    assertEquals("YouTube", file("video", "Video", url = "https://www.youtube.com/watch?v=x").linkLabel)
    assertEquals("Masjid Tucson", file("pdf", "Original source", url = "https://masjidtucson.org/a.pdf").linkLabel)
    assertEquals("The first edition", file("pdf", "The first edition", url = "https://example.org/a.pdf").linkLabel)
    assertNull(file("pdf", "PDF", url = "https://cdn.wikisubmission.org/a.pdf").linkLabel)
    assertNull(file(url = "http://example.org/a.pdf").link)
  }

  @Test fun aSearchKeepsOnlyItsWords() {
    assertEquals("Math Miracle", LibraryReads.words("Math Miracle:"))
    assertEquals("2 22", LibraryReads.words("2:22"))
  }

  @Test fun aPageIsJoinedAndTidied() {
    assertEquals("One line and the next.\n\nA second.", part("One line\nand the next .\n\nA second.", "page").text)
    assertEquals("A word\u2014and more", part("A word \u2014and more").text)
  }

  @Test fun arabicIsSetApartOnlyWhereItIsAVerse() {
    val verse = part("In the name of GOD\nبسم الله الرحمن الرحيم")
    assertEquals(listOf("In the name of GOD" to false, "بسم الله الرحمن الرحيم" to true), verse.stretches)
    assertTrue(verse.hasArabic)
    assertFalse(part("The word الله is GOD").hasArabic)
  }

  @Test fun theContentsAreGroupedByChapter() {
    val outline = listOf(WorkOutlineEntry(1, "One", 1), WorkOutlineEntry(2, "One A", 2), WorkOutlineEntry(3, "Two", 1))
    val chapters = WorkOutlineEntry.chapters(outline)
    assertEquals(listOf("One", "Two"), chapters.map { it.first.title })
    assertEquals(listOf("One A"), chapters.first().second.map { it.title })
  }

  @Test fun aPartIsShapedByItsMeta() {
    val heading = WorkTextPart("h", 1, "A heading", "paragraph", buildJsonObject { put("shape", JsonPrimitive("heading")); put("level", JsonPrimitive(3)) })
    assertEquals(WorkTextPart.Shape.Heading, heading.shape)
    assertEquals(3, heading.level)
    assertEquals(WorkTextPart.Shape.Paragraph, part("Plain").shape)
  }
}
