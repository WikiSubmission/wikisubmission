package org.wikisubmission.android.design

import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.layout
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.offset
import org.wikisubmission.tokens.WSTokens

/** Half the shelf's gap between columns and less, so a row's highlight never meets the next column's. */
private val BLEED = WSTokens.Space.xs / 2

/**
 * A row that acts, pressed: the system's highlight drawn inside rounded corners, as the site's
 * hover and the iOS app's rows are rounded, never the square a bare `clickable` paints. The
 * highlight reaches a step past the row's ends (`bleed`), as the iOS app's rows do, so it never
 * touches the words at either end; the row itself keeps its place, its neighbors unmoved. A row that
 * already spans its container, its words inset within it, takes no bleed (`bleeds = false`), which
 * would run past the container's edge. Every row that opens or chooses something takes it, so none
 * is left square.
 */
@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
fun Modifier.rowPress(
  onClickLabel: String? = null,
  role: Role? = Role.Button,
  bleeds: Boolean = true,
  onLongClick: (() -> Unit)? = null,
  onClick: () -> Unit,
): Modifier {
  val shape = Modifier.clip(RoundedCornerShape(WSTokens.Radius.control))
  // Held, a row opens its menu, where the iOS app's opens its context menu.
  val pressed =
    if (onLongClick == null) shape.clickable(onClickLabel = onClickLabel, role = role, onClick = onClick)
    else shape.combinedClickable(onClickLabel = onClickLabel, role = role, onLongClick = onLongClick, onClick = onClick)
  if (!bleeds) return this.then(pressed)
  return this
    // Measured wider by the bleed on each side and reported at the row's own width, so the
    // highlight stands out past the row without moving it.
    .layout { measurable, constraints ->
      val bleed = BLEED.roundToPx()
      val placeable = measurable.measure(constraints.offset(horizontal = bleed * 2))
      layout(placeable.width - bleed * 2, placeable.height) { placeable.place(-bleed, 0) }
    }
    .then(pressed)
    .padding(horizontal = BLEED)
}
