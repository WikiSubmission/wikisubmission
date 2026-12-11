package org.wikisubmission.android.design

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import org.wikisubmission.android.R
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * A section that folds, open unless asked otherwise, as the iOS app's `Fold`: apart under a
 * hairline, its title folding it (`FoldTitle`), its contents fading in and out.
 */
@Composable
fun Fold(title: String, modifier: Modifier = Modifier, opensFolded: Boolean = false, content: @Composable () -> Unit) {
  var open by rememberSaveable(title) { mutableStateOf(!opensFolded) }
  Column(modifier.fillMaxWidth().padding(top = WSTokens.Space.sm), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
    Box(Modifier.fillMaxWidth().height(WSTokens.hairline).background(WSTokens.Color.hairline1.color))
    Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
      FoldTitle(title, open) { open = !open }
      AnimatedVisibility(open, enter = fadeIn(), exit = fadeOut()) { content() }
    }
  }
}

/** A fold's title: the title role in the first ink, the chevron beside it in the accent, turned while folded. */
@Composable
fun FoldTitle(title: String, open: Boolean, toggle: () -> Unit) {
  val state = stringResource(if (open) R.string.expanded else R.string.collapsed)
  Row(
    Modifier.rowPress(bleeds = false, onClick = toggle).clearAndSetSemantics {
      heading()
      contentDescription = title
      stateDescription = state
      onClick { toggle(); true }
    },
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    RoleText(title, WSTokens.Role.title)
    Icon(
      painterResource(R.drawable.chevron_down),
      contentDescription = null,
      Modifier.size(WSTokens.Icon.md).rotate(if (open) 0f else -90f),
      tint = WSTokens.Color.accent.color,
    )
  }
}
