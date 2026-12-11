package org.wikisubmission.android.features.quran

import androidx.compose.ui.text.TextStyle
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.BaselineShift
import androidx.compose.ui.text.style.Hyphens
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextIndent
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.TextUnitType
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.tokens.LocalQuranFace
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color
import org.wikisubmission.tokens.style

/**
 * A paragraph of a sura set as a book, as the iOS app's `Paragraph`: its verses, the subtitle
 * that opens it, and the footnotes its verses carry, which follow it.
 */
data class Paragraph(val verses: List<Verse>, val subtitle: String?, val footnotes: List<Pair<VerseKey, String>>) {
  val first: Int get() = verses.first().number

  companion object {
    /** The site's rules (`gather()`): a paragraph ends after a verse with footnotes once it holds this many words. */
    const val FEWEST = 60

    /** And after this many in any case. */
    const val MOST = 170

    /** A sura gathered into paragraphs: a subtitle starts one, and the counts above end one. */
    fun gather(text: SuraText): List<Paragraph> {
      val result = mutableListOf<Paragraph>()
      var verses = mutableListOf<Verse>()
      var subtitle: String? = null
      var notes = mutableListOf<Pair<VerseKey, String>>()
      var count = 0
      fun close() {
        if (verses.isEmpty()) return
        result += Paragraph(verses, subtitle, notes)
        verses = mutableListOf()
        subtitle = null
        notes = mutableListOf()
        count = 0
      }
      for (verse in text.numbered) {
        text.subtitles[verse.number]?.let { heading ->
          close()
          subtitle = heading
        }
        verses += verse
        count += Marks.plain(verse.text).split(' ').count { it.isNotEmpty() }
        val own = text.footnotes[verse.number].orEmpty()
        notes += own.map { verse.key to it }
        if ((own.isNotEmpty() && count >= FEWEST) || count >= MOST) close()
      }
      close()
      return result
    }
  }
}

/** The tag a run of the book carries: the verse it belongs to, by its number. */
private const val VERSE = "verse"

/**
 * A paragraph of the book, as the iOS app's `Book.paragraph` and the site's Reading set it: the
 * voice's serif at the reading role, justified and hyphenated, its first line indented unless it
 * is the sura's first or reads from the right; each verse's number small, raised and in the accent
 * before it, its footnote marks raised in the accent; the verse picked washed. `original` sets the
 * Arabic, from the right in the Quran face at the Arabic's size. A tap on a verse names it.
 */
@Composable
fun BookParagraph(
  paragraph: Paragraph,
  translation: Translation,
  original: Boolean,
  flush: Boolean,
  marked: Int?,
  onVerse: (Int) -> Unit,
  modifier: Modifier = Modifier,
) {
  val accent = WSTokens.Color.accent.color
  val wash = WSTokens.Color.accentHighlight.color
  val rightToLeft = original || translation.rightToLeft
  val text = remember(paragraph, original, marked, accent, wash) { setParagraph(paragraph, original, marked, accent, wash) }
  val base = if (original) WSTokens.Role.arabic.style().copy(fontFamily = LocalQuranFace.current) else WSTokens.Role.reading.style()
  val style =
    base.copy(
      textAlign = TextAlign.Justify,
      hyphens = Hyphens.Auto,
      lineBreak = LineBreak.Paragraph,
      // A right to left script keeps its first line at the edge: the indent read as a slip.
      textIndent = if (flush || rightToLeft) null else TextIndent(firstLine = TextUnit(1.5f, TextUnitType.Em)),
    )
  var layout by remember { mutableStateOf<TextLayoutResult?>(null) }
  CompositionLocalProvider(LocalLayoutDirection provides if (rightToLeft) LayoutDirection.Rtl else LayoutDirection.Ltr) {
    Text(
      text,
      modifier.fillMaxWidth().pointerInput(text) {
        detectTapGestures { at ->
          val offset = layout?.getOffsetForPosition(at) ?: return@detectTapGestures
          text.getStringAnnotations(VERSE, offset, offset).firstOrNull()?.item?.toIntOrNull()?.let(onVerse)
        }
      },
      color = WSTokens.Color.ink1.color,
      style = style,
      onTextLayout = { layout = it },
    )
  }
}

private fun setParagraph(paragraph: Paragraph, original: Boolean, marked: Int?, accent: Color, wash: Color): AnnotatedString =
  buildAnnotatedString {
    val raised = BaselineShift(RAISE)
    for ((index, verse) in paragraph.verses.withIndex()) {
      if (index > 0) append(" ")
      val start = length
      withStyle(SpanStyle(fontSize = TextUnit(NUMBER_SIZE, TextUnitType.Em), color = accent, baselineShift = raised)) {
        append("${verse.number} ")
      }
      val body = if (original) verse.arabic else verse.text
      for ((part, piece) in body.split(Marks.MARK).withIndex()) {
        if (part > 0) withStyle(SpanStyle(fontSize = TextUnit(MARK_SIZE, TextUnitType.Em), color = accent, baselineShift = raised)) { append("*") }
        append(piece)
      }
      addStringAnnotation(VERSE, verse.number.toString(), start, length)
      if (verse.number == marked) addStyle(SpanStyle(background = wash), start, length)
    }
  }

/** A verse's number against its first word, as print sets it: a size and a lift of the text's. */
private const val NUMBER_SIZE = 0.65f
private const val MARK_SIZE = 0.7f
private const val RAISE = 0.55f

/**
 * The book's small voice, as the iOS app's `Book.small`: the serif at the subhead's size, its
 * figures old style.
 */
@Composable
fun bookSmall(): TextStyle =
  WSTokens.Role.subhead.style().copy(fontFamily = WSTokens.Role.reading.style().fontFamily, fontFeatureSettings = "onum, pnum")

/**
 * Text in small caps, built rather than asked of the face: Android's serif has no small capitals
 * of its own and sets the feature as plain case. Each lowercase letter becomes a capital at
 * [SMALL_CAP] of the size; the capitals stand whole where `capitals`, else they are made small too.
 */
fun smallCaps(text: String, capitals: Boolean = false): AnnotatedString =
  buildAnnotatedString {
    for (char in text) {
      if (char.isLowerCase() || (!capitals && char.isUpperCase())) {
        withStyle(SpanStyle(fontSize = TextUnit(SMALL_CAP, TextUnitType.Em))) { append(char.uppercaseChar()) }
      } else {
        append(char)
      }
    }
  }

/** A small capital's size: the height of a lowercase letter in the serif. */
private const val SMALL_CAP = 0.78f

/**
 * A section's heading in the book, as the site's `.book-heading` and the iOS app's: the book's
 * small voice in small caps, spaced, centered in the second ink, a heading to a screen reader.
 */
@Composable
fun BookHeading(text: String, modifier: Modifier = Modifier) {
  Text(
    smallCaps(text),
    modifier.fillMaxWidth().padding(top = WSTokens.Space.lg).semantics { heading() },
    color = WSTokens.Color.ink2.color,
    style = bookSmall().copy(letterSpacing = TextUnit(HEADING_TRACKING, TextUnitType.Em), textAlign = TextAlign.Center),
  )
}

private const val HEADING_TRACKING = 0.08f

/**
 * A paragraph's footnotes, after it under a short rule, as the site's `.book-flow-note`: each
 * "*2:255 The note" at the subhead's size in the second ink, the mark and its key in the accent.
 */
@Composable
fun BookNotes(notes: List<Pair<VerseKey, String>>, translation: Translation, modifier: Modifier = Modifier) {
  Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
    Box(Modifier.width(WSTokens.Space.xl).height(WSTokens.hairline).background(WSTokens.Color.hairline2.color))
    for ((key, note) in notes) {
      Directed(translation) {
        Text(
          footnoteText(key, note),
          Modifier.fillMaxWidth(),
          color = WSTokens.Color.ink2.color,
          style = WSTokens.Role.subhead.style().copy(fontFamily = WSTokens.Role.reading.style().fontFamily, textAlign = TextAlign.Justify, hyphens = Hyphens.Auto),
        )
      }
    }
  }
}
