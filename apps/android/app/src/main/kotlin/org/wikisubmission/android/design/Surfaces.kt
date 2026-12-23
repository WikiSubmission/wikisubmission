package org.wikisubmission.android.design

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.dropShadow
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.ClipOp
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.addOutline
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.shadow.Shadow
import androidx.compose.ui.layout.layout
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.dp
import kotlin.math.min
import kotlin.math.roundToInt
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

// Every surface in the app goes through these, as every surface in the iOS app goes through its
// Glass.swift. A screen never draws a fill, a rim or a shadow of its own.

/**
 * A card, the shape every content surface takes: the site's `card-surface` and the iOS app's
 * glass card, drawn as the site draws it, since Android has no Liquid Glass. The frost over the
 * page, a sheen falling from the top edge, a rim of light along it, a hairline round it, and the
 * card's small lift. `tint` lays a live state over it, as the wash on a verse picked,
 * coming in quickly and letting go slowly.
 *
 * The card sits on the page, so the page is laid under its frost: the frost alone would let the
 * lift show through it, where the site's shadow stays outside the box.
 */
@Composable
fun Modifier.glassSurface(radius: Dp = WSTokens.Radius.card, tint: Tone? = null): Modifier {
  val shape = RoundedCornerShape(radius)
  val c = WSTokens.Color
  val page = c.page.color
  val frost = c.cardFrost.color
  val sheen = c.cardSheen.color
  val rim = c.cardRim.color
  val wash by
    animateColorAsState(
      tint?.color ?: c.accentWash.color.copy(alpha = 0f),
      tween(if (tint == null) WSTokens.Motion.Duration.turn else WSTokens.Motion.Duration.settle),
      label = "tint",
    )
  return dropShadow(
      shape,
      Shadow(
        radius = WSTokens.Material.cardLiftBlur.dp,
        color = c.glassLift.color,
        offset = DpOffset.Zero.copy(y = WSTokens.Material.cardLiftY.dp),
      ),
    )
    .drawBehind {
      val outline = Path().apply { addOutline(shape.createOutline(size, layoutDirection, this@drawBehind)) }
      clipPath(outline) {
        drawRect(page)
        drawRect(frost)
        // The sheen reaches 45% of the way down, as the site's gradient does.
        drawRect(Brush.verticalGradient(0f to sheen, SHEEN_REACH to Color.Transparent))
        if (wash.alpha > 0f) drawRect(wash)
        // The rim: the shape's top edge, a hairline deep, where the shape moved down by it does
        // not reach.
        val below = Path().apply { addPath(outline, Offset(0f, WSTokens.hairline.toPx())) }
        clipPath(below, ClipOp.Difference) { drawPath(outline, rim) }
      }
    }
    .border(WSTokens.hairline, c.cardEdge.color, shape)
}

private const val SHEEN_REACH = 0.45f

/**
 * Floating glass: what sits over the page and moves with it, as the tab bar, the bars' buttons
 * and a popover. The glass tone laid on the page's, so it stands solid: nothing here blurs what
 * passes beneath, and the glass alone let the words beneath show through it. With the glass's
 * stroke and its lift, as the iOS app draws its glass before iOS 26.
 */
@Composable
fun Modifier.floatingGlass(shape: Shape): Modifier {
  val c = WSTokens.Color
  val page = c.page.color
  val fill = c.glass.color
  return dropShadow(
      shape,
      Shadow(
        radius = WSTokens.Material.floatLift.dp,
        color = c.glassLift.color,
        offset = DpOffset.Zero.copy(y = WSTokens.Material.cardLiftY.dp),
      ),
    )
    .drawBehind {
      val outline = Path().apply { addOutline(shape.createOutline(size, layoutDirection, this@drawBehind)) }
      drawPath(outline, page)
      drawPath(outline, fill)
    }
    .border(WSTokens.hairline / 2, c.glassStroke.color, shape)
}

/**
 * What is missing and how it arrives, as the iOS app's `EmptyState`: one centered line in the
 * second ink on a card, never a bare sentence on the page, with the way to what is missing
 * beneath it where there is one (`action`).
 */
@Composable
fun EmptyState(text: String, modifier: Modifier = Modifier, action: (@Composable () -> Unit)? = null) {
  Column(
    modifier.fillMaxWidth().glassSurface().padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.lg),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    horizontalAlignment = Alignment.CenterHorizontally,
  ) {
    RoleText(text, WSTokens.Role.subhead, tone = WSTokens.Color.ink2, align = TextAlign.Center)
    action?.invoke()
  }
}

/**
 * The ground a sheet's foot stands on, as the iOS app's `dockSurface`: the bar's tone, a hairline
 * along its top, so the action at the foot reads apart from what scrolls above it.
 */
@Composable
fun Modifier.dockSurface(): Modifier {
  val line = WSTokens.Color.hairline1.color
  val stroke = WSTokens.hairline
  return background(WSTokens.Color.bar.color).drawBehind {
    drawLine(line, Offset(0f, 0f), Offset(size.width, 0f), strokeWidth = stroke.toPx())
  }
}

/**
 * Sizes a picture that runs the width of its column, as the iOS app's `pictureFrame`: the
 * gallery's 3:2 until it stands a hero's height, then no taller however wide the window, so on a
 * tablet it heads the page rather than filling the screen. A phone held upright never reaches the
 * limit.
 */
fun Modifier.pictureFrame(): Modifier =
  fillMaxWidth().layout { measurable, constraints ->
    val width = constraints.maxWidth
    val height = min(width / WSTokens.Aspect.gallery, WSTokens.Figure.hero.toPx()).roundToInt()
    val placeable = measurable.measure(Constraints.fixed(width, height))
    layout(width, height) { placeable.place(0, 0) }
  }

/**
 * Sizes a square picture shown whole (an artist's), as the iOS app's `squareFrame`: the 3:2 frame
 * would cut its head and foot. As wide as its column on a phone, and a hero's square at the leading
 * edge where the column is wide enough that `pictureFrame` would stop growing.
 */
fun Modifier.squareFrame(): Modifier =
  layout { measurable, constraints ->
    val hero = WSTokens.Figure.hero.toPx()
    val width = constraints.maxWidth
    val side = if (width / WSTokens.Aspect.gallery < hero) width else hero.roundToInt()
    val placeable = measurable.measure(Constraints.fixed(side, side))
    layout(side, side) { placeable.place(0, 0) }
  }
