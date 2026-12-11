package org.wikisubmission.android.features.settings

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.R
import org.wikisubmission.android.app.WikiSubmissionApp
import org.wikisubmission.android.design.GroupedRow
import org.wikisubmission.android.design.GroupedSection
import org.wikisubmission.android.offline.Packs

/**
 * What the phone holds for reading with no connection, as the iOS app's `OfflineSection`: one row
 * saying whether it is ready, coming now, or not here yet, and with no connection that one is
 * needed. iOS opens a page of each kind of content from it; Android holds the Quran alone, so the
 * row says it all and opens nothing.
 */
@Composable
fun OfflineSection() {
  val app = LocalContext.current.applicationContext as WikiSubmissionApp
  val states by app.packs.state.collectAsStateWithLifecycle()
  val online by app.connection.online.collectAsStateWithLifecycle()
  val summary =
    when {
      states.values.any { it == Packs.State.Fetching } -> R.string.offline_downloading
      states.values.all { it == Packs.State.Held } -> R.string.offline_ready
      online -> R.string.offline_not_yet
      else -> R.string.offline_needs_connection
    }
  GroupedSection(rows = listOf({ GroupedRow(stringResource(R.string.offline), R.drawable.offline_glyph, value = stringResource(summary)) }))
}
