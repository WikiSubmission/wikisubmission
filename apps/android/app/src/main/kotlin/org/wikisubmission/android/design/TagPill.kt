package org.wikisubmission.android.design

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * Short words as a compact pill, as the iOS app's `TagPill` and the site's `Pill`: the caption at
 * a medium weight in the first ink on the fill, inline beside what it marks, as a voice still
 * being recorded carries "In progress". On a tile's tone (`onTile`), where white is the only ink, it
 * is white words on the white held back.
 */
@Composable
fun TagPill(tag: String, modifier: Modifier = Modifier, onTile: Boolean = false) {
  RoleText(
    tag,
    WSTokens.Role.caption,
    modifier.background(if (onTile) WSTokens.Color.accentInk.color.copy(alpha = 0.2f) else WSTokens.Color.fill.color, CircleShape).padding(horizontal = WSTokens.Space.sm, vertical = WSTokens.Space.xs / 2),
    tone = if (onTile) WSTokens.Color.accentInk else WSTokens.Color.ink1,
    weight = FontWeight.Medium,
    maxLines = 1,
  )
}
