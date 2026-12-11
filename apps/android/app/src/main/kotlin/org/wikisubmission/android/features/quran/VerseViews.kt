package org.wikisubmission.android.features.quran

import org.wikisubmission.android.R
import androidx.compose.foundation.layout.size
import androidx.compose.ui.res.painterResource
import androidx.compose.material3.Icon
import org.wikisubmission.tokens.LocalNaskh
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.LayoutDirection
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color
import org.wikisubmission.tokens.style

/** A verse's text with each footnote mark drawn as an asterisk in the accent, as the site sets it. */
@Composable
fun marked(text: String): AnnotatedString {
  val accent = SpanStyle(color = WSTokens.Color.accent.color)
  return buildAnnotatedString {
    for (piece in text.split(Marks.MARK).withIndex()) {
      if (piece.index > 0) withStyle(accent) { append("*") }
      append(piece.value)
    }
  }
}

/**
 * A footnote as the site sets it: the mark and the key it opens on in the accent ("*2:4"), and
 * the verses, appendices and introduction it names links in the accent where `LocalCitations`
 * opens them.
 */
@Composable
fun footnoteText(key: VerseKey, note: String): AnnotatedString {
  val accent = SpanStyle(color = WSTokens.Color.accent.color)
  val open = LocalCitations.current
  return buildAnnotatedString {
    for ((index, part) in Marks.paragraphs(key, note).withIndex()) {
      if (index > 0) append("\n")
      part.first?.let { withStyle(accent) { append("*$it") } }
      for (piece in NoteReference.cut(part.second, key.chapter)) {
        if (open == null || piece is NoteReference.Plain) {
          append(piece.text)
        } else {
          withLink(LinkAnnotation.Clickable(piece.text, TextLinkStyles(accent)) { open(piece) }) { append(piece.text) }
        }
      }
    }
  }
}

/**
 * A section's subtitle, which separates sections: centered, in the accent. A heading to a screen
 * reader, so a sura is stepped through section by section.
 */
@Composable
fun SubtitleLine(text: String, modifier: Modifier = Modifier) {
  RoleText(
    text,
    WSTokens.Role.subhead,
    modifier.fillMaxWidth().padding(vertical = WSTokens.Space.xs).semantics { heading() },
    tone = WSTokens.Color.accent,
    weight = FontWeight.Medium,
    align = TextAlign.Center,
  )
}

/**
 * Arabic scripture, set from the right in the Quran face at the face's own line, with what the
 * face keeps above its letters and marks taken off the block's top, as the iOS app's `ArabicText`
 * does, so the gap above the Arabic reads as the gap above anything else.
 */
@Composable
fun ArabicText(text: String, modifier: Modifier = Modifier) {
  val cut = WSTokens.Role.arabic.style().fontSize * UNUSED_ASCENT
  CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
    RoleText(
      text,
      WSTokens.Role.arabic,
      modifier.fillMaxWidth().layout { measurable, constraints ->
        val placed = measurable.measure(constraints)
        val top = cut.roundToPx()
        layout(placed.width, (placed.height - top).coerceAtLeast(0)) { placed.place(0, -top) }
      },
      align = TextAlign.Start,
    )
  }
}

/**
 * What the Quran face reserves above its letters and marks beyond what they reach, in ems: it
 * keeps 1.815 above the baseline, its letters reach about 0.8 and its marks about 1.2.
 */
private const val UNUSED_ASCENT = 0.45f

/**
 * What a verse is, wherever it stands, as the iOS app's `VerseRow` sets it: its key ("2:255") at
 * the top of a column wide enough for any key, so every card's text starts on one line, and beside
 * it the text in the translation read, then beneath it what the reader's settings turn on, in the
 * order chosen: the Arabic (as its words, each over its meaning, where word by word is on and the
 * words are read), its transliteration, and the other translations. `compact` is the key and the
 * translation alone, for verses set side by side to compare. `keyed` false leaves the key out
 * where something else names the verse, as the sheet's bar does, so the text takes the card's
 * whole width. One implementation, on the reader's card and in the verse's sheet.
 */
@Composable
fun VerseBody(
  verse: Verse,
  modifier: Modifier = Modifier,
  compact: Boolean = false,
  text: String = verse.text,
  words: List<Word> = emptyList(),
  keyed: Boolean = true,
  chosen: Boolean? = null,
) {
  val choices by LocalReaderSettings.current.choices.collectAsState()
  // A key reads left to right whatever the translation's direction.
  CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
      if (keyed) {
        Column(Modifier.width(WSTokens.Space.hit + WSTokens.Space.sm), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
          RoleText(verse.key.toString(), WSTokens.Role.subhead, tone = WSTokens.Color.ink3, weight = FontWeight.SemiBold, features = TABULAR, maxLines = 1)
          if (chosen != null) SelectionMark(chosen)
        }
      }
      Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
        Directed(choices.primary) { RoleText(marked(text), WSTokens.Role.verse, Modifier.fillMaxWidth()) }
        if (!compact && choices.mode == ReadingMode.Verses) {
          for (language in choices.additional) {
            when (language) {
              // Set in the Arabic's place.
              Additional.Words -> Unit
              Additional.Arabic ->
                if (choices.showsWords && words.isNotEmpty()) WordsGrid(words)
                else if (verse.arabic.isNotBlank()) ArabicText(verse.arabic)
              // A reading aid to the Arabic rather than a text of its own: light, in the second ink.
              Additional.Transliteration ->
                if (verse.transliterated.isNotBlank()) {
                  RoleText(verse.transliterated, WSTokens.Role.verse, tone = WSTokens.Color.ink2, weight = FontWeight.Light)
                }
              is Additional.Other -> {
                val other = verse.others[language.translation].orEmpty()
                if (other.isNotBlank()) {
                  Directed(language.translation) {
                    RoleText(Marks.plain(other), WSTokens.Role.verse, Modifier.fillMaxWidth(), tone = WSTokens.Color.ink2)
                  }
                }
              }
            }
          }
        }
      }
    }
  }
}

/**
 * A translation's text set in its own direction and face: Persian and Urdu from the right, in the
 * system's Naskh a step over the role's size (`LocalNaskh`), as the iOS app's `directed` and
 * `translationFace` set them.
 */
@Composable
fun Directed(translation: Translation, content: @Composable () -> Unit) {
  val direction = if (translation.rightToLeft) LayoutDirection.Rtl else LayoutDirection.Ltr
  CompositionLocalProvider(LocalLayoutDirection provides direction, LocalNaskh provides translation.rightToLeft, content = content)
}

/**
 * A verse's words, as the iOS app's `WordsRow`: a regular grid filled right to left as the verse
 * reads, each word over its transliteration and its meaning against its cell's right edge, as many
 * columns as fit at the narrowest, the last row filling from the right.
 */
@Composable
fun WordsGrid(words: List<Word>, modifier: Modifier = Modifier) {
  val gap = WSTokens.Space.sm
  BoxWithConstraints(modifier.fillMaxWidth()) {
    val narrowest = WSTokens.Space.hit + WSTokens.Space.lg
    val columns = maxOf(2, ((maxWidth + gap) / (narrowest + gap)).toInt())
    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
      Column(verticalArrangement = Arrangement.spacedBy(gap)) {
        for (line in words.chunked(columns)) {
          Row(horizontalArrangement = Arrangement.spacedBy(gap)) {
            for (word in line) {
              // The row runs right to left for the words' order; each cell's own lines left to right,
              // so the English keeps its punctuation where it belongs, set against the right edge.
              CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                Column(Modifier.weight(1f), horizontalAlignment = Alignment.End) {
                  RoleText(word.arabic, WSTokens.Role.arabic, maxLines = 1, align = TextAlign.End)
                  RoleText(word.transliterated, WSTokens.Role.caption, tone = WSTokens.Color.ink3, maxLines = 1, align = TextAlign.End)
                  word.gloss?.let { RoleText(it, WSTokens.Role.caption, tone = WSTokens.Color.ink2, align = TextAlign.End) }
                }
              }
            }
            repeat(columns - line.size) { Spacer(Modifier.weight(1f)) }
          }
        }
      }
    }
  }
}

/** A verse's footnotes, in the caption role and the second ink, italic as a note is. */
@Composable
fun Footnotes(key: VerseKey, notes: List<String>, modifier: Modifier = Modifier) {
  Column(modifier, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    for (note in notes) {
      RoleText(footnoteText(key, note), WSTokens.Role.caption, tone = WSTokens.Color.ink2, italic = true)
    }
  }
}

/**
 * Whether a verse is among those chosen, as the system's lists mark a row while selecting and the
 * iOS app's `SelectionMark`: the filled check in the accent, or the empty ring.
 */
@Composable
fun SelectionMark(chosen: Boolean) {
  Icon(
    painterResource(if (chosen) R.drawable.chosen_glyph else R.drawable.unchosen_glyph),
    contentDescription = null,
    Modifier.size(WSTokens.Icon.lg),
    tint = (if (chosen) WSTokens.Color.accent else WSTokens.Color.ink3).color,
  )
}
