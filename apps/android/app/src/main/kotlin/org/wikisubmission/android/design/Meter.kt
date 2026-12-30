package org.wikisubmission.android.design

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * A value against its whole as a capsule track, as the site's `Meter` on a page and the iOS app's:
 * the track on the fill, the part run (0 to 1) in the accent, what is live, never narrower than
 * the track is tall. It says nothing to TalkBack: whatever stands with it names the amount.
 */
@Composable
fun Meter(run: Float, modifier: Modifier = Modifier) {
  BoxWithConstraints(modifier.fillMaxWidth().height(WSTokens.Space.xs).clip(CircleShape).background(WSTokens.Color.fill2.color)) {
    Box(
      Modifier.width(maxOf(WSTokens.Space.xs, maxWidth * run.coerceIn(0f, 1f)))
        .height(WSTokens.Space.xs)
        .clip(CircleShape)
        .background(WSTokens.Color.accent.color),
    )
  }
}
