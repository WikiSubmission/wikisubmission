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
 * being recorded carries "In progress".
 */
@Composable
fun TagPill(tag: String, modifier: Modifier = Modifier) {
  RoleText(
    tag,
    WSTokens.Role.caption,
    modifier.background(WSTokens.Color.fill.color, CircleShape).padding(horizontal = WSTokens.Space.sm, vertical = WSTokens.Space.xs / 2),
    weight = FontWeight.Medium,
    maxLines = 1,
  )
}
