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
import org.wikisubmission.tokens.LocalNaskh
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

    /**
     * The same two for a paragraph with texts set beside it: each stands with its own in every
     * text, and a long one sent the eye too far to find its place in the next.
     */
    const val PAIRED_FEWEST = 30
    const val PAIRED_MOST = 80

    /**
     * A sura gathered into paragraphs: a subtitle starts one, and the counts above end one, the
     * shorter two where it is `paired`. Without `notes` none is kept and only the length ends a
     * paragraph, as the site gathers a book whose footnotes are off.
     */
    fun gather(text: SuraText, paired: Boolean = false, notes: Boolean = true): List<Paragraph> {
      val fewest = if (paired) PAIRED_FEWEST else FEWEST
      val most = if (paired) PAIRED_MOST else MOST
      val result = mutableListOf<Paragraph>()
      var verses = mutableListOf<Verse>()
      var subtitle: String? = null
      var kept = mutableListOf<Pair<VerseKey, String>>()
      var count = 0
      fun close() {
        if (verses.isEmpty()) return
        result += Paragraph(verses, subtitle, kept)
        verses = mutableListOf()
        subtitle = null
        kept = mutableListOf()
        count = 0
      }
      for (verse in text.numbered) {
        text.subtitles[verse.number]?.let { heading ->
          close()
          subtitle = heading
        }
        verses += verse
        count += Marks.plain(verse.text).split(' ').count { it.isNotEmpty() }
        val own = if (notes) text.footnotes[verse.number].orEmpty() else emptyList()
        kept += own.map { verse.key to it }
        if ((own.isNotEmpty() && count >= fewest) || count >= most) close()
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
 * the full width. Without `notes` the verses carry no footnote marks, for a book whose footnotes
 * are off.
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
  notes: Boolean = true,
) {
  val accent = WSTokens.Color.accent.color
  val wash = WSTokens.Color.accentHighlight.color
  val ink = WSTokens.Color.ink1.color
  val rightToLeft = original || translation.rightToLeft
  val dropping = drops && !rightToLeft
  val text = remember(paragraph, original, marked, accent, wash, dropping, notes) {
    setVerses(paragraph.verses, marked, accent, accent, wash, dropping) { if (original) it.arabic else if (notes) it.text else it.plain }
  }
  val base = if (original) bookArabic() else WSTokens.Role.reading.style(naskh = rightToLeft)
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

/**
 * The Arabic as the book sets it: the Quran face at its role's size, on a leading 2.2 times that,
 * as the site's Reading and the iOS app's `Book.arabicLeading`, so the marks above and below a line
 * never meet the next.
 */
@Composable
private fun bookArabic(): TextStyle =
  WSTokens.Role.arabic.style().let { it.copy(fontFamily = LocalQuranFace.current, lineHeight = it.fontSize * ARABIC_LEADING) }

private const val ARABIC_LEADING = 2.2f

/**
 * One of the texts set beside a paragraph of the translation, the same verses in it, as the iOS
 * app's `Book.beside` and the site's Reading set its pairs: the Arabic from the right in the Quran
 * face, justified at every width; another translation as the book's own type, without its footnote
 * marks, since the notes shown are the translation's; the transliteration in the second ink and
 * ragged, an aid to the Arabic rather than a text to read through. Flush, each verse under its
 * number in the second ink, since the accent's are the translation's own; a verse picked or
 * recited is washed here as it is there, and a tap on a verse names it.
 */
@Composable
fun BookPair(paragraph: Paragraph, pair: Additional, marked: Set<Int>, onVerse: (Int) -> Unit, modifier: Modifier = Modifier) {
  val other = (pair as? Additional.Other)?.translation
  val aid = pair == Additional.Transliteration
  val arabic = other == null && !aid
  val rightToLeft = arabic || other?.rightToLeft == true
  val accent = WSTokens.Color.accent.color
  val wash = WSTokens.Color.accentHighlight.color
  val second = WSTokens.Color.ink2.color
  val text = remember(paragraph, pair, marked, accent, wash, second) {
    setVerses(paragraph.verses, marked, second, accent, wash, dropping = false) { verse ->
      when {
        arabic -> verse.arabic
        aid -> verse.transliterated
        else -> Marks.plain(other?.let { verse.others[it] }.orEmpty())
      }
    }
  }
  val base = if (arabic) bookArabic() else WSTokens.Role.reading.style(naskh = rightToLeft)
  val phone = with(LocalDensity.current) { LocalWindowInfo.current.containerSize.width.toDp() } < WSTokens.Breakpoint.md
  val style =
    base.copy(
      color = if (aid) second else WSTokens.Color.ink1.color,
      textAlign = if (aid || (phone && !arabic)) TextAlign.Start else TextAlign.Justify,
      hyphens = Hyphens.Auto,
      lineBreak = LineBreak.Paragraph,
    )
  var layout by remember { mutableStateOf<TextLayoutResult?>(null) }
  CompositionLocalProvider(LocalLayoutDirection provides if (rightToLeft) LayoutDirection.Rtl else LayoutDirection.Ltr) {
    Text(
      text,
      modifier.fillMaxWidth().pointerInput(text) {
        detectTapGestures { at -> layout?.let { verseAt(text, it.getOffsetForPosition(at)) }?.let(onVerse) }
      },
      style = style,
      onTextLayout = { layout = it },
    )
  }
}

/**
 * The texts that stand across from the translation where the two face each other, as the site's
 * columns have them (`bookPair`): the Arabic and its transliteration, the other translations then
 * under the translation's own; with neither on, the other translations.
 */
fun across(beside: List<Additional>): List<Additional> {
  val script = beside.filter { it == Additional.Arabic || it == Additional.Transliteration }
  return script.ifEmpty { beside }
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

/** Verses run on as one paragraph, each under its number in `number`, its words from `words`. */
private fun setVerses(
  verses: List<Verse>,
  marked: Set<Int>,
  number: Color,
  accent: Color,
  wash: Color,
  dropping: Boolean,
  words: (Verse) -> String,
): AnnotatedString =
  buildAnnotatedString {
    val raised = BaselineShift(RAISE)
    for ((index, verse) in verses.withIndex()) {
      if (index > 0) append(" ")
      val start = length
      var body = words(verse)
      // The opening verse with its initial dropped leaves its number out, as print does.
      if (dropping && index == 0) {
        body = body.drop(1)
      } else {
        withStyle(SpanStyle(fontSize = TextUnit(NUMBER_SIZE, TextUnitType.Em), color = number, baselineShift = raised)) {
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
 * keeps them whole, and spaced by `tracking`. Persian and Urdu stand unspaced, since a space let
 * in between their letters parts the ones that join.
 */
@Composable
fun bookSmall(caps: Boolean = false, capitals: Boolean = false, tracking: Float = 0f): TextStyle =
  WSTokens.Role.subhead.style().copy(
    fontFamily = WSTokens.Role.reading.style().fontFamily,
    fontFeatureSettings = listOfNotNull("onum", "pnum", "smcp".takeIf { caps }, "c2sc".takeIf { caps && !capitals }).joinToString(", "),
    letterSpacing = TextUnit(if (LocalNaskh.current) 0f else tracking, TextUnitType.Em),
  )

/**
 * A section's heading in the book, as the site's `.book-heading` and the iOS app's: the book's
 * small voice in small caps, spaced, centered in the second ink, a heading to a screen reader.
 */
@Composable
fun BookHeading(text: String, modifier: Modifier = Modifier) {
  DirectedPrimary {
    Text(
      text,
      modifier.fillMaxWidth().padding(top = WSTokens.Space.lg).semantics { heading() },
      color = WSTokens.Color.ink2.color,
      style = bookSmall(caps = true, tracking = HEADING_TRACKING).copy(textAlign = TextAlign.Center),
    )
  }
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
