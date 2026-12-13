package org.wikisubmission.android.features.quran

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import org.wikisubmission.android.R
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.ChoiceRow
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.GroupedRow
import org.wikisubmission.android.design.GroupedSection
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.SwitchRow
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.android.design.groundOfGroups
import org.wikisubmission.tokens.WSTokens

/** The pages of the languages sheet: the settings, then a list each opens. */
private enum class LanguagesPage { Main, Translation, More }

/**
 * The reader's languages in a sheet, raised from the button on the Quran's front, as the iOS app's
 * `LanguagesSheet`: Translations, the one read (in Reading the original Arabic first) and More
 * translations, each a list on a page of its own; With each verse, the Arabic (Word by word
 * beneath it while it is on), the transliteration, the subtitles and the footnotes as switches;
 * and in Verses a Preview, one verse as the reader draws it. Reading has the same switches as With
 * each paragraph, over its own set and without the word by word; read in the original it has the
 * translation alone. The reader's own settings, so a choice
 * here is the reader's too.
 */
@Composable
fun LanguagesSheet(quran: QuranSource, onClose: () -> Unit) {
  val settings = LocalReaderSettings.current
  val choices by settings.choices.collectAsState()
  var page by rememberSaveable { mutableStateOf(LanguagesPage.Main) }
  val verses = choices.mode == ReadingMode.Verses
  Sheet(onClose, Detents.Large, ground = groundOfGroups) {
    BackHandler(page != LanguagesPage.Main) { page = LanguagesPage.Main }
    val title =
      when (page) {
        LanguagesPage.Main -> stringResource(R.string.languages)
        LanguagesPage.Translation -> stringResource(R.string.translation)
        LanguagesPage.More -> stringResource(R.string.more_translations)
      }
    SheetBar(
      title,
      leading = {
        if (page == LanguagesPage.Main) BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose)
        else BarGlyph(R.drawable.chevron_back, stringResource(R.string.back)) { page = LanguagesPage.Main }
      },
    )
    Column(
      Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(vertical = WSTokens.Space.md),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
    ) {
      val arabic = stringResource(R.string.arabic)
      when (page) {
        LanguagesPage.Main -> {
          val more = choices.besides.map { it.label }
          GroupedSection(
            stringResource(R.string.translations),
            rows =
              listOfNotNull(
                { GroupedRow(stringResource(R.string.translation), value = if (choices.readsOriginal) arabic else choices.primary.label) { page = LanguagesPage.Translation } },
                if (!choices.readsOriginal) {
                  { GroupedRow(stringResource(R.string.more_translations), value = if (more.isEmpty()) stringResource(R.string.none) else listed(more)) { page = LanguagesPage.More } }
                } else {
                  null
                },
              ),
          )
          if (!choices.readsOriginal) {
            val has = { language: Additional -> choices.shows(language) }
            GroupedSection(
              stringResource(if (verses) R.string.with_each_verse else R.string.with_each_paragraph),
              rows =
                listOfNotNull(
                  { SwitchRow(arabic, has(Additional.Arabic)) { settings.update { it.togglingShown(Additional.Arabic) } } },
                  if (verses && has(Additional.Arabic)) {
                    {
                      SwitchRow(stringResource(R.string.word_by_word), has(Additional.Words), detail = stringResource(R.string.word_by_word_detail)) {
                        settings.update { it.toggling(Additional.Words) }
                      }
                    }
                  } else {
                    null
                  },
                  { SwitchRow(stringResource(R.string.transliteration), has(Additional.Transliteration)) { settings.update { it.togglingShown(Additional.Transliteration) } } },
                  { SwitchRow(stringResource(R.string.subtitles), choices.subtitles) { settings.update { it.copy(subtitles = !it.subtitles) } } },
                  { SwitchRow(stringResource(R.string.footnotes), choices.footnotes) { settings.update { it.copy(footnotes = !it.footnotes) } } },
                ),
            )
          }
          if (verses) {
            Column(Modifier.padding(horizontal = WSTokens.Space.md), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
              // A heading of its own, stronger than the groups' names: the verse is the sheet's second part.
              RoleText(stringResource(R.string.preview), WSTokens.Role.heading, Modifier.padding(horizontal = WSTokens.Space.md).semantics { heading() })
              LanguagesPreview(quran, choices)
            }
          }
        }
        LanguagesPage.Translation ->
          GroupedSection(
            rows =
              buildList {
                if (choices.mode == ReadingMode.Reading) {
                  add {
                    ChoiceRow(arabic, choices.readsOriginal, detail = stringResource(R.string.the_original), onClick = {
                      settings.update { it.copy(original = true) }
                      page = LanguagesPage.Main
                    })
                  }
                }
                for (t in Translation.entries) {
                  add {
                    ChoiceRow(t.label, !choices.readsOriginal && choices.primary == t, detail = t.native, onClick = {
                      settings.update { it.reading(t) }
                      page = LanguagesPage.Main
                    })
                  }
                }
              },
          )
        // Stays open, for several at once.
        LanguagesPage.More ->
          GroupedSection(
            rows =
              Translation.entries.filter { it != choices.primary }.map { t ->
                { ChoiceRow(t.label, choices.shows(Additional.Other(t)), detail = t.native, onClick = { settings.update { it.togglingShown(Additional.Other(t)) } }) }
              },
          )
      }
    }
  }
}

/**
 * One verse as the reader draws it in the settings chosen, so a switch shows what it does before
 * a sura is opened: 2:20, which carries a subtitle and a footnote, so every switch changes
 * something. Read again when the languages or the words change; the other switches only show or
 * hide what is already read. Held still: a preview, not a verse to act on.
 */
@Composable
private fun LanguagesPreview(quran: QuranSource, choices: ReaderChoices) {
  val key = PREVIEW
  val reading = listOf(choices.primary) + choices.besides
  val words = choices.showsWords
  val text by produceState<Result<SuraText>?>(null, reading, words) {
    value = runCatching { quran.verse(key, choices.primary, choices.besides) }
  }
  val wordList by produceState(emptyList<Word>(), words) { value = if (words) runCatching { quran.words(key) }.getOrDefault(emptyList()) else emptyList() }
  val read = text
  when {
    read == null -> Box(Modifier.fillMaxWidth().padding(WSTokens.Space.lg))
    read.isFailure || read.getOrNull()?.numbered.isNullOrEmpty() ->
      RoleText(stringResource(R.string.verse_unreadable), WSTokens.Role.subhead, Modifier.fillMaxWidth().padding(WSTokens.Space.md), tone = WSTokens.Color.ink3)
    else -> {
      val sura = read.getOrThrow()
      val verse = sura.numbered.first()
      Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm), horizontalAlignment = Alignment.Start) {
        if (choices.subtitles) sura.subtitles[verse.number]?.let { SubtitleLine(it) }
        VerseBody(verse, Modifier.fillMaxWidth().glassSurface().padding(WSTokens.Space.md), words = wordList)
        val notes = sura.footnotes[verse.number].orEmpty()
        if (choices.footnotes && notes.isNotEmpty()) Footnotes(verse.key, notes, Modifier.padding(horizontal = WSTokens.Space.md))
      }
    }
  }
}

private val PREVIEW = VerseKey(2, 20)
