package org.wikisubmission.android.design

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * A choice of a few, as the iOS app's `Segmented` and the site's: the choices side by side in a
 * capsule of glass, the chosen one on the card's tone within a hairline, which slides to the next
 * as it is chosen. Each is as wide as its words; the capsule as wide as them all.
 */
@Composable
fun <T> Segmented(choices: List<Pair<T, String>>, chosen: T, choose: (T) -> Unit, modifier: Modifier = Modifier) {
  val haptics = LocalHapticFeedback.current
  val density = LocalDensity.current
  // Where each choice stands within the capsule, as laid out, so the chosen surface slides to it.
  val placed = remember { mutableStateMapOf<Int, Pair<Dp, Dp>>() }
  val index = choices.indexOfFirst { it.first == chosen }.coerceAtLeast(0)
  val at = placed[index]
  val curve = tween<Dp>(WSTokens.Motion.Duration.fast, easing = WSTokens.Motion.Curve.settle)
  val left by animateDpAsState(at?.first ?: Dp.Hairline, curve, label = "segment")
  val wide by animateDpAsState(at?.second ?: Dp.Hairline, curve, label = "segment width")
  Box(modifier.height(WSTokens.Space.hitSm).glassSurface(WSTokens.Radius.pill).padding(WSTokens.hairline * 2)) {
    if (at != null) {
      Box(
        Modifier.offset(x = left).width(wide).fillMaxHeight()
          .background(WSTokens.Color.card.color, CircleShape)
          .border(WSTokens.hairline, WSTokens.Color.hairline1.color, CircleShape),
      )
    }
    Row(Modifier.fillMaxHeight(), verticalAlignment = Alignment.CenterVertically) {
      choices.forEachIndexed { i, (id, title) ->
        val selected = i == index
        Box(
          Modifier.fillMaxHeight()
            .onPlaced { with(density) { placed[i] = it.positionInParent().x.toDp() to it.size.width.toDp() } }
            .selectable(selected = selected, role = Role.Tab) {
              if (!selected) {
                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                choose(id)
              }
            }
            .padding(horizontal = WSTokens.Space.controlXSm),
          contentAlignment = Alignment.Center,
        ) {
          RoleText(title, WSTokens.Role.labelSm, tone = if (selected) WSTokens.Color.ink1 else WSTokens.Color.ink2, maxLines = 1)
        }
      }
    }
  }
}
