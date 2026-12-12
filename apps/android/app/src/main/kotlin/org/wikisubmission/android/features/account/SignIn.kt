package org.wikisubmission.android.features.account

import android.content.Context
import android.net.Uri
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.R
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * The two ways in: Google's on the app's own large glass action, then Apple's in the ink that
 * stands out from the page, each the full width and as tall. Google leads on Android, where most
 * people have a Google account; the iOS app puts Apple first. Each
 * opens the provider's page through Auth in a Custom Tab, the system's browser sheet, and the
 * sign-in returns to the app. What went wrong last is said beneath them in the danger ink.
 */
@Composable
fun SignInButtons(modifier: Modifier = Modifier) {
  val account = LocalAccount.current
  val context = LocalContext.current
  val error by account.error.collectAsStateWithLifecycle()
  Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    GlassAction(
      stringResource(R.string.continue_with_google),
      R.drawable.google_mark,
      onClick = { context.openSignIn(account.signInAddress(Provider.Google)) },
      modifier = Modifier.fillMaxWidth(),
      large = true,
    )
    AppleButton { context.openSignIn(account.signInAddress(Provider.Apple)) }
    error?.let {
      RoleText(
        it,
        WSTokens.Role.subhead,
        Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.sm),
        tone = WSTokens.Color.danger,
        align = TextAlign.Center,
      )
    }
  }
}

/**
 * Apple's button as Apple draws it for the web: its mark and Continue with Apple, white on black
 * on a light page and black on white on a dark one, a capsule a large hit tall.
 */
@Composable
private fun AppleButton(onClick: () -> Unit) {
  val label = stringResource(R.string.continue_with_apple)
  Row(
    Modifier.fillMaxWidth()
      .heightIn(min = WSTokens.Space.hitLg)
      .clip(CircleShape)
      .background(WSTokens.Color.ink1.color)
      .clickable(role = Role.Button, onClick = onClick),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm, Alignment.CenterHorizontally),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Icon(painterResource(R.drawable.apple_mark), contentDescription = null, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.page.color)
    RoleText(label, WSTokens.Role.lead, tone = WSTokens.Color.page, weight = FontWeight.SemiBold, maxLines = 1)
  }
}

/** The provider's page in a Custom Tab over the app, which the sign-in's return closes. */
private fun Context.openSignIn(address: String) {
  CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(this, Uri.parse(address))
}
