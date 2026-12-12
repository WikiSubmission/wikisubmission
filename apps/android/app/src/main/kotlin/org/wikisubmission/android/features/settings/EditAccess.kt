package org.wikisubmission.android.features.settings

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.app.WikiSubmissionApp
import org.wikisubmission.android.design.BarWord
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.GroupedRow
import org.wikisubmission.android.design.GroupedSection
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.groundOfGroups
import org.wikisubmission.android.features.account.Contribute
import org.wikisubmission.android.features.account.LocalAccount
import org.wikisubmission.android.features.account.Role
import org.wikisubmission.tokens.WSTokens

/** What Permissions holds: the grants, and the requests still open. */
private class Access(val grants: List<Contribute.Grant>, val open: List<Contribute.Ask>)

/**
 * The person's own permissions, as the site's Profile holds them and the iOS app's
 * `EditAccessView`: Manages, the communities they keep, each opening its page; Edits, what else
 * they may change; Requested, each open request with its note. Stop editing on a grant and
 * Withdraw on a request are in its menu, on a long press, as Android keeps a row's actions. Read
 * as it opens and again after each change. `openCommunity` lowers the sheets onto its page.
 */
@Composable
fun EditAccessSheet(onClose: () -> Unit, openCommunity: (String) -> Unit) {
  val app = LocalContext.current.applicationContext as WikiSubmissionApp
  val profile by LocalAccount.current.profile.collectAsStateWithLifecycle()
  val scope = rememberCoroutineScope()
  var access by remember { mutableStateOf<Access?>(null) }
  var failed by remember { mutableStateOf(false) }
  var busy by remember { mutableStateOf(false) }
  var stopping by remember { mutableStateOf<Contribute.Grant?>(null) }
  var refused by remember { mutableStateOf<Pair<String, String>?>(null) }
  val notWithdrawn = stringResource(R.string.not_withdrawn)
  val notStopped = stringResource(R.string.not_stopped)

  suspend fun load() {
    runCatching {
      coroutineScope {
        val grants = async { app.contribute.access() }
        val asks = async { app.contribute.requests() }
        Access(grants.await(), asks.await().filter { it.isOpen })
      }
    }.onSuccess {
      access = it
      failed = false
    }.onFailure { if (access == null) failed = true }
  }

  fun run(title: String, change: suspend () -> Unit) {
    busy = true
    scope.launch {
      runCatching { change() }.onFailure { refused = title to (it.message ?: "") }
      load()
      busy = false
    }
  }

  LaunchedEffect(Unit) { load() }
  Sheet(onDismiss = onClose, detents = Detents.Large, ground = groundOfGroups) {
    SheetBar(stringResource(R.string.permissions), trailing = { BarWord(stringResource(R.string.done), onClose) })
    Column(
      Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState()).navigationBarsPadding(),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
    ) {
      Spacer(Modifier.size(WSTokens.Space.xs))
      val held = access
      when {
        held == null && failed -> EmptyState(stringResource(R.string.could_not_load))
        held == null -> Unit
        held.grants.isEmpty() && held.open.isEmpty() ->
          // A developer and above hold no permission of their own: the role edits everything.
          EmptyState(stringResource(if ((profile?.role ?: Role.Member) >= Role.Developer) R.string.edits_everything else R.string.no_permissions))
        else -> {
          val managed = held.grants.filter { it.community != null }
          val edited = held.grants.filter { it.community == null }
          if (managed.isNotEmpty()) {
            GroupedSection(header = stringResource(R.string.manages), rows = managed.map { grant -> @Composable { GrantRow(grant, busy, openCommunity) { stopping = grant } } })
          }
          if (edited.isNotEmpty()) {
            GroupedSection(header = stringResource(R.string.edits), rows = edited.map { grant -> @Composable { GrantRow(grant, busy, openCommunity) { stopping = grant } } })
          }
          if (held.open.isNotEmpty()) {
            GroupedSection(
              header = stringResource(R.string.requested),
              rows = held.open.map { ask -> @Composable { AskRow(ask, busy) { run(notWithdrawn) { app.contribute.withdraw(ask.id) } } } },
            )
          }
        }
      }
    }
  }
  stopping?.let { grant ->
    AlertDialog(
      onDismissRequest = { stopping = null },
      title = { Text(stringResource(R.string.stop_editing_what, grant.title)) },
      text = { Text(stringResource(R.string.stop_editing_detail)) },
      confirmButton = {
        TextButton(onClick = {
          stopping = null
          run(notStopped) { app.contribute.leave(grant.concern, grant.scope) }
        }) { Text(stringResource(R.string.stop_editing)) }
      },
      dismissButton = { TextButton(onClick = { stopping = null }) { Text(stringResource(R.string.cancel)) } },
    )
  }
  refused?.let { (title, message) ->
    AlertDialog(
      onDismissRequest = { refused = null },
      title = { Text(title) },
      text = { Text(message) },
      confirmButton = { TextButton(onClick = { refused = null }) { Text(stringResource(R.string.ok)) } },
    )
  }
}

/** A grant: a community's opens its page; any other is its title alone. Stop editing is in its menu. */
@Composable
private fun GrantRow(grant: Contribute.Grant, busy: Boolean, openCommunity: (String) -> Unit, stop: () -> Unit) {
  var menu by remember { mutableStateOf(false) }
  val stopLabel = stringResource(R.string.stop_editing)
  val community = grant.community
  Box(Modifier.semantics { customActions = listOf(CustomAccessibilityAction(stopLabel) { stop(); true }) }) {
    GroupedRow(
      grant.title,
      marked = community != null,
      onLongClick = { if (!busy) menu = true },
      onClick = { if (busy) Unit else if (community != null) openCommunity(community) else menu = true },
    )
    DropdownMenu(menu, onDismissRequest = { menu = false }) {
      DropdownMenuItem(text = { Text(stopLabel) }, onClick = {
        menu = false
        stop()
      })
    }
  }
}

/** A request still open: its title and its note; Withdraw is in its menu. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun AskRow(ask: Contribute.Ask, busy: Boolean, withdraw: () -> Unit) {
  var menu by remember { mutableStateOf(false) }
  val withdrawLabel = stringResource(R.string.withdraw)
  Box(
    Modifier.fillMaxWidth()
      .combinedClickable(enabled = !busy, onClick = { menu = true }, onLongClick = { menu = true })
      .semantics { customActions = listOf(CustomAccessibilityAction(withdrawLabel) { withdraw(); true }) },
  ) {
    Column(Modifier.fillMaxWidth().heightIn(min = WSTokens.Space.hit).padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.sm)) {
      RoleText(ask.title, WSTokens.Role.body)
      if (ask.note.isNotEmpty()) RoleText(ask.note, WSTokens.Role.subhead, tone = WSTokens.Color.ink2)
    }
    DropdownMenu(menu, onDismissRequest = { menu = false }) {
      DropdownMenuItem(text = { Text(withdrawLabel) }, onClick = {
        menu = false
        withdraw()
      })
    }
  }
}
