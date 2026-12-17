package org.wikisubmission.android.design

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * A tile as the site fills one and the iOS app's `GeometryTile` with its `plain` pattern: its tone
 * with a sheen falling from the top leading corner, its words (set in the accent's ink by the
 * caller) at its top leading corner, at the tile's proportion whatever its words, so a row of
 * tiles stands one height. `foot` is the room kept under the words.
 */
@Composable
fun ToneTile(tone: Tone, modifier: Modifier = Modifier, aspect: Float = WSTokens.Aspect.tile, foot: Dp = WSTokens.Space.md, content: @Composable BoxScope.() -> Unit) {
  val sheen = WSTokens.Color.accentInk.color.copy(alpha = SHEEN)
  Box(
    modifier.fillMaxWidth().aspectRatio(aspect).clip(RoundedCornerShape(WSTokens.Radius.card))
      .background(tone.color)
      // To six tenths across and seven down, as the iOS app's sheen ends.
      .drawBehind { drawRect(Brush.linearGradient(listOf(sheen, Color.Transparent), start = Offset.Zero, end = Offset(size.width * SHEEN_X, size.height * SHEEN_Y))) },
  ) {
    Box(Modifier.fillMaxSize().padding(start = WSTokens.Space.md, top = WSTokens.Space.md, end = WSTokens.Space.md, bottom = foot), content = content)
  }
}

private const val SHEEN = 0.18f
private const val SHEEN_X = 0.6f
private const val SHEEN_Y = 0.7f
