package org.wikisubmission.android.features.quran

import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.drawText
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.geometry.Offset
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.Canvas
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
import androidx.compose.ui.platform.LocalWindowInfo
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
 * voice's serif at the reading role, hyphenated, justified from the narrow breakpoint's width and
 * ragged on a phone, where a line holds too few words to justify and the gaps between them open
 * into rivers; its first line indented unless it is `flush` (one that opens the sura or a
 * section) or reads from the right; each verse's number small, raised and in the accent before
 * it, its footnote marks raised in the accent; the verse picked washed. `original` sets the
 * Arabic, from the right in the Quran face at the Arabic's size, justified at every width. A tap
 * on a verse names it. Words break where the system's hyphenator breaks them: it takes no limit,
 * so the site's and the iOS app's three letters each side are not kept here.
 *
 * A paragraph that `opens` the sura or a section sets its first line in the face's small caps, as
 * print does and the iOS app's `BookText`, found by setting it in them and reading where its first
 * line ends. One that `drops` its initial (`drops`) sets its first letter two lines deep beside
 * them, leaving the first verse's number out, as print does; Compose flows no text around a shape,
 * so those two lines are set narrowed, drawn beside the initial, and the rest runs on beneath at
 * the full width.
 */
@Composable
fun BookParagraph(
  paragraph: Paragraph,
  translation: Translation,
  original: Boolean,
  flush: Boolean,
  marked: Set<Int>,
  onVerse: (Int) -> Unit,
  modifier: Modifier = Modifier,
  opens: Boolean = false,
  drops: Boolean = false,
) {
  val accent = WSTokens.Color.accent.color
  val wash = WSTokens.Color.accentHighlight.color
  val ink = WSTokens.Color.ink1.color
  val rightToLeft = original || translation.rightToLeft
  val dropping = drops && !rightToLeft
  val text = remember(paragraph, original, marked, accent, wash, dropping) { setParagraph(paragraph, original, marked, accent, wash, dropping) }
  val base = if (original) WSTokens.Role.arabic.style().copy(fontFamily = LocalQuranFace.current) else WSTokens.Role.reading.style()
  // A phone, as the roles tell one (`TextRole.style`): below the site's narrow breakpoint.
  val phone = with(LocalDensity.current) { LocalWindowInfo.current.containerSize.width.toDp() } < WSTokens.Breakpoint.md
  val style =
    base.copy(
      color = ink,
      textAlign = if (phone && !original) TextAlign.Start else TextAlign.Justify,
      hyphens = Hyphens.Auto,
      lineBreak = LineBreak.Paragraph,
      // A right to left script keeps its first line at the edge: the indent read as a slip.
      textIndent = if (flush || rightToLeft || dropping) null else TextIndent(firstLine = TextUnit(1.5f, TextUnitType.Em)),
    )
  val measurer = rememberTextMeasurer()
  val density = LocalDensity.current
  CompositionLocalProvider(LocalLayoutDirection provides if (rightToLeft) LayoutDirection.Rtl else LayoutDirection.Ltr) {
    BoxWithConstraints(modifier.fillMaxWidth()) {
      val width = constraints.maxWidth
      val line = with(density) { style.lineHeight.toPx() }
      val initial = paragraph.verses.first().text.firstOrNull()?.takeIf { dropping }
      val initialLayout = initial?.let {
        measurer.measure(
          it.toString(),
          style.copy(fontSize = with(density) { (line * INITIAL_LINES).toSp() }, lineHeight = with(density) { (line * INITIAL_LINES).toSp() }, textIndent = null, textAlign = TextAlign.Start, hyphens = Hyphens.None),
        )
      }
      // Beside the initial the first lines are set narrower by its width and a little air.
      val gutter = initialLayout?.let { it.size.width + (line * INITIAL_AIR).toInt() } ?: 0
      val narrow = (width - gutter).coerceAtLeast(1)
      val set = remember(text, narrow, opens, rightToLeft, style) {
        var shown = text
        if (opens && !rightToLeft && text.isNotEmpty()) {
          val first = measurer.measure(capped(text, text.length), style, constraints = Constraints(maxWidth = narrow)).getLineEnd(0)
          shown = capped(text, first)
        }
        shown to measurer.measure(shown, style, constraints = Constraints(maxWidth = narrow))
      }
      val (shown, layout) = set
      if (initialLayout == null) {
        Text(
          shown,
          Modifier.fillMaxWidth().pointerInput(shown) {
            detectTapGestures { at -> verseAt(shown, layout.getOffsetForPosition(at))?.let(onVerse) }
          },
          style = style,
        )
        return@BoxWithConstraints
      }
      // The two lines beside the initial, drawn from the narrow setting, where the second is not
      // the paragraph's last and so is justified as the lines after it are.
      val beside = minOf(INITIAL_LINES_HELD, layout.lineCount)
      val split = layout.getLineEnd(beside - 1)
      // The two lines alone are drawn: what the narrow setting runs on with is set again beneath.
      val lines = layout.getLineBottom(beside - 1)
      // The initial, short of two lines, stands within them; the lines' own height keeps the spacing.
      val top = lines
      val rest = shown.subSequence(split, shown.length)
      val first = paragraph.verses.first().number
      Column(Modifier.fillMaxWidth()) {
        Canvas(
          Modifier.fillMaxWidth().height(with(density) { top.toDp() }).pointerInput(shown) {
            detectTapGestures { at ->
              // The initial stands for the first verse.
              if (at.x < gutter) onVerse(first) else verseAt(shown, layout.getOffsetForPosition(Offset(at.x - gutter, at.y)))?.let(onVerse)
            }
          }.clearAndSetSemantics { contentDescription = "$initial" + shown.text.substring(0, split) },
        ) {
          drawText(initialLayout, topLeft = Offset(0f, -line * INITIAL_RISE))
          clipRect(top = 0f, bottom = lines) { drawText(layout, topLeft = Offset(gutter.toFloat(), 0f)) }
        }
        if (rest.isNotBlank()) {
          // The rest at the full width, its first character the next line's, so no space leads it.
          val trimmed = rest.text.indexOfFirst { !it.isWhitespace() }.coerceAtLeast(0)
          val after = rest.subSequence(trimmed, rest.length)
          var restLayout by remember { mutableStateOf<TextLayoutResult?>(null) }
          Text(
            after,
            Modifier.fillMaxWidth().pointerInput(after) {
              detectTapGestures { at -> restLayout?.let { verseAt(after, it.getOffsetForPosition(at)) }?.let(onVerse) }
            },
            style = style.copy(textIndent = null),
            onTextLayout = { restLayout = it },
          )
        }
      }
    }
  }
}

/** The verse a place in the paragraph's text belongs to, by its tag. */
private fun verseAt(text: AnnotatedString, offset: Int): Int? = text.getStringAnnotations(VERSE, offset, offset).firstOrNull()?.item?.toIntOrNull()

/** The text with its body set in the face's small caps up to `end`, as print sets an opening line. */
private fun capped(text: AnnotatedString, end: Int): AnnotatedString =
  buildAnnotatedString {
    append(text)
    addStyle(SpanStyle(fontFeatureSettings = "smcp"), 0, end.coerceAtMost(text.length))
  }

/**
 * Whether a paragraph's opening letter drops two lines, as the site's `splitInitial` and the iOS
 * app's `Book.drops` decide: the sura's first paragraph, 45 words or more, in a Latin, Greek or
 * Cyrillic script, opening on a letter.
 */
fun drops(paragraph: Paragraph, translation: Translation): Boolean {
  if (translation !in INITIAL_SCRIPTS) return false
  if (paragraph.verses.firstOrNull()?.text?.firstOrNull()?.isLetter() != true) return false
  return paragraph.verses.sumOf { verse -> verse.text.split(' ').count { it.isNotEmpty() } } >= INITIAL_WORDS
}

private val INITIAL_SCRIPTS = setOf(
  Translation.English, Translation.Turkish, Translation.French, Translation.German,
  Translation.Spanish, Translation.Bahasa, Translation.Swedish, Translation.Russian,
)
private const val INITIAL_WORDS = 45

/** The initial two lines deep, its box just short of them, a little air beside it and raised a touch, as the iOS app sets it. */
private const val INITIAL_LINES = 1.9f
private const val INITIAL_LINES_HELD = 2
private const val INITIAL_AIR = 0.12f
private const val INITIAL_RISE = 0.12f

private fun setParagraph(paragraph: Paragraph, original: Boolean, marked: Set<Int>, accent: Color, wash: Color, dropping: Boolean): AnnotatedString =
  buildAnnotatedString {
    val raised = BaselineShift(RAISE)
    for ((index, verse) in paragraph.verses.withIndex()) {
      if (index > 0) append(" ")
      val start = length
      var body = if (original) verse.arabic else verse.text
      // The opening verse with its initial dropped leaves its number out, as print does.
      if (dropping && index == 0) {
        body = body.drop(1)
      } else {
        withStyle(SpanStyle(fontSize = TextUnit(NUMBER_SIZE, TextUnitType.Em), color = accent, baselineShift = raised)) {
          append("${verse.number} ")
        }
      }
      for ((part, piece) in body.split(Marks.MARK).withIndex()) {
        if (part > 0) withStyle(SpanStyle(fontSize = TextUnit(MARK_SIZE, TextUnitType.Em), color = accent, baselineShift = raised)) { append("*") }
        append(piece)
      }
      addStringAnnotation(VERSE, verse.number.toString(), start, length)
      if (verse.number in marked) addStyle(SpanStyle(background = wash), start, length)
    }
  }

/** A verse's number against its first word, as print sets it: a size and a lift of the text's. */
private const val NUMBER_SIZE = 0.65f
private const val MARK_SIZE = 0.7f
private const val RAISE = 0.55f

/**
 * The book's small voice, as the iOS app's `Book.small`: the serif at the subhead's size, its
 * figures old style; in the face's small caps where `caps`, the capitals too unless `capitals`
 * keeps them whole.
 */
@Composable
fun bookSmall(caps: Boolean = false, capitals: Boolean = false): TextStyle =
  WSTokens.Role.subhead.style().copy(
    fontFamily = WSTokens.Role.reading.style().fontFamily,
    fontFeatureSettings = listOfNotNull("onum", "pnum", "smcp".takeIf { caps }, "c2sc".takeIf { caps && !capitals }).joinToString(", "),
  )

/**
 * A section's heading in the book, as the site's `.book-heading` and the iOS app's: the book's
 * small voice in small caps, spaced, centered in the second ink, a heading to a screen reader.
 */
@Composable
fun BookHeading(text: String, modifier: Modifier = Modifier) {
  Text(
    text,
    modifier.fillMaxWidth().padding(top = WSTokens.Space.lg).semantics { heading() },
    color = WSTokens.Color.ink2.color,
    style = bookSmall(caps = true).copy(letterSpacing = TextUnit(HEADING_TRACKING, TextUnitType.Em), textAlign = TextAlign.Center),
  )
}

private const val HEADING_TRACKING = 0.08f

/**
 * A paragraph's footnotes, after it under a short rule, as the site's `.book-flow-note`: each
 * "*2:255 The note" at the subhead's size in the second ink, the mark and its key in the accent,
 * ragged, since at a note's size a justified line gaps.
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
          style = WSTokens.Role.subhead.style().copy(fontFamily = WSTokens.Role.reading.style().fontFamily, textAlign = TextAlign.Start, hyphens = Hyphens.Auto),
        )
      }
    }
  }
}
