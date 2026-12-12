package org.wikisubmission.android.design

import androidx.annotation.DrawableRes
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * Many short choices laid as a wall of brick, as the iOS app's `Bricks` and the site's: dealt into
 * a few rows near one length (the longest first, each to the shortest row so far), each set in
 * from the one above. A row wider than its place drifts slowly on its own in an endless loop,
 * faded over two hits at both ends; a pull moves it, and it drifts again a while after the hand
 * lets go. With motion reduced it never drifts. A row that fits stands still and centered.
 * `outlined` chips, a hairline and the second ink with no glass, are things to try.
 */
@Composable
fun Bricks(
  items: List<String>,
  onPick: (String) -> Unit,
  modifier: Modifier = Modifier,
  rows: Int = 3,
  outlined: Boolean = false,
  @DrawableRes glyph: Int? = null,
) {
  val dealt = remember(items, rows) { deal(items, rows) }
  val still = motionReduced()
  BoxWithConstraints(modifier.fillMaxWidth()) {
    val width = constraints.maxWidth
    Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      dealt.forEachIndexed { index, row ->
        BrickRow(row, COURSES[index % COURSES.size], width, still, onPick, outlined, glyph)
      }
    }
  }
}

/** How far each row is set in from the first, in hits of the spacing scale, as courses of brick lie. */
private val COURSES = listOf(0.dp, WSTokens.Space.lg, WSTokens.Space.md) // tokens-allow: the first course is not set in

/** Points a second: slow enough to read a chip as it passes. */
private const val DRIFT = 16f

/** How long after a pull the drift picks up again, in milliseconds. */
private const val REST = 2500L

@Composable
private fun BrickRow(row: List<String>, course: Dp, width: Int, still: Boolean, onPick: (String) -> Unit, outlined: Boolean, glyph: Int?) {
  var length by remember(row) { mutableIntStateOf(0) }
  val density = LocalDensity.current
  val gap = with(density) { WSTokens.Space.xs.roundToPx() }
  val overflows = length > width
  if (!overflows) {
    // Measured once laid out; until then, and when it fits, it stands centered.
    Row(
      Modifier.fillMaxWidth().wrapContentWidth(Alignment.CenterHorizontally, unbounded = true).onSizeChanged { length = it.width },
      horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
    ) { for (item in row) Brick(item, onPick, outlined, glyph) }
    return
  }
  val period = length + gap
  val scroll = rememberScrollState()
  LaunchedEffect(period) {
    // Starts on the middle copy, set in by its course, so a pull can go either way.
    scroll.scrollTo(period - with(density) { course.roundToPx() })
  }
  LaunchedEffect(period, still) {
    var last = 0L
    var resumes = 0L
    var carry = 0f
    while (true) {
      withFrameNanos { now ->
        val ms = now / 1_000_000
        if (scroll.isScrollInProgress) {
          resumes = ms + REST
        } else {
          // Kept on the middle copy, so the loop never shows its seam.
          if (scroll.value < period / 2) scroll.dispatchRawDelta(period.toFloat())
          if (scroll.value > period * 3 / 2) scroll.dispatchRawDelta(-period.toFloat())
          if (!still && last > 0 && ms >= resumes) {
            carry += DRIFT * density.density * (ms - last) / 1000f
            val step = carry.toInt()
            if (step > 0) {
              scroll.dispatchRawDelta(step.toFloat())
              carry -= step
            }
          }
        }
        last = ms
      }
    }
  }
  Row(
    Modifier.fillMaxWidth()
      .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
      .drawWithContent {
        drawContent()
        val edge = (WSTokens.Space.hit.toPx() * 2 / size.width).coerceAtMost(0.5f)
        drawRect(Brush.horizontalGradient(0f to Color.Transparent, edge to Color.Black, 1 - edge to Color.Black, 1f to Color.Transparent), blendMode = BlendMode.DstIn)
      }
      .horizontalScroll(scroll),
  ) {
    repeat(3) { copy ->
      Row(
        // The copies either side are the loop's, read once.
        (if (copy == 1) Modifier else Modifier.clearAndSetSemantics {}).padding(end = WSTokens.Space.xs),
        horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
      ) { for (item in row) Brick(item, onPick, outlined, glyph) }
    }
  }
}

/** One chip: a small glass button, or outlined, a hairline round its words in the second ink. */
@Composable
private fun Brick(item: String, onPick: (String) -> Unit, outlined: Boolean, glyph: Int?) {
  if (!outlined) {
    GlassAction(item, glyph, onClick = { onPick(item) })
    return
  }
  Row(
    Modifier.heightIn(min = WSTokens.Space.hitSm)
      .clip(CircleShape)
      .border(WSTokens.hairline, WSTokens.Color.hairline2.color, CircleShape)
      .clickable(role = Role.Button, onClick = { onPick(item) })
      .padding(horizontal = WSTokens.Space.sm),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    if (glyph != null) Icon(painterResource(glyph), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink2.color)
    RoleText(item, WSTokens.Role.subhead, tone = WSTokens.Color.ink2, weight = FontWeight.SemiBold, maxLines = 1)
  }
}

/** The items dealt into `rows` rows near one length by their words, each row in the order given. */
internal fun deal(items: List<String>, rows: Int): List<List<String>> {
  val count = minOf(rows, items.size)
  if (count == 0) return emptyList()
  val dealt = List(count) { mutableListOf<Int>() }
  val lengths = IntArray(count)
  for (i in items.indices.sortedByDescending { items[it].length }) {
    val r = lengths.indices.minBy { lengths[it] }
    dealt[r] += i
    lengths[r] += items[i].length + 6
  }
  return dealt.map { row -> row.sorted().map { items[it] } }
}
