package org.wikisubmission.android

import java.io.File
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.wikisubmission.android.app.LocalStore
import org.wikisubmission.android.features.quran.Additional
import org.wikisubmission.android.features.quran.ReaderChoices
import org.wikisubmission.android.features.quran.ReaderSettings
import org.wikisubmission.android.features.quran.ReadingMode
import org.wikisubmission.android.features.quran.Translation

/** The reader's settings keep the iOS app's rules and its shape on the phone. */
class ReaderSettingsTest {
  @get:Rule val folder = TemporaryFolder()
  private lateinit var file: File

  @Before
  fun setUp() {
    file = File(folder.root, "local.json")
  }

  @Test
  fun `the defaults are verses in english with the arabic`() {
    val choices = ReaderSettings(LocalStore(file)).choices.value
    assertEquals(ReadingMode.Verses, choices.mode)
    assertEquals(Translation.English, choices.primary)
    assertEquals(listOf(Additional.Arabic), choices.additional)
    assertTrue(choices.subtitles && choices.footnotes)
  }

  @Test
  fun `word by word brings the arabic with it`() {
    val choices = ReaderChoices(additional = emptyList()).toggling(Additional.Words)
    assertEquals(listOf(Additional.Arabic, Additional.Words), choices.additional)
    assertTrue(choices.showsWords)
  }

  @Test
  fun `a translation read leaves those beside it`() {
    val choices = ReaderChoices(additional = listOf(Additional.Arabic, Additional.Other(Translation.Persian))).reading(Translation.Persian)
    assertEquals(Translation.Persian, choices.primary)
    assertEquals(listOf(Additional.Arabic), choices.additional)
  }

  @Test
  fun `reading shows nothing beside the translation`() {
    val choices = ReaderChoices(mode = ReadingMode.Reading, additional = listOf(Additional.Arabic, Additional.Other(Translation.Urdu)))
    assertFalse(choices.showsArabic)
    assertTrue(choices.besides.isEmpty())
  }

  @Test
  fun `the choices are kept across a restart in the ios shape`() {
    ReaderSettings(LocalStore(file)).update {
      it.reading(Translation.Turkish).toggling(Additional.Transliteration).copy(footnotes = false)
    }
    val again = ReaderSettings(LocalStore(file)).choices.value
    assertEquals(Translation.Turkish, again.primary)
    assertEquals(listOf(Additional.Arabic, Additional.Transliteration), again.additional)
    assertFalse(again.footnotes)
    val kept = Json.parseToJsonElement(file.readText()).toString()
    assertTrue(kept.contains("\"primary\":\"turkish\"") && kept.contains("\"additional\":[\"arabic\",\"transliteration\"]"))
  }

  @Test
  fun `a language this build does not know is left out, not the list`() {
    file.writeText("""{"reader_settings":{"primary":"klingon","additional":["arabic","klingon","urdu"]}}""")
    val choices = ReaderSettings(LocalStore(file)).choices.value
    assertEquals(Translation.English, choices.primary)
    assertEquals(listOf(Additional.Arabic, Additional.Other(Translation.Urdu)), choices.additional)
  }
}
