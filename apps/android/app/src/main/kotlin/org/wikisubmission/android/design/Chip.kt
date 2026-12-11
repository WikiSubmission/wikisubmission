package org.wikisubmission.android.design

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * A chip, as the iOS app's `chip(selected:)` draws one: a capsule in the small label, on the
 * panel within a hairline, or solid in the first ink while chosen. A row of them picks one set.
 * A chip can show its glyph alone (`named` false), its label then read aloud only.
 */
@Composable
fun Chip(label: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier, @DrawableRes glyph: Int? = null, named: Boolean = true) {
  val ink = if (selected) WSTokens.Color.page else WSTokens.Color.ink1
  Row(
    modifier.heightIn(min = WSTokens.Space.hitSm)
      .clip(CircleShape)
      .background(if (selected) WSTokens.Color.ink1.color else WSTokens.Color.panel.color)
      .then(if (selected) Modifier else Modifier.border(WSTokens.hairline, WSTokens.Color.hairline1.color, CircleShape))
      .selectable(selected = selected, role = Role.Tab, onClick = onClick)
      .padding(horizontal = WSTokens.Space.controlXSm),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    if (glyph != null) Icon(painterResource(glyph), contentDescription = if (named) null else label, Modifier.size(WSTokens.Icon.sm), tint = ink.color)
    if (named || glyph == null) RoleText(label, WSTokens.Role.labelSm, tone = ink, maxLines = 1)
  }
}
