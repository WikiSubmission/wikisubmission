package org.wikisubmission.android

import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.wikisubmission.android.features.music.LyricsPart
import org.wikisubmission.android.features.music.Track

class MusicTest {
  private fun track(released: String?) = Track("id", "slug", "Title", released, false, null, null, null, "", null, emptyList())

  @Test fun `credits read as the site writes them`() {
    assertEquals("Yusuf", Track.creditLine(listOf("Yusuf")))
    assertEquals("Yusuf & Sami", Track.creditLine(listOf("Yusuf", "Sami")))
    assertEquals("Yusuf, Sami & Zain", Track.creditLine(listOf("Yusuf", "Sami", "Zain")))
  }

  @Test fun `an address from before a rename still names its track`() {
    val renamed = track(null).copy(slug = "now", formerSlugs = listOf("before"))
    assertTrue(renamed.answersTo("now"))
    assertTrue(renamed.answersTo("before"))
    assertFalse(renamed.answersTo("other"))
  }

  @Test fun `a track is new for a week from its release`() {
    val today = LocalDate.parse("2026-12-11")
    assertTrue(track("2026-12-11").isNew(today))
    assertTrue(track("2026-12-04").isNew(today))
    assertFalse(track("2026-12-03").isNew(today))
    assertFalse(track("2026-12-12").isNew(today))
    assertFalse(track(null).isNew(today))
  }

  @Test fun `a line in brackets names the part of the lyrics beneath it`() {
    fun parts(lyrics: String) = track(null).copy(lyrics = lyrics).lyricsParts
    assertEquals(
      listOf(LyricsPart("Verse 1", "One\nTwo"), LyricsPart("Chorus", "Three\n\nFour")),
      parts("[Verse 1]\nOne\r\nTwo\n\n [ Chorus ] \r\nThree\n\nFour\n"),
    )
    assertEquals(
      listOf(LyricsPart(null, "One"), LyricsPart("Instrumental", ""), LyricsPart("Outro", "Two")),
      parts("One\n[Instrumental]\n\n[Outro]\nTwo"),
    )
    val other = "One [softly] two\n[]\n(Three)\n[a] and [b]"
    assertEquals(listOf(LyricsPart(null, other)), parts(other))
    assertEquals(emptyList<LyricsPart>(), parts(" \n"))
  }

  @Test fun `a recording is saved under its track's name`() {
    val at = "https://api.example.org/storage/v1/object/public/music/tracks/a/00.mp3"
    assertEquals("Who What God.mp3", track(null).copy(title = "Who/What: \"God\"?", audio = at).fileName)
    assertEquals("Track.mp3", track(null).copy(title = "?", audio = at).fileName)
  }
}
