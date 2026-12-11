package org.wikisubmission.android.features.assistant

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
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
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.android.features.quran.LocalCitations
import org.wikisubmission.android.features.quran.NoteReference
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

  /** A run of the text and whether it is bold or italic. */
  data class Run(val text: String, val bold: Boolean, val italic: Boolean)

  private val marks = Regex("""\*\*(.+?)\*\*|__(.+?)__|(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])|(?<![\w_])_(?!\s)(.+?)(?<!\s)_(?![\w_])""")

  /** The inline marks: `**bold**`, `__bold__`, `*italic*` and `_italic_`; the rest plain. */
  fun runs(text: String): List<Run> {
    val out = mutableListOf<Run>()
    var at = 0
    for (m in marks.findAll(text)) {
      if (m.range.first > at) out += Run(text.substring(at, m.range.first), bold = false, italic = false)
      val bold = m.groups[1] ?: m.groups[2]
      out += if (bold != null) Run(bold.value, bold = true, italic = false) else Run((m.groups[3] ?: m.groups[4])!!.value, bold = false, italic = true)
      at = m.range.last + 1
    }
    if (at < text.length) out += Run(text.substring(at), bold = false, italic = false)
    return out
  }
}

/** A line of AI text with its marks, and its citations links in the accent where they open. */
@Composable
fun aiText(text: String): AnnotatedString {
  val open = LocalCitations.current
  val accent = SpanStyle(color = WSTokens.Color.accent.color)
  return buildAnnotatedString {
    for (run in AiText.runs(text)) {
      val style = SpanStyle(fontWeight = if (run.bold) FontWeight.SemiBold else null, fontStyle = if (run.italic) FontStyle.Italic else null)
      withStyle(style) {
        // No sura is named for a bare "verse 4", so only full keys, appendices and the introduction link.
        for (piece in NoteReference.cut(run.text, chapter = 0)) {
          if (open == null || piece is NoteReference.Plain) append(piece.text)
          else withLink(LinkAnnotation.Clickable(piece.text, TextLinkStyles(accent)) { open(piece) }) { append(piece.text) }
        }
      }
    }
  }
}

/**
 * AI text set as the iOS app's `AiBlocks`: headings in the heading role, a step above; paragraphs
 * and lists at the lead's size in the regular weight, a step apart, list markers hanging.
 */
@Composable
fun AiBlocks(text: String, modifier: Modifier = Modifier) {
  val weight = FontWeight.Normal
  Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
    for (block in AiText.blocks(text)) {
      when (block) {
        is AiText.Block.Heading ->
          RoleText(aiText(block.text), WSTokens.Role.heading, Modifier.padding(top = WSTokens.Space.md).semantics { heading() })
        is AiText.Block.Paragraph -> RoleText(aiText(block.text), WSTokens.Role.lead, weight = weight)
        is AiText.Block.Items ->
          Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
            for ((index, item) in block.items.withIndex()) {
              Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
                RoleText(
                  if (block.ordered) "${index + 1}." else "•",
                  WSTokens.Role.lead,
                  Modifier.widthIn(min = WSTokens.Space.md),
                  tone = WSTokens.Color.ink3,
                  weight = weight,
                  features = TABULAR,
                )
                RoleText(aiText(item), WSTokens.Role.lead, Modifier.weight(1f), weight = weight)
              }
            }
          }
      }
    }
  }
}
