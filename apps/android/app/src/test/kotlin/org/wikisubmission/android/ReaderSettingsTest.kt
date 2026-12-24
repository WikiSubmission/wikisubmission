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
import org.wikisubmission.android.features.quran.Reciter
import org.wikisubmission.android.features.quran.DEFAULT_RECITER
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
  fun `reading's own set starts empty and stands in one order, never the translation read`() {
    val reading = ReaderChoices(mode = ReadingMode.Reading)
    assertTrue(reading.beside.isEmpty())
    val chosen =
      reading
        .togglingShown(Additional.Transliteration)
        .togglingShown(Additional.Other(Translation.Turkish))
        .togglingShown(Additional.Arabic)
        .togglingShown(Additional.Other(Translation.French))
    // The other translations as the menu lists them, then the Arabic and its transliteration.
    val others = Translation.entries.filter { it == Translation.Turkish || it == Translation.French }.map { Additional.Other(it) }
    assertEquals(others + listOf(Additional.Arabic, Additional.Transliteration), chosen.beside)
    assertEquals(others.map { it.translation }, chosen.besides)
    // Verses' own set is as it was, and Reading's shows nothing there.
    assertEquals(listOf(Additional.Arabic), chosen.additional)
    assertTrue(chosen.copy(mode = ReadingMode.Verses).beside.isEmpty())
    // The translation read leaves the set; the original stands alone.
    assertFalse(Additional.Other(Translation.French) in chosen.reading(Translation.French).beside)
    assertTrue(chosen.copy(original = true).beside.isEmpty())
    assertTrue(chosen.togglingShown(Additional.Arabic).beside.none { it == Additional.Arabic })
  }

  @Test
  fun `reading's set is kept under its own name`() {
    ReaderSettings(LocalStore(file)).update {
      it.copy(mode = ReadingMode.Reading).togglingShown(Additional.Arabic).togglingShown(Additional.Other(Translation.Urdu))
    }
    val again = ReaderSettings(LocalStore(file)).choices.value
    assertEquals(listOf(Additional.Arabic, Additional.Other(Translation.Urdu)), again.pairs)
    assertEquals(listOf(Additional.Arabic), again.additional)
    val kept = Json.parseToJsonElement(file.readText()).toString()
    assertTrue(kept.contains("\"pairs\":[\"arabic\",\"urdu\"]"))
  }

  @Test
  fun `the choices are kept across a restart in the ios shape`() {
    ReaderSettings(LocalStore(file)).update {
      it.reading(Translation.Turkish).toggling(Additional.Transliteration).copy(footnotes = false, sheetWords = true)
    }
    val again = ReaderSettings(LocalStore(file)).choices.value
    assertEquals(Translation.Turkish, again.primary)
    assertEquals(listOf(Additional.Arabic, Additional.Transliteration), again.additional)
    assertFalse(again.footnotes)
    assertTrue(again.sheetWords)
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

  @Test
  fun `the reciter and repeat are kept under the ios names`() {
    assertEquals(DEFAULT_RECITER, ReaderSettings(LocalStore(file)).choices.value.reciter)
    ReaderSettings(LocalStore(file)).update { it.copy(chosenReciter = "arabic-basit", repeats = true) }
    val again = ReaderSettings(LocalStore(file)).choices.value
    assertEquals("arabic-basit", again.reciter)
    assertTrue(again.repeats)
    val kept = Json.parseToJsonElement(file.readText()).toString()
    assertTrue(kept.contains("\"reciter\":\"arabic-basit\"") && kept.contains("\"repeats\":true"))
  }

  @Test
  fun `the dashboard's default is heard until a reciter is chosen`() {
    val voices = listOf(voice("english"), voice("arabic").copy(isDefault = true))
    val settings = ReaderSettings(LocalStore(file))
    settings.takeDefault(voices)
    assertEquals("arabic-voice", settings.choices.value.reciter)
    // Kept, so the next start is right before the voices are read; and still no choice.
    assertEquals("arabic-voice", ReaderSettings(LocalStore(file)).choices.value.reciter)
    settings.takeDefault(listOf(voice("persian").copy(isDefault = true)))
    assertEquals("persian-voice", settings.choices.value.reciter)
    settings.update { it.reciting(voice("english")) }
    settings.takeDefault(voices)
    assertEquals("english-voice", ReaderSettings(LocalStore(file)).choices.value.reciter)
  }

  @Test
  fun `the old default kept by an earlier build is no choice`() {
    file.writeText("""{"reader_settings":{"reciter":"$DEFAULT_RECITER"}}""")
    val settings = ReaderSettings(LocalStore(file))
    settings.takeDefault(listOf(voice("arabic").copy(isDefault = true)))
    assertEquals("arabic-voice", settings.choices.value.reciter)
  }

  @Test
  fun `a reciter brings their language beside the translation`() {
    val choices = ReaderChoices(additional = emptyList())
    assertEquals(listOf(Additional.Arabic), choices.showingLanguageOf(voice("arabic")).additional)
    assertEquals(listOf(Additional.Other(Translation.Persian)), choices.showingLanguageOf(voice("persian")).additional)
  }

  @Test
  fun `a reciter in the language read or already shown changes nothing`() {
    val choices = ReaderChoices(additional = listOf(Additional.Arabic))
    assertEquals(choices, choices.showingLanguageOf(voice("english")))
    assertEquals(choices, choices.showingLanguageOf(voice("arabic")))
    assertEquals(choices, choices.showingLanguageOf(null))
  }

  @Test
  fun `a reciter is named by their short name when they have one`() {
    assertEquals("Mishary", Reciter("arabic-mishary", "Mishary Rashid Alafasy", "Mishary", "arabic", false).shown)
    assertEquals("Selami", Reciter("english-selami", "Selami", "", "english", true).shown)
  }

  private fun voice(language: String) = Reciter("$language-voice", "Voice", null, language, false)
}
