package org.wikisubmission.android.features.quran

import androidx.compose.foundation.layout.Box
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.MenuWidth
import org.wikisubmission.android.design.Popover
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.draw.drawBehind
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.foundation.clickable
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
import androidx.compose.ui.unit.Constraints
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
  DirectedPrimary {
    RoleText(
      text,
      WSTokens.Role.subhead,
      modifier.fillMaxWidth().padding(vertical = WSTokens.Space.xs).semantics { heading() },
      tone = WSTokens.Color.accent,
      weight = FontWeight.Medium,
      align = TextAlign.Center,
    )
  }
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
 * What a verse is, wherever it stands, as the iOS app's `VerseRow` sets it: its key ("2:255") on
 * a row of its own at the top, and beneath it, across the card's whole width, the text in the
 * translation read, then what the reader's settings turn on, in the order chosen: the Arabic (as
 * its words, each over its meaning, where word by word is on and the words are read), its
 * transliteration, and the other translations. `compact` is the key and the translation alone,
 * for verses set side by side to compare. `keyed` false leaves the key out where something else
 * names the verse, as the sheet's bar does. While verses are being chosen, `chosen` sets this
 * one's mark at the end of the key's row, as a search result's card sets its own. One
 * implementation, on the reader's card and in the verse's sheet.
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
  /** Words to mark in the text: in a root's sheet, the root's glosses. */
  highlight: List<String> = emptyList(),
  /** One phrase of the text to mark, where an answer points at part of the verse. */
  phrase: String? = null,
  /** A study of the words: the text and the verse's words beneath it whatever the reader shows, the words at `markedWords` washed. */
  study: Boolean = false,
  markedWords: Set<Int> = emptySet(),
  /**
   * The words over the text whatever the reader's settings, in the Arabic line's place, as a
   * verse's sheet sets them; the verse as it reads until the words come.
   */
  byWord: Boolean = false,
) {
  val choices by LocalReaderSettings.current.choices.collectAsState()
  // The gloss of the word whose glance is open, marked in the text above it.
  var glanced by remember { mutableStateOf<String?>(null) }
  val marks = highlight + glossTerms(glanced)
  // A key reads left to right whatever the translation's direction.
  CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
    // The key heads the card and everything beneath takes its whole width, as the site's card
    // sets them: a column for the key beside the text took a fifth of a phone's card from every
    // line.
    Column(modifier, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
      if (keyed) {
        Row(verticalAlignment = Alignment.CenterVertically) {
          RoleText(verse.key.toString(), WSTokens.Role.subhead, Modifier.weight(1f), tone = WSTokens.Color.ink3, weight = FontWeight.SemiBold, features = TABULAR, maxLines = 1)
          if (chosen != null) Box(Modifier.overRow()) { SelectionMark(chosen) }
        }
      }
      val wordsLead = byWord && words.isNotEmpty()
      if (wordsLead) WordsGrid(words, verse.key) { glanced = it }
      Directed(choices.primary) { RoleText(highlighted(marked(text), marks, phrase), WSTokens.Role.verse, Modifier.fillMaxWidth()) }
      if (study && words.isNotEmpty()) WordsGrid(words, verse.key, markedWords) { glanced = it }
      if (!study && !compact && choices.mode == ReadingMode.Verses) {
        for (language in choices.beneath) {
          when (language) {
            // Set in the Arabic's place.
            Additional.Words -> Unit
            Additional.Arabic ->
              if (wordsLead) Unit
              else if (choices.showsWords && words.isNotEmpty()) WordsGrid(words, verse.key) { glanced = it }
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

/**
 * What ends a row lies over it and lends it no height, centered on the row's line: a verse's mark
 * while verses are being chosen, so its card stands as tall as before and the page holds still as
 * choosing begins.
 */
private fun Modifier.overRow(): Modifier =
  layout { measurable, constraints ->
    val placed = measurable.measure(constraints.copy(minHeight = 0, maxHeight = Constraints.Infinity))
    layout(placed.width, 0) { placed.place(0, -placed.height / 2) }
  }

/**
 * Words marked in a text, in the accent on its wash, wherever they stand and whatever their case,
 * as the iOS app's `highlighted`, and one `phrase` where it first stands, word for word.
 */
@Composable
fun highlighted(text: AnnotatedString, words: List<String>, phrase: String? = null): AnnotatedString {
  val found = phrase?.let { VersePhrase.range(it, text.text) }
  if (found == null && words.none(String::isNotEmpty)) return text
  val mark = SpanStyle(color = WSTokens.Color.accent.color, background = WSTokens.Color.accentWash.color)
  return AnnotatedString.Builder(text).apply {
    if (found != null) addStyle(mark, found.first, found.last + 1)
    for (word in words.filter(String::isNotEmpty)) {
      var from = 0
      while (true) {
        val at = text.text.indexOf(word, from, ignoreCase = true)
        if (at < 0) break
        addStyle(mark, at, at + word.length)
        from = at + word.length
      }
    }
  }.toAnnotatedString()
}

/**
 * A translation's text set in its own direction and face: Persian and Urdu from the right, in
 * Amiri a step over the role's size (`LocalNaskh`), as the iOS app's `directed` and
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
 * columns as fit at the narrowest, the last row filling from the right. A word tapped shows its
 * root at a glance, and Details there opens the root's own sheet (`RootSheet`); `onGlance` is told
 * the gloss of the word glanced at, and null as the glance closes, so the verse can mark it.
 */
@Composable
fun WordsGrid(
  words: List<Word>,
  key: VerseKey? = null,
  marked: Set<Int> = emptySet(),
  modifier: Modifier = Modifier,
  onGlance: (String?) -> Unit = {},
) {
  val gap = WSTokens.Space.sm
  var glance by remember { mutableStateOf<Word?>(null) }
  var studying by remember { mutableStateOf<Word?>(null) }
  val glanceAt = { word: Word? ->
    glance = word
    onGlance(word?.gloss)
  }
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
                WordCell(word, washed = word.index in marked || glance == word, Modifier.weight(1f), open = glance == word, onTap = { glanceAt(word) }, onClose = { glanceAt(null) }) {
                  glanceAt(null)
                  studying = word
                }
              }
            }
            repeat(columns - line.size) { Spacer(Modifier.weight(1f)) }
          }
        }
      }
    }
  }
  studying?.let { word -> word.root?.let { RootSheet(it, word, key, onClose = { studying = null }) } }
}

/**
 * One word of the grid: its Arabic over its transliteration and gloss against the right edge, on
 * the wash while the sheet is about it or its glance is open, the glance opening beneath it.
 */
@Composable
private fun WordCell(word: Word, washed: Boolean, modifier: Modifier, open: Boolean, onTap: () -> Unit, onClose: () -> Unit, onDetails: () -> Unit) {
  val wash = WSTokens.Color.accentWash.color
  var height by remember { mutableStateOf(0) }
  Box(modifier.onSizeChanged { height = it.height }) {
    Column(
      Modifier.fillMaxWidth()
        .drawBehind {
          if (washed) {
            val out = (WSTokens.Space.xs / 2).toPx()
            drawRoundRect(wash, Offset(-out, -out), Size(size.width + out * 2, size.height + out * 2), CornerRadius(WSTokens.Radius.control.toPx()))
          }
        }
        .clickable(onClickLabel = word.gloss ?: word.transliterated, role = Role.Button, onClick = onTap),
      horizontalAlignment = Alignment.End,
    ) {
      RoleText(word.arabic, WSTokens.Role.arabic, maxLines = 1, align = TextAlign.End)
      RoleText(word.transliterated, WSTokens.Role.caption, tone = WSTokens.Color.ink3, maxLines = 1, align = TextAlign.End)
      word.gloss?.let { RoleText(it, WSTokens.Role.caption, tone = WSTokens.Color.ink2, align = TextAlign.End) }
    }
    val below = with(LocalDensity.current) { height.toDp() }
    Popover(open, onClose, width = MenuWidth, trailing = true, below = below) { RootGlance(word, onDetails) }
  }
}

/**
 * A word's root, on a tap, as the iOS app's `RootGlance`: the root's letters over their gist,
 * centered as the word stands over its gloss, and Details for the root's own sheet; or that it has
 * none.
 */
@Composable
private fun RootGlance(word: Word, onDetails: () -> Unit) {
  Column(
    Modifier.fillMaxWidth().padding(WSTokens.Space.md),
    horizontalAlignment = Alignment.CenterHorizontally,
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
  ) {
    val root = word.root
    if (root == null) {
      RoleText(stringResource(R.string.no_root), WSTokens.Role.subhead, tone = WSTokens.Color.ink2)
      return@Column
    }
    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
      RoleText(root.filterNot(Char::isWhitespace).toList().joinToString(" "), WSTokens.Role.heading, align = TextAlign.Center)
    }
    word.gist?.let { RoleText(it, WSTokens.Role.subhead, tone = WSTokens.Color.ink2, align = TextAlign.Center) }
    if (LocalQuran.current != null) {
      GlassAction(stringResource(R.string.details), null, onDetails, Modifier.padding(top = WSTokens.Space.xs))
    }
  }
}

/** What belongs to the translation read, a subtitle or a note, in its direction and face (`Directed`). */
@Composable
fun DirectedPrimary(content: @Composable () -> Unit) {
  val choices by LocalReaderSettings.current.choices.collectAsState()
  Directed(choices.primary, content)
}

/**
 * A verse's footnotes, in the caption role and the second ink, italic as a note is; upright in
 * Persian and Urdu, whose script does not slant.
 */
@Composable
fun Footnotes(key: VerseKey, notes: List<String>, modifier: Modifier = Modifier) {
  Column(modifier, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    for (note in notes) {
      DirectedPrimary {
        RoleText(footnoteText(key, note), WSTokens.Role.caption, Modifier.fillMaxWidth(), tone = WSTokens.Color.ink2, italic = !LocalNaskh.current)
      }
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
