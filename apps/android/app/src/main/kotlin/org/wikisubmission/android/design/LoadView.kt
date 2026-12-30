package org.wikisubmission.android.design

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.Load
import org.wikisubmission.tokens.WSTokens

/**
 * A read as a screen shows it: the system's own wait, then the content, or one line saying it
 * could not load with the way to try again, in the app's words rather than the system's.
 */
@Composable
fun <T> LoadView(load: Load<T>, retry: () -> Unit, modifier: Modifier = Modifier, content: @Composable (T) -> Unit) {
  when (load) {
    is Load.Ready -> content(load.value)
    Load.Waiting -> Box(modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
    is Load.Failed ->
      Column(
        modifier.fillMaxSize().padding(WSTokens.Space.pageMargin),
        verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
      ) {
        RoleText(
          load.words ?: stringResource(if (load.connection) R.string.no_connection else R.string.could_not_load),
          WSTokens.Role.body,
          tone = WSTokens.Color.ink2,
          align = TextAlign.Center,
        )
        TextButton(onClick = retry) { RoleText(stringResource(R.string.try_again), WSTokens.Role.labelSm, tone = WSTokens.Color.accent) }
      }
  }
}
