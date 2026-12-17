package org.wikisubmission.android.features.daily

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import org.wikisubmission.android.R
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.PrimaryAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.android.design.dockSurface
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.android.design.rowPress
import org.wikisubmission.android.design.CoverThumb
import org.wikisubmission.android.features.assistant.AiBlocks
import org.wikisubmission.android.features.quran.Bookmarks
import org.wikisubmission.android.features.quran.Catalog
import org.wikisubmission.android.features.quran.Citations
import org.wikisubmission.android.features.quran.Footnotes
import org.wikisubmission.android.features.quran.HeldVerse
import org.wikisubmission.android.features.quran.LocalReaderSettings
import org.wikisubmission.android.features.quran.QuranSource
import org.wikisubmission.android.features.quran.Verse
import org.wikisubmission.android.features.quran.VerseBody
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.android.features.quran.VerseSheet
import org.wikisubmission.android.features.quran.readingIn
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * A day's study as the iOS app's `StudySheet`: the day's title in the bar with the passage
 * beneath and Close at its leading end; the day's painting; the paragraph placing the passage and
 * the paragraphs to read, each verse they name a link to its sheet, with the verses the study leans
 * on set as the reader's cards among them; then Read on, the day's passage and the readings the
 * study offers, each opening its sura at the range. At its foot Flashcards where the day has a
 * deck, else Done.
 */
@Composable
fun StudySheet(
  day: QuranDay,
  quran: QuranSource,
  catalog: Catalog,
  bookmarks: Bookmarks,
  onVerse: (VerseKey) -> Unit,
  onClose: () -> Unit,
  cards: (() -> Unit)? = null,
) {
  var about by remember { mutableStateOf<VerseKey?>(null) }
  Sheet(onDismiss = onClose, detents = Detents.Large) {
    SheetBar(
      day.theme,
      subtitle = studyReference(day, catalog),
      leading = { BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose) },
    )
    Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
      Citations(onVerse = { about = it }) {
        Column(
          Modifier.widthIn(max = WSTokens.Screen.reading)
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = WSTokens.Space.sheetMargin, vertical = WSTokens.Space.md),
          verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
        ) {
          if (day.chapter != null) {
            DailyArt(
              day,
              Modifier.fillMaxWidth().height(WSTokens.Figure.section * ART_SHARE).clip(RoundedCornerShape(WSTokens.Radius.card)),
              shade = Shade.None,
            )
          }
          day.study?.let { study ->
            study.context?.let { AiBlocks(it) }
            for ((index, paragraph) in study.paragraphs.withIndex()) {
              AiBlocks(paragraph)
              for (quote in study.quoted(index)) {
                VerseKey.parse(quote.key)?.let { key -> StudyVerse(key, quote.text, quran) { about = key } }
              }
            }
          }
          if (day.hasStudy) ReadOn(day, catalog) { card ->
            onClose()
            onVerse(card.from ?: VerseKey(card.chapter, 1))
          }
        }
      }
    }
    Box(Modifier.fillMaxWidth().dockSurface().padding(horizontal = WSTokens.Space.sheetMargin, vertical = WSTokens.Space.md)) {
      // Flashcards where the day has a deck to go through, else Done.
      if (cards != null) PrimaryAction(stringResource(R.string.flashcards), cards, glyph = R.drawable.cards_glyph)
      else GlassAction(stringResource(R.string.done), null, onClose, Modifier.fillMaxWidth(), large = true)
    }
  }
  about?.let { key ->
    VerseSheet(key, null, null, quran, catalog, bookmarks, onRead = { onClose(); onVerse(it) }, onClose = { about = null })
  }
}

/** "Sura 12, Joseph · 12:4 to 20", as the iOS app's `DailyReference`. */
@Composable
internal fun studyReference(day: QuranDay, catalog: Catalog): String? {
  val chapter = day.from?.chapter ?: day.chapter ?: return null
  val title = catalog.chapter(chapter)?.title(readingIn())
  val name = title?.let { stringResource(R.string.sura_named, chapter, it) } ?: stringResource(R.string.sura_number, chapter)
  return listOfNotNull(name, QuranDay.range(day.from, day.to, stringResource(R.string.range_to))).joinToString(" · ")
}

/**
 * A verse the study leans on, as the reader's card sets it, with its footnotes; the words the study
 * quotes stand in until it is read, so it never stands empty. Its key opens its sheet. Compact, as
 * the iOS app's, it is the key and the translation alone: the rest is a tap away on its sheet.
 * `phrase` is marked in the translation, where an answer points at part of the verse. `held` is the
 * verse where it is read already, which then stands whole at once.
 */
@Composable
internal fun StudyVerse(key: VerseKey, quoted: String, quran: QuranSource, compact: Boolean = false, phrase: String? = null, held: HeldVerse? = null, open: () -> Unit) {
  val choices by LocalReaderSettings.current.choices.collectAsState()
  val also = if (compact) emptyList() else choices.besides
  val read by produceState(held, key, choices.primary, also, held) {
    value = held ?: runCatching { HeldVerse.of(quran.verse(key, choices.primary, also), key.verse) }.getOrNull()
  }
  val verse = read?.verse ?: Verse(key.chapter, key.verse, arabic = "", text = quoted)
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    SelectionContainer {
      VerseBody(verse, Modifier.fillMaxWidth().glassSurface().rowPress(onClick = open).padding(WSTokens.Space.md), compact = compact, phrase = phrase)
    }
    val notes = read?.footnotes.orEmpty()
    if (!compact && choices.footnotes && notes.isNotEmpty()) Footnotes(key, notes, Modifier.padding(horizontal = WSTokens.Space.md))
  }
}

/**
 * Read on: the day's own passage, then the readings the study offers, each a row with its sura's
 * cover, name, range and why to read it, as the iOS app's poster stacks them; a tap closes the sheet and opens the sura there.
 */
@Composable
private fun ReadOn(day: QuranDay, catalog: Catalog, open: (DailyReadOn) -> Unit) {
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    HorizontalDivider(Modifier.padding(top = WSTokens.Space.sm), thickness = WSTokens.hairline, color = WSTokens.Color.hairline1.color)
    RoleText(stringResource(R.string.read_on), WSTokens.Role.label, Modifier.semantics { heading() }, weight = FontWeight.SemiBold)
    val joining = stringResource(R.string.range_to)
    for (card in day.readOn) {
      val name = catalog.chapter(card.chapter)?.title(readingIn()) ?: stringResource(R.string.sura_number, card.chapter)
      val range = QuranDay.range(card.from, card.to, joining) ?: stringResource(R.string.sura_number, card.chapter)
      val why = card.why ?: stringResource(if (card.from == null) R.string.days_sura_in_reader else R.string.days_passage_in_reader)
      androidx.compose.foundation.layout.Row(
        Modifier.fillMaxWidth().rowPress(onClick = { open(card) }),
        horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
        verticalAlignment = Alignment.CenterVertically,
      ) {
        CoverThumb("sura-${card.chapter}")
        Column(Modifier.weight(1f)) {
          RoleText(name, WSTokens.Role.label, maxLines = 1)
          RoleText(range, WSTokens.Role.subhead, tone = WSTokens.Color.ink2, features = TABULAR, maxLines = 1)
          RoleText(why, WSTokens.Role.subhead, tone = WSTokens.Color.ink3)
        }
      }
    }
  }
}

/** The painting's height in the sheet, a share of a section's figure, as the iOS app's. */
private const val ART_SHARE = 0.8f
