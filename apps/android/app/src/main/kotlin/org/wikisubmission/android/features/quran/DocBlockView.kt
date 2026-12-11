package org.wikisubmission.android.features.quran

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.BaselineShift
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.sp
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.android.design.Remote
import org.wikisubmission.android.design.rememberRemoteImage
import org.wikisubmission.tokens.style
import org.wikisubmission.tokens.LocalDarkAppearance
import org.wikisubmission.tokens.LocalQuranFace
import org.wikisubmission.tokens.TextRole
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * One block of a document, by its kind, set as the site's document sets it (`document-*` rules)
 * and the iOS app's `DocBlockView`, in the interface's face; its words can be selected.
 */
@Composable
fun DocBlockView(block: DocBlock) {
  when (block.kind) {
    "heading" -> {
      // A section's head; beneath it, a label in the first ink, since the subhead alone read as
      // smaller than the text it heads.
      val role = if (block.level == 1) WSTokens.Role.heading else WSTokens.Role.label
      RoleText(runs(block.runs, role), role, Modifier.fillMaxWidth().semantics { heading() }, align = TextAlign.Center)
    }
    "paragraph" ->
      when (block.shape) {
        "caption" -> Caption(block.runs)
        // The lines that close a piece (the author, the place, the date), to the trailing side.
        "signature" -> Selectable { RoleText(runs(block.runs, WSTokens.Role.label), WSTokens.Role.label, Modifier.fillMaxWidth(), align = TextAlign.End) }
        else -> Paragraph(block.runs)
      }
    // A short formula in the voice; a long constructed number in lining figures, evenly spaced.
    "display" ->
      Selectable {
        val role = WSTokens.Role.verse
        RoleText(
          runs(block.runs, role),
          role,
          Modifier.fillMaxWidth(),
          align = TextAlign.Center,
          features = TABULAR,
          tracking = if (block.flag("numeric")) (role.size * NUMERIC_TRACKING).sp else androidx.compose.ui.unit.TextUnit.Unspecified,
        )
      }
    "list" -> DocList(block)
    // An extract, set in evenly from both sides, never from the leading side alone.
    "quote" ->
      Column(Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.md), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
        block.children.forEach { DocBlockView(it) }
      }
    // Boxed matter: between two hairline rules on the page.
    "note" ->
      Column(Modifier.fillMaxWidth()) {
        Rule(WSTokens.Color.hairline2)
        Column(Modifier.padding(vertical = WSTokens.Space.md), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
          block.children.forEach { DocBlockView(it) }
        }
        Rule(WSTokens.Color.hairline2)
      }
    "table" -> DocTable(block)
    "figure" -> Figure(block)
    "divider" ->
      Box(Modifier.fillMaxWidth().padding(vertical = WSTokens.Space.sm), contentAlignment = Alignment.Center) {
        Rule(WSTokens.Color.hairline2, Modifier.fillMaxWidth(DIVIDER))
      }
    else -> Unit
  }
}

/**
 * The runs set as one string in the role given: emphasis as it was printed, the Arabic in the
 * Quran face, a raised figure small and lifted.
 */
@Composable
fun runs(runs: List<DocRun>, role: TextRole): AnnotatedString {
  val quran = LocalQuranFace.current
  return buildAnnotatedString {
    for (run in runs) {
      if (run.br) {
        append("\n")
        continue
      }
      if (run.tab) continue
      val style =
        SpanStyle(
          fontWeight = if (run.bold) FontWeight.Bold else null,
          fontStyle = if (run.italic) FontStyle.Italic else null,
          textDecoration = if (run.underline) TextDecoration.Underline else null,
          fontFamily = if (run.arabic) quran else null,
          baselineShift = if (run.sup) BaselineShift(RAISED) else null,
          fontSize = if (run.sup) WSTokens.Role.caption.size.sp else androidx.compose.ui.unit.TextUnit.Unspecified,
        )
      withStyle(style) { append(run.text) }
    }
  }
}

@Composable
private fun Selectable(content: @Composable () -> Unit) = SelectionContainer { content() }

@Composable
private fun Rule(tone: Tone, modifier: Modifier = Modifier) = Box(modifier.fillMaxWidth().height(WSTokens.hairline).background(tone.color))

/** A table's name above it, a picture's line, or a closing note: centered and small, in the second ink. */
@Composable
private fun Caption(caption: List<DocRun>) =
  Selectable {
    RoleText(runs(caption.map { it.plain }, WSTokens.Role.subhead), WSTokens.Role.subhead, Modifier.fillMaxWidth(), tone = WSTokens.Color.ink2, align = TextAlign.Center)
  }

/** A paragraph in the interface's face, what its tab set aside (a citation) to the trailing side beneath it. */
@Composable
private fun Paragraph(all: List<DocRun>) {
  val (main, aside) = DocRun.split(all)
  Selectable {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      RoleText(runs(main, WSTokens.Role.verse), WSTokens.Role.verse, Modifier.fillMaxWidth())
      if (aside.isNotEmpty()) {
        RoleText(runs(aside, WSTokens.Role.subhead), WSTokens.Role.subhead, Modifier.fillMaxWidth(), tone = WSTokens.Color.ink2, align = TextAlign.End)
      }
    }
  }
}

/**
 * Numbered items, the number hanging before each in the second ink. A list most of whose items
 * carry a value short enough for a leader (the book's dot leaders) is a list of entries, in the
 * label, each value at the end of a dotted leader; prose items, and a value too long for a leader,
 * run on in the reading measure, as the site's `List`.
 */
@Composable
private fun DocList(block: DocBlock) {
  val items = block.objects("items")
  fun fits(item: kotlinx.serialization.json.JsonObject): Boolean {
    val value = DocRun.runs(item["value"])
    return value.isNotEmpty() && value.joinToString("") { it.text }.trim().length <= LEADER_VALUE
  }
  val valued = items.count(::fits) * 2 >= items.size
  val role = if (valued) WSTokens.Role.label else WSTokens.Role.verse
  Selectable {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      for (item in items) {
        val text = DocRun.runs(item["runs"])
        val value = DocRun.runs(item["value"])
        val leads = valued && fits(item)
        val marker = (item["marker"] as? kotlinx.serialization.json.JsonPrimitive)?.content.orEmpty()
        Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
          RoleText(marker, role, Modifier.widthIn(min = WSTokens.Space.lg), tone = WSTokens.Color.ink2, align = TextAlign.End, features = TABULAR)
          if (leads) {
            var lastLine by remember { mutableFloatStateOf(0f) }
            Leadered(
              Modifier.weight(1f),
              lastLine = { lastLine },
              text = { RoleText(runs(text, role), role, onTextLayout = { lastLine = it.getLineRight(it.lineCount - 1) }) },
              value = { RoleText(runs(value, role), role, features = TABULAR, maxLines = 1) },
            )
          } else {
            RoleText(runs(if (value.isEmpty()) text else text + DocRun.space + value, role), role, Modifier.weight(1f))
          }
        }
      }
    }
  }
}

/**
 * An entry, its dots and its value on the last line, as print sets a leader: the value at the
 * trailing end at its own width, the entry taking what is left less a short run of dots, and the
 * dots filling between, at the foot of the entry's last line.
 */
@Composable
private fun Leadered(modifier: Modifier, lastLine: () -> Float, text: @Composable () -> Unit, value: @Composable () -> Unit) {
  val gap = WSTokens.Space.sm
  val least = WSTokens.Space.md
  val dots = WSTokens.Space.xs
  androidx.compose.ui.layout.SubcomposeLayout(modifier) { constraints ->
    val width = constraints.maxWidth
    val spacing = gap.roundToPx()
    val valued = subcompose("value", value).first().measure(constraints.copy(minWidth = 0))
    val room = (width - valued.width - spacing * 2 - least.roundToPx()).coerceAtLeast(0)
    val texted = subcompose("text", text).first().measure(constraints.copy(minWidth = 0, maxWidth = room))
    val height = maxOf(texted.height, valued.height)
    // From the end of the entry's last line, not its widest.
    val leaderStart = (lastLine().takeIf { it > 0f }?.toInt() ?: texted.width) + spacing
    val leaderWidth = (width - valued.width - spacing - leaderStart).coerceAtLeast(0)
    val leader = subcompose("leader") { Leader(Modifier) }.first().measure(androidx.compose.ui.unit.Constraints.fixed(leaderWidth, (WSTokens.hairline * 3).roundToPx()))
    layout(width, height) {
      texted.placeRelative(0, 0)
      leader.placeRelative(leaderStart, height - leader.height - dots.roundToPx())
      valued.placeRelative(width - valued.width, height - valued.height)
    }
  }
}

/** The dots between an entry and its value, as the site's `.leader`, near the line's baseline. */
@Composable
private fun Leader(modifier: Modifier) {
  val ink = WSTokens.Color.ink3.color
  val gap = with(LocalDensity.current) { WSTokens.Space.xs.toPx() }
  Canvas(modifier.widthIn(min = WSTokens.Space.md).height(WSTokens.hairline * 3)) {
    drawLine(
      ink,
      Offset(0f, size.height / 2),
      Offset(size.width, size.height / 2),
      strokeWidth = size.height,
      cap = StrokeCap.Round,
      pathEffect = PathEffect.dashPathEffect(floatArrayOf(0.01f, gap)),
    )
  }
}

/** A cell of figures: digits, signs and the book's marks, as the site's `FIGURES`. */
private fun isFigure(text: String): Boolean {
  val trimmed = text.trim()
  return trimmed.isNotEmpty() && trimmed.all { it.isDigit() || it in ".,:;()[]+=x×-/%#*⋮ " }
}

/** A note under a table that is a total or a formula, set under the column it sums: figures, with fewer than a dozen letters. */
private fun isFormula(note: List<DocRun>): Boolean {
  val text = note.joinToString("") { it.text }.trim()
  return isFigure(text.filterNot { it.isLetter() }) && text.any { it.isDigit() } && text.count { it.isLetter() } < 12
}

/**
 * A table as print rules one, as the site's `DocumentTable`: its name centered above; a rule above
 * and below it and a heavier one under the column names; hairlines between rows; the names in the
 * second ink, the cells in the label, a column of figures to the trailing side; across the whole
 * measure, and sideways in a scroll where it is wider. Its notes beneath: a total under the
 * figures, else a caption. A long two-column table of figures stands in runs side by side.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DocTable(block: DocBlock) {
  val rows = remember(block) { block.rows() }
  val header = minOf((block.number("header") ?: 0.0).toInt(), rows.size)
  val width = rows.maxOfOrNull { it.size } ?: 0
  val head = rows.take(header)
  val body = rows.drop(header)
  val figures =
    (0 until width).map { column ->
      val cells = body.mapNotNull { it.getOrNull(column) }.map { cell -> cell.joinToString("") { it.text } }.filter { it.isNotBlank() }
      cells.isNotEmpty() && cells.count(::isFigure).toDouble() / cells.size >= FIGURE_SHARE
    }
  val caption = DocRun.runs(block.content["caption"])
  val notes = block.notes()
  val inRuns = width == 2 && figures.all { it } && body.size >= RUN_FROM && notes.isEmpty()
  val short = rows.all { row -> row.all { cell -> cell.joinToString("") { it.text }.length <= SHORT_CELL } }
  BoxWithConstraints(Modifier.fillMaxWidth()) {
  val measure = maxWidth
  Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    if (caption.isNotEmpty()) Caption(caption)
    if (inRuns) {
      // Plain tables side by side, a run of rows each with the column names over it, as the
      // site's `document-runs`, rather than one column a page long.
      FlowRow(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.lg), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
        body.chunked(RUN_ROWS).forEach { run -> Grid(head, run, width, figures, measure = null, wraps = false) }
      }
    } else {
      // Short cells across the whole measure where they fit it, else at their own width, scrolled
      // sideways; a table of words wraps within the measure.
      Box(Modifier.fillMaxWidth().then(if (short) Modifier.horizontalScroll(rememberScrollState()) else Modifier)) {
        Grid(head, body, width, figures, measure = measure, wraps = !short)
      }
      notes.forEach { note ->
        if (isFormula(note)) {
          Selectable { RoleText(runs(note, WSTokens.Role.label), WSTokens.Role.label, Modifier.fillMaxWidth(), align = TextAlign.End, features = TABULAR) }
        } else {
          Caption(note)
        }
      }
    }
  }
  }
}

/**
 * The table's rows: the names in the second ink, bottom-aligned; the cells in the label; the rules
 * as print sets them. Each column is as wide as its widest cell; given a `measure`, the columns
 * share it where they fit it, and where they do not, a table that `wraps` keeps each column's
 * longest word and shares the rest. The width is set outright, since a sideways scroll gives none.
 */
@Composable
private fun Grid(head: List<List<List<DocRun>>>, body: List<List<List<DocRun>>>, width: Int, figures: List<Boolean>, measure: Dp?, wraps: Boolean) {
  val measurer = rememberTextMeasurer()
  val density = LocalDensity.current
  val pad = WSTokens.Space.sm
  val label = WSTokens.Role.label.style()
  val subhead = WSTokens.Role.subhead.style()
  val quran = LocalQuranFace.current
  // Each column's widest cell, unwrapped, and its longest word, the least it can be.
  val (widest, least) =
    remember(head, body, width) {
      val widest = FloatArray(width)
      val least = FloatArray(width)
      fun measure(row: List<List<DocRun>>, style: androidx.compose.ui.text.TextStyle) {
        row.forEachIndexed { column, cell ->
          if (column >= width) return@forEachIndexed
          val text = cell.joinToString("") { if (it.br) "\n" else it.text }
          widest[column] = maxOf(widest[column], measurer.measure(text, style, softWrap = false).size.width.toFloat())
          val word = text.split(Regex("\\s+")).maxByOrNull { it.length }.orEmpty()
          least[column] = maxOf(least[column], measurer.measure(word, style, softWrap = false).size.width.toFloat())
        }
      }
      head.forEach { measure(it, subhead) }
      body.forEach { measure(it, label) }
      widest to least
    }
  run {
    val padding = with(density) { (pad * 2).toPx() }
    val natural = widest.map { it + padding }
    val room = measure?.let { with(density) { it.toPx() } } ?: natural.sum()
    val columns: List<Dp> =
      with(density) {
        val total = natural.sum()
        when {
          total <= 0f -> List(width) { 0f.toDp() }
          // Where the table fits, its spare room is shared out in proportion.
          total <= room -> natural.map { (it * room / total).toDp() }
          // A table of figures and codes keeps its own width, which scrolls.
          !wraps -> natural.map { it.toDp() }
          // Wider than the measure: each column keeps its longest word and shares the rest.
          else -> {
            val floor = least.map { it + padding }
            val spare = (room - floor.sum()).coerceAtLeast(0f)
            val extra = natural.zip(floor) { n, f -> n - f }
            val extraTotal = extra.sum().coerceAtLeast(1f)
            floor.zip(extra) { f, e -> (f + spare * e / extraTotal).toDp() }
          }
        }
      }
    Selectable {
      Column(Modifier.width(columns.fold(WSTokens.Space.xs * 0) { a, b -> a + b })) {
        Rule(WSTokens.Color.hairline2)
        head.forEach { row -> Cells(row, columns, figures, WSTokens.Role.subhead, WSTokens.Color.ink2, Alignment.Bottom) }
        if (head.isNotEmpty()) Rule(WSTokens.Color.hairline2)
        body.forEachIndexed { index, row ->
          if (index > 0) Rule(WSTokens.Color.hairline1)
          Cells(row, columns, figures, WSTokens.Role.label, WSTokens.Color.ink1, Alignment.Top)
        }
        Rule(WSTokens.Color.hairline2)
      }
    }
  }
}

@Composable
private fun Cells(row: List<List<DocRun>>, columns: List<Dp>, figures: List<Boolean>, role: TextRole, tone: Tone, align: Alignment.Vertical) {
  Row(verticalAlignment = align) {
    columns.forEachIndexed { column, width ->
      val trailing = figures.getOrElse(column) { false }
      RoleText(
        runs(row.getOrNull(column).orEmpty(), role),
        role,
        Modifier.width(width).padding(horizontal = WSTokens.Space.sm, vertical = WSTokens.Space.xs),
        tone = tone,
        align = if (trailing) TextAlign.End else TextAlign.Start,
        features = TABULAR,
      )
    }
  }
}

/** A picture from the book, centered at its own share of the column with the card's corners, a scan turned light on dark in dark, as the site's `Figure`. */
@Composable
private fun Figure(block: DocBlock) {
  val id = block.text("figure").orEmpty()
  val share = (block.number("width") ?: 1.0).coerceIn(MIN_SHARE, 1.0).toFloat()
  val image by rememberRemoteImage("${AppConfig.siteUrl.trimEnd('/')}/quran/figures/$id")
  val dark = LocalDarkAppearance.current
  val alt = block.text("alt").orEmpty()
  Box(Modifier.fillMaxWidth().padding(vertical = WSTokens.Space.xs), contentAlignment = Alignment.Center) {
    val shape = RoundedCornerShape(WSTokens.Radius.card)
    when (val loaded = image) {
      is Remote.Loaded ->
        Image(
          loaded.image,
          contentDescription = alt,
          Modifier.fillMaxWidth(share).clip(shape),
          contentScale = ContentScale.FillWidth,
          colorFilter = if (dark) INVERT else null,
        )
      else -> Box(Modifier.fillMaxWidth(share).aspectRatio(WSTokens.Aspect.gallery).semantics { contentDescription = alt })
    }
  }
}

/** A scan's colors turned over, so black on white reads white on black. */
private val INVERT = ColorFilter.colorMatrix(ColorMatrix(floatArrayOf(-1f, 0f, 0f, 0f, 255f, 0f, -1f, 0f, 0f, 255f, 0f, 0f, -1f, 0f, 255f, 0f, 0f, 0f, 1f, 0f)))

/** A value short enough to stand at the end of a leader; a longer one runs on as text. */
private const val LEADER_VALUE = 24
/** A cell this short or shorter is a figure or a code, which never wraps. */
private const val SHORT_CELL = 14
/** A two-column table of figures at least this long stands in runs (`RUN_FROM`). */
private const val RUN_FROM = 24
/** How many rows each run holds (`RUN_ROWS`): the order of revelation's 114 pairs make six of 19. */
private const val RUN_ROWS = 19
/** The share of a column's cells that are figures for it to be set as figures. */
private const val FIGURE_SHARE = 0.7
/** How far a raised figure stands above the line, as a share of its size. */
private const val RAISED = 0.35f
/** The spacing of a long constructed number, as a share of its size. */
private const val NUMERIC_TRACKING = 0.04f
/** The divider's share of the measure. */
private const val DIVIDER = 0.25f
/** The least share of the column a figure takes. */
private const val MIN_SHARE = 0.4
