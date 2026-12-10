package org.wikisubmission.android.features.quran

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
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
 * What a verse is, wherever it stands: its number small and in the third ink at its leading edge,
 * the text at the verse role, the Arabic trailing. One implementation, on the reader's card and in
 * the verse's sheet.
 */
@Composable
fun VerseBody(verse: Verse, modifier: Modifier = Modifier) {
  Column(modifier, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    RoleText(
      verse.number.toString(),
      WSTokens.Role.subhead,
      tone = WSTokens.Color.ink3,
      weight = FontWeight.SemiBold,
      features = TABULAR,
    )
    RoleText(marked(verse.text), WSTokens.Role.verse)
    if (verse.arabic.isNotBlank()) ArabicText(verse.arabic)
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
 * A card's surface: the card's tone inside a hairline, with no shadow, since depth is tone and
 * hairlines. `washed` lays the accent's wash over it for a live state, a verse picked.
 */
@Composable
fun Modifier.cardSurface(washed: Boolean = false): Modifier {
  val shape = RoundedCornerShape(WSTokens.Radius.card)
  return clip(shape)
    .background(WSTokens.Color.card.color)
    .then(if (washed) Modifier.background(WSTokens.Color.accentWash.color) else Modifier)
    .border(WSTokens.hairline, WSTokens.Color.cardEdge.color, shape)
}
