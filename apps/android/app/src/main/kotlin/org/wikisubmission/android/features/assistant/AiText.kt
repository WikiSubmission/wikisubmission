package org.wikisubmission.android.features.assistant

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.layout
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import org.wikisubmission.android.R
import org.wikisubmission.android.design.floatingGlass
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.android.design.entering
import org.wikisubmission.android.features.daily.StudyVerse
import org.wikisubmission.android.features.quran.HeldVerse
import org.wikisubmission.android.features.quran.LocalCitations
import org.wikisubmission.android.features.quran.LocalQuran
import org.wikisubmission.android.features.quran.LocalReaderSettings
import org.wikisubmission.android.features.quran.NoteReference
import org.wikisubmission.android.features.quran.QuranSource
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * AI text as the site and the iOS app read it (`ai-markup.ts`, `AiText`): line by line into
 * blocks, each with its inline marks, and every verse, appendix or the introduction it names a link
 * that `LocalCitations` opens.
 */
object AiText {
  sealed interface Block {
    data class Heading(val text: String) : Block

    data class Paragraph(val text: String) : Block

    data class Items(val ordered: Boolean, val items: List<String>) : Block
  }

  private val heading = Regex("""#{1,6}\s+(.*)""")
  private val item = Regex("""([-*•]|\d+[.)])\s+(.*)""")

  /**
   * A `#` line is a heading; item lines (`-`, `*`, `•`, `1.`, `1)`) a list, numbered when their
   * markers are, items a blank line apart still one list; a blank line or another kind of line ends
   * a paragraph, whose lines run on as one.
   */
  fun blocks(text: String): List<Block> {
    val blocks = mutableListOf<Block>()
    val lines = mutableListOf<String>()
    fun close() {
      if (lines.isNotEmpty()) blocks += Block.Paragraph(lines.joinToString(" "))
      lines.clear()
    }
    for (raw in text.trim().split("\n")) {
      val line = raw.trim()
      val h = heading.matchEntire(line)
      val i = item.matchEntire(line)
      when {
        line.isEmpty() -> close()
        h != null -> {
          close()
          blocks += Block.Heading(h.groupValues[1])
        }
        i != null -> {
          close()
          val ordered = i.groupValues[1].first().isDigit()
          val last = blocks.lastOrNull()
          if (last is Block.Items && last.ordered == ordered) blocks[blocks.size - 1] = last.copy(items = last.items + i.groupValues[2])
          else blocks += Block.Items(ordered, listOf(i.groupValues[2]))
        }
        else -> lines += line
      }
    }
    close()
    return blocks
  }

  /** The most verses one citation shows as cards, `MAX_VERSE_CARDS` in the contract. */
  const val MAX_VERSE_CARDS = 5

  private const val KEY = """\d{1,3}:\d{1,3}(?:-\d{1,3})?"""
  private val alone = Regex("""\(($KEY(?:\s*[,;]\s*$KEY)*)\)\.?(?:\s*["“”„«](.+)["“”»]\.?)?""")
  private val cited = Regex("""(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?""")

  /** The verses a paragraph shows as cards, and the words marked on the one that has them. */
  data class VerseCards(val keys: List<VerseKey>, val phrase: String? = null)

  /**
   * The verses a paragraph shows as cards, where it is a citation standing alone, "(20:71)" or
   * "(20:71-73)", or with the words to mark after it in double quotes, `(20:71) "the words"`, as the site reads one (`verseCards` in `ai-markup.ts`). Null for any other
   * paragraph, for a verse that does not exist and for more verses than cards are drawn for, each
   * of which stays the link it reads as.
   */
  fun verseCards(paragraph: String): VerseCards? {
    val match = alone.matchEntire(paragraph.trim()) ?: return null
    val keys = linkedSetOf<VerseKey>()
    for (m in cited.findAll(match.groupValues[1])) {
      val (chapter, first) = m.groupValues.subList(1, 3).map(String::toInt)
      val last = m.groupValues[3].toIntOrNull() ?: first
      if (first < 1 || last < first || last - first >= MAX_VERSE_CARDS || last > VerseKey.count(chapter)) return null
      for (verse in first..last) keys += VerseKey(chapter, verse)
    }
    return if (keys.size <= MAX_VERSE_CARDS) VerseCards(keys.toList(), match.groups[2]?.value) else null
  }

  private val openCard = Regex("""(?:^|\n[^\S\n]*\n)\s*\([\d:,;\s-]*(?:\)\.?\s*(?:["“”„«][^\n]*)?)?\s*$""")

  /**
   * An answer still being written, without a last line that may be about to show as a card: it
   * waits until what follows tells, so a card never begins as its key in parentheses.
   */
  fun withoutOpenCard(text: String): String = text.replace(openCard, "")

  /** The verses the blocks show as cards, in order. */
  fun cardsIn(blocks: List<Block>): List<VerseKey> =
    blocks.flatMap { block -> (block as? Block.Paragraph)?.let { verseCards(it.text) }?.keys.orEmpty() }

  /**
   * The blocks as far as the first card whose verse is not ready, so a card arrives with its words
   * in it and nothing after it is pushed down as they fill in.
   */
  fun upToUnreadCard(blocks: List<Block>, ready: Set<VerseKey>): List<Block> =
    blocks.takeWhile { block -> cardsIn(listOf(block)).all { it in ready } }

  /** How a chat's answer draws the verses it cites on a line of their own: as cards, the last line waiting while it is still written. */
  enum class Cards { Whole, Writing }

  /** A run of the text, whether it is bold or italic, and where it links, as a sentence naming a Library work does. */
  data class Run(val text: String, val bold: Boolean, val italic: Boolean, val link: String? = null)

  private val marks = Regex("""\[([^\]\n]+)\]\(([^)\s]+)\)|\*\*(.+?)\*\*|__(.+?)__|(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])|(?<![\w_])_(?!\s)(.+?)(?<!\s)_(?![\w_])""")

  /**
   * The inline marks: `**bold**`, `__bold__`, `*italic*`, `_italic_` and a link
   * (`[Submitters Perspective](/library/work/...)`); the rest plain.
   */
  fun runs(text: String): List<Run> {
    val out = mutableListOf<Run>()
    var at = 0
    for (m in marks.findAll(text)) {
      if (m.range.first > at) out += Run(text.substring(at, m.range.first), bold = false, italic = false)
      val linked = m.groups[1]
      val bold = m.groups[3] ?: m.groups[4]
      out +=
        when {
          linked != null -> Run(linked.value, bold = false, italic = false, link = m.groups[2]!!.value)
          bold != null -> Run(bold.value, bold = true, italic = false)
          else -> Run((m.groups[5] ?: m.groups[6])!!.value, bold = false, italic = true)
        }
      at = m.range.last + 1
    }
    if (at < text.length) out += Run(text.substring(at), bold = false, italic = false)
    return out
  }

  /** The superscript digits a footnote is written in, zero to nine, as the service writes them. */
  private const val SUPERSCRIPTS = "\u2070\u00B9\u00B2\u00B3\u2074\u2075\u2076\u2077\u2078\u2079"
  private val footnote = Regex("[$SUPERSCRIPTS]+")

  /** A piece of a run: plain words, or a footnote's number and the number it reads as. */
  data class Piece(val text: String, val note: Int?)

  /** A run cut at its footnotes, each the superscript number after a claim, as the site's are. */
  fun footnotes(text: String): List<Piece> {
    val out = mutableListOf<Piece>()
    var at = 0
    for (m in footnote.findAll(text)) {
      if (m.range.first > at) out += Piece(text.substring(at, m.range.first), null)
      out += Piece(m.value, m.value.map { SUPERSCRIPTS.indexOf(it) }.joinToString("").toIntOrNull())
      at = m.range.last + 1
    }
    if (at < text.length) out += Piece(text.substring(at), null)
    return out
  }

  private val address = Regex("""https?://[^\s<>"]+""")

  /**
   * A run cut at the addresses it writes out ("https://example.org/page"), each marked as one, as
   * the site's `spansOf` reads a work's text: what ends its sentence, or closes a parenthesis
   * around it, is not the address's.
   */
  fun addresses(text: String): List<Pair<String, Boolean>> {
    val out = mutableListOf<Pair<String, Boolean>>()
    var at = 0
    for (m in address.findAll(text)) {
      var href = m.value.trimEnd('.', ',', ';', ':', '!', '?', '\'', '"', '\u2019', '\u201d', ']')
      while (href.endsWith(")") && '(' !in href) href = href.dropLast(1).trimEnd('.', ',', ';', ':', '!', '?')
      if (m.range.first > at) out += text.substring(at, m.range.first) to false
      out += href to true
      at = m.range.first + href.length
    }
    if (at < text.length) out += text.substring(at) to false
    return out
  }
}

/** Opens what a footnote or a linked work names; none leaves them plain. */
val LocalSourceOpen = staticCompositionLocalOf<((AssistantClient.Source) -> Unit)?> { null }

/** Opens a path on the site an answer linked, a Library work in the app; none leaves the link plain. */
val LocalPathOpen = staticCompositionLocalOf<((String) -> Unit)?> { null }

/**
 * A line of AI text with its marks, and its citations links in the accent where they open: a
 * verse, an appendix or the introduction it names, a Library work it links, and each footnote,
 * bold at its sentence's size, opening the source it numbers (`sources`). In a work's text
 * (`addresses`), an address written out is a link too, which an answer's never is.
 */
@Composable
fun aiText(text: String, sources: List<AssistantClient.Source> = emptyList(), addresses: Boolean = false): AnnotatedString {
  val open = LocalCitations.current
  val openSource = LocalSourceOpen.current
  val openPath = LocalPathOpen.current
  val accent = SpanStyle(color = WSTokens.Color.accent.color)
  return buildAnnotatedString {
    for (run in AiText.runs(text)) {
      val style = SpanStyle(fontWeight = if (run.bold) FontWeight.SemiBold else null, fontStyle = if (run.italic) FontStyle.Italic else null)
      withStyle(style) {
        if (run.link != null) {
          if (openPath == null) append(run.text)
          else withLink(LinkAnnotation.Clickable(run.link, TextLinkStyles(accent)) { openPath(run.link) }) { append(run.text) }
          return@withStyle
        }
        for ((words, address) in if (addresses) AiText.addresses(run.text) else listOf(run.text to false)) {
          if (address) {
            withLink(LinkAnnotation.Url(words, TextLinkStyles(accent))) { append(words) }
            continue
          }
          for (part in AiText.footnotes(words)) {
            if (part.note != null) {
              // The superscript digits are small already; bold keeps them seen.
              val source = sources.firstOrNull { it.footnote == part.note }
              withStyle(SpanStyle(fontWeight = FontWeight.Bold)) {
                if (source == null || openSource == null) append(part.text)
                else withLink(LinkAnnotation.Clickable("note-${part.note}", TextLinkStyles(accent)) { openSource(source) }) { append(part.text) }
              }
              continue
            }
            // No sura is named for a bare "verse 4", so only full keys, appendices and the introduction link.
            for (piece in NoteReference.cut(part.text, chapter = 0)) {
              if (open == null || piece is NoteReference.Plain) append(piece.text)
              else withLink(LinkAnnotation.Clickable(piece.text, TextLinkStyles(accent)) { open(piece) }) { append(piece.text) }
            }
          }
        }
      }
    }
  }
}

/**
 * AI text set as the iOS app's `AiBlocks`: headings in the heading role, a step above; paragraphs
 * and lists at the lead's size in the regular weight, a step apart, list markers hanging. In a
 * chat (`cards`), a verse cited on a line of its own stands there as its compact card, which opens
 * its sheet.
 */
@Composable
fun AiBlocks(text: String, modifier: Modifier = Modifier, sources: List<AssistantClient.Source> = emptyList(), ink: Tone = WSTokens.Color.ink1, cards: AiText.Cards? = null) {
  val quran = LocalQuran.current
  val open = LocalCitations.current
  val weight = FontWeight.Normal
  val blocks = AiText.blocks(if (cards == AiText.Cards.Writing) AiText.withoutOpenCard(text) else text)
  // Each verse the text shows is read as its key arrives, and what follows a card waits until the
  // card has its words, so no card stands empty, in an answer being written or a page kept whole.
  // Only one that was being written when first drawn comes in with the fade.
  val arriving = remember { cards == AiText.Cards.Writing && quran != null }
  val read = if (cards != null && quran != null) readCards(AiText.cardsIn(blocks), quran) else null
  Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
    for (block in if (read != null) AiText.upToUnreadCard(blocks, read.keys) else blocks) {
      val shown = if (cards != null && quran != null && block is AiText.Block.Paragraph) AiText.verseCards(block.text) else null
      if (shown != null && quran != null) {
        var entered by remember { mutableStateOf(!arriving) }
        LaunchedEffect(Unit) { entered = true }
        Column(Modifier.entering(entered, 0, rise = false), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
          for (key in shown.keys) StudyVerse(key, "", quran, compact = true, phrase = shown.phrase, held = read?.get(key)) { open?.invoke(NoteReference.Cited(key, key.toString())) }
        }
        continue
      }
      when (block) {
        is AiText.Block.Heading ->
          RoleText(aiText(block.text, sources), WSTokens.Role.heading, Modifier.padding(top = WSTokens.Space.md).semantics { heading() }, tone = ink)
        is AiText.Block.Paragraph -> RoleText(aiText(block.text, sources), WSTokens.Role.lead, tone = ink, weight = weight)
        is AiText.Block.Items ->
          Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
            for ((index, item) in block.items.withIndex()) {
              Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
                // Every marker takes the room of the list's last and widest, so the items of a
                // list that runs past nine start on one line with the first nine.
                Box(Modifier.widthIn(min = WSTokens.Space.md), contentAlignment = Alignment.TopEnd) {
                  if (block.ordered) {
                    RoleText("${block.items.size}.", WSTokens.Role.lead, Modifier.alpha(0f).clearAndSetSemantics {}, weight = weight, features = TABULAR)
                  }
                  RoleText(if (block.ordered) "${index + 1}." else "•", WSTokens.Role.lead, tone = WSTokens.Color.ink3, weight = weight, features = TABULAR)
                }
                RoleText(aiText(item, sources), WSTokens.Role.lead, Modifier.weight(1f), tone = ink, weight = weight)
              }
            }
          }
      }
    }
  }
}

/** The longest an answer waits on one verse's read before its card stands without its words. */
private const val CARD_WAIT_MS = 2500L

/** The verses an answer shows, each read once as its key arrives; null for one that could not be read in time. */
@Composable
private fun readCards(keys: List<VerseKey>, quran: QuranSource): Map<VerseKey, HeldVerse?> {
  val choices by LocalReaderSettings.current.choices.collectAsState()
  val primary = choices.primary
  val scope = rememberCoroutineScope()
  val asked = remember(primary) { mutableSetOf<VerseKey>() }
  val read = remember(primary) { mutableStateMapOf<VerseKey, HeldVerse?>() }
  LaunchedEffect(keys, primary) {
    for (key in keys.filter(asked::add)) {
      scope.launch {
        read[key] = withTimeoutOrNull(CARD_WAIT_MS) { runCatching { HeldVerse.of(quran.verse(key, primary), key.verse) }.getOrNull() }
      }
    }
  }
  return read
}

/**
 * What an answer drew on, as the iOS app's `AiSourceRows`: a group a kind, each under its label.
 * Verses and Documents are rails of small glass chips that scroll sideways, reaching `bleed` past
 * the column to the page's edge; the Library's excerpts follow one a line, each with its glyph (a
 * recording or a page), its work and where in it. A source a footnote numbers carries its number.
 */
@Composable
fun AiSourceRows(sources: List<AssistantClient.Source>, open: (AssistantClient.Source) -> Unit, bleed: Dp = 0.dp) { // tokens-allow: no reach past the column unless asked
  val verses = sources.filter { it.verseKey != null }
  val documents = sources.filter { it.kind == "introduction" } + sources.filter { it.kind == "appendix" }
  val excerpts = sources.filter { it.kind == "excerpt" }
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    if (verses.isNotEmpty()) SourceRail(stringResource(R.string.verses), verses, open, bleed)
    if (documents.isNotEmpty()) SourceRail(stringResource(R.string.documents), documents, open, bleed)
    if (excerpts.isNotEmpty()) {
      Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
        RoleText(stringResource(R.string.library), WSTokens.Role.caption, tone = WSTokens.Color.ink3)
        for (source in excerpts) Excerpt(source, open)
      }
    }
  }
}

@Composable
private fun SourceRail(label: String, items: List<AssistantClient.Source>, open: (AssistantClient.Source) -> Unit, bleed: Dp) {
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
    RoleText(label, WSTokens.Role.caption, tone = WSTokens.Color.ink3)
    Row(
      Modifier.layout { measurable, constraints ->
        // Out to the page's edge on either side, so a long rail scrolls under it and never past it.
        val reach = bleed.roundToPx()
        val placeable = measurable.measure(constraints.copy(minWidth = constraints.maxWidth + reach * 2, maxWidth = constraints.maxWidth + reach * 2))
        layout(constraints.maxWidth, placeable.height) { placeable.place(-reach, 0) }
      }.horizontalScroll(rememberScrollState()).padding(horizontal = bleed),
      horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
    ) {
      for (source in items) {
        val name = if (source.isVerseNote) "${stringResource(R.string.footnote)} ${source.label}" else source.label
        val spoken = source.footnote?.let { stringResource(R.string.source_numbered, it, name) } ?: name
        Row(
          Modifier.heightIn(min = WSTokens.Space.hitSm)
            .clip(CircleShape)
            .floatingGlass(CircleShape)
            .clickable(role = Role.Button, onClick = { open(source) })
            .padding(horizontal = WSTokens.Space.controlXSm)
            .clearAndSetSemantics { contentDescription = spoken },
          horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
          verticalAlignment = Alignment.CenterVertically,
        ) {
          source.footnote?.let { RoleText("$it", WSTokens.Role.caption, tone = WSTokens.Color.ink3, features = TABULAR) }
          RoleText(name, WSTokens.Role.labelSm, weight = FontWeight.SemiBold, maxLines = 1, features = TABULAR)
        }
      }
    }
  }
}

/** One excerpt: its glyph, its work, where in it, and an arrow out when it leaves the app. */
@Composable
private fun Excerpt(source: AssistantClient.Source, open: (AssistantClient.Source) -> Unit) {
  val leaves = source.url?.let { it.startsWith("http://") || it.startsWith("https://") } == true
  val spoken = listOfNotNull(source.footnote?.let { stringResource(R.string.source_number, it) }, source.label, source.detail).joinToString(", ")
  Row(
    Modifier.fillMaxWidth()
      .heightIn(min = WSTokens.Space.hitSm)
      .then(if (source.url != null) Modifier.clickable(role = Role.Button, onClick = { open(source) }) else Modifier)
      .clearAndSetSemantics { contentDescription = spoken },
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    source.footnote?.let { RoleText("$it", WSTokens.Role.caption, tone = WSTokens.Color.ink3, features = TABULAR) }
    Icon(
      painterResource(if (source.from == "recording") R.drawable.waveform_glyph else R.drawable.document_glyph),
      contentDescription = null,
      Modifier.size(WSTokens.Icon.sm),
      tint = WSTokens.Color.ink3.color,
    )
    RoleText(source.label, WSTokens.Role.labelSm, Modifier.weight(1f, fill = false), maxLines = 1)
    source.detail?.let { RoleText(it, WSTokens.Role.labelSm, tone = WSTokens.Color.ink3, maxLines = 1, features = TABULAR) }
    if (leaves) Icon(painterResource(R.drawable.open_external_glyph), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
  }
}
