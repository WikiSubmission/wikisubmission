package org.wikisubmission.android.features.quran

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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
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

/** A footnote as the site sets it: the mark and the key it opens on in the accent ("*2:4"). */
@Composable
fun footnoteText(key: VerseKey, note: String): AnnotatedString {
  val accent = SpanStyle(color = WSTokens.Color.accent.color)
  return buildAnnotatedString {
    for ((index, part) in Marks.paragraphs(key, note).withIndex()) {
      if (index > 0) append("\n")
      part.first?.let { withStyle(accent) { append("*$it") } }
      append(part.second)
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

/** Arabic scripture, set from the right in the Quran face. */
@Composable
fun ArabicText(text: String, modifier: Modifier = Modifier) {
  CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
    RoleText(text, WSTokens.Role.arabic, modifier.fillMaxWidth(), align = TextAlign.Start)
  }
}

/**
 * What a verse is, wherever it stands, as the iOS app's `VerseRow` sets it: its key ("2:255") at
 * the top of a column wide enough for any key, so every card's text starts on one line, and beside
 * it the text at the verse role with the Arabic beneath. `compact` is the key and the translation
 * alone, for verses set side by side to compare. One implementation, on the reader's card and in
 * the verse's sheet.
 */
@Composable
fun VerseBody(verse: Verse, modifier: Modifier = Modifier, compact: Boolean = false, text: String = verse.text) {
  // A key reads left to right whatever the translation's direction.
  CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
      RoleText(
        verse.key.toString(),
        WSTokens.Role.subhead,
        Modifier.width(WSTokens.Space.hit + WSTokens.Space.sm),
        tone = WSTokens.Color.ink3,
        weight = FontWeight.SemiBold,
        features = TABULAR,
        maxLines = 1,
      )
      Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
        RoleText(marked(text), WSTokens.Role.verse)
        if (!compact && verse.arabic.isNotBlank()) ArabicText(verse.arabic)
      }
    }
  }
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
