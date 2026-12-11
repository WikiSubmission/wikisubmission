package org.wikisubmission.android.features.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import org.wikisubmission.android.R
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.tokens.WSTokens

/**
 * The person greeted after a sign-in, as the iOS app's `WelcomeHeading`: their avatar, then
 * "Welcome," and their first name beneath, in the display role. The steps that ask about them open
 * on it.
 */
@Composable
fun WelcomeHeading(name: String?, modifier: Modifier = Modifier) {
  Column(modifier, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
    Avatar(WSTokens.Space.hitLg)
    RoleText(
      if (name != null) stringResource(R.string.welcome_named, name) else stringResource(R.string.welcome),
      WSTokens.Role.display,
      Modifier.semantics { heading() },
      maxLines = 3,
    )
  }
}
