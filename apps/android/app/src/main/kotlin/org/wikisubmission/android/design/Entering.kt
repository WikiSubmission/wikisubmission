package org.wikisubmission.android.design

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import org.wikisubmission.tokens.WSTokens

/**
 * A part entering once `shown`, as the iOS app's `entering`: it fades in over `form` after
 * `delay` milliseconds and rises by `rise` into place, or only fades where `rise` is off. With
 * the system's animations off it stands at once.
 */
@Composable
fun Modifier.entering(shown: Boolean, delay: Int, rise: Boolean = true): Modifier {
  val progress by animateFloatAsState(
    if (shown) 1f else 0f,
    tween(WSTokens.Motion.Duration.form, delay, WSTokens.Motion.Curve.settle),
    label = "entering",
  )
  val lift = with(LocalDensity.current) { WSTokens.Motion.rise.toPx() }
  return graphicsLayer {
    alpha = progress
    if (rise) translationY = (1 - progress) * lift
  }
}
