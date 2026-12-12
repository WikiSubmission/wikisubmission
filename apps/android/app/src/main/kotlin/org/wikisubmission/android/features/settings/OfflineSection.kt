package org.wikisubmission.android.features.settings

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.app.WikiSubmissionApp
import org.wikisubmission.android.design.BarWord
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.GroupedRow
import org.wikisubmission.android.design.GroupedSection
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.groundOfGroups
import org.wikisubmission.android.offline.Packs
import org.wikisubmission.tokens.WSTokens

/** Each kind of content the phone keeps, as the iOS app's `OfflineList.Row`, with the packs it is made of. */
private enum class Kept(@StringRes val title: Int, val packs: List<String>) {
  Quran(R.string.quran, listOf("quran")),
  Library(R.string.library, listOf("library")),
  Texts(R.string.offline_library_texts, listOf("library-text")),
  Communities(R.string.communities, listOf("communities", "community-reference")),
}

/** The worst state among `packs`, as the iOS app's `PackStatus.state(of:)` gives a kind's. */
private fun Map<String, Packs.State>.of(packs: List<String>): Packs.State {
  val all = packs.map { this[it] ?: Packs.State.Missing }
  return listOf(Packs.State.Missing, Packs.State.Waiting, Packs.State.Fetching).firstOrNull { it in all } ?: Packs.State.Held
}

/**
 * What the phone holds for reading with no connection, as the iOS app's `OfflineSection`: one row
 * saying it whole (downloading while any is coming, waiting while any waits for Wi-Fi, else how
 * many of the kinds are on the phone), which opens a page of each kind.
 */
@Composable
fun OfflineSection() {
  val app = LocalContext.current.applicationContext as WikiSubmissionApp
  val states by app.packs.state.collectAsStateWithLifecycle()
  val online by app.connection.online.collectAsStateWithLifecycle()
  var open by rememberSaveable { mutableStateOf(false) }
  val kinds = Kept.entries.map { states.of(it.packs) }
  val held = kinds.count { it == Packs.State.Held }
  val summary =
    when {
      Packs.State.Fetching in kinds -> stringResource(R.string.offline_downloading)
      Packs.State.Waiting in kinds -> stringResource(R.string.offline_waiting)
      held == kinds.size -> stringResource(R.string.offline_ready)
      held == 0 -> stringResource(if (online) R.string.offline_not_yet else R.string.offline_needs_connection)
      else -> stringResource(R.string.offline_some, held, kinds.size)
    }
  GroupedSection(rows = listOf({ GroupedRow(stringResource(R.string.offline), R.drawable.offline_glyph, value = summary) { open = true } }))
  if (open) OfflineList(app, onClose = { open = false })
}

/**
 * Each kind of content as held, coming now, waiting for Wi-Fi or not here yet, as the iOS app's
 * `OfflineList`. The Library's texts wait for Wi-Fi; Download now takes them on a metered
 * connection.
 */
@Composable
private fun OfflineList(app: WikiSubmissionApp, onClose: () -> Unit) {
  val states by app.packs.state.collectAsStateWithLifecycle()
  val online by app.connection.online.collectAsStateWithLifecycle()
  val scope = rememberCoroutineScope()
  var asking by remember { mutableStateOf(false) }
  val words =
    mapOf(
      Packs.State.Held to stringResource(R.string.offline_on_phone),
      Packs.State.Fetching to stringResource(R.string.offline_downloading),
      Packs.State.Waiting to stringResource(R.string.offline_waiting),
      Packs.State.Missing to stringResource(if (online) R.string.offline_not_yet else R.string.offline_needs_connection),
    )
  Sheet(onDismiss = onClose, detents = Detents.Large, ground = groundOfGroups) {
    SheetBar(stringResource(R.string.offline), trailing = { BarWord(stringResource(R.string.done), onClose) })
    Spacer(Modifier.size(WSTokens.Space.sm))
    val waiting = states.of(Kept.Texts.packs) == Packs.State.Waiting && online
    val rows = mutableListOf<@Composable () -> Unit>()
    for (kind in Kept.entries) rows += @Composable { GroupedRow(stringResource(kind.title), value = words.getValue(states.of(kind.packs))) }
    if (waiting) {
      rows += @Composable {
        GroupedRow(stringResource(R.string.offline_download_now), tone = WSTokens.Color.accent) {
          if (asking) return@GroupedRow
          asking = true
          scope.launch {
            app.packs.refresh(anyNetwork = true)
            asking = false
          }
        }
      }
    }
    GroupedSection(footer = stringResource(R.string.offline_footer), rows = rows)
  }
}
