package org.wikisubmission.android.features.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.ChoiceRow
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.GroupedSection
import org.wikisubmission.android.design.PrimaryAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.groundOfGroups
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * The religion from Settings, as the iOS app's `ReligionStep` raised as a sheet: one of the
 * religions, the one given chosen already, and Continue gives it through `set_religion`. With one
 * given, Remove takes it back, the community with it, asked first.
 */
@Composable
fun ReligionSheet(profile: Profile?, onClose: () -> Unit) {
  val account = LocalAccount.current
  val scope = rememberCoroutineScope()
  var choice by rememberSaveable { mutableStateOf(Religion.of(profile?.religion)) }
  var saving by remember { mutableStateOf(false) }
  var failed by remember { mutableStateOf(false) }
  var confirmsRemoval by rememberSaveable { mutableStateOf(false) }
  fun act(work: suspend () -> Unit) {
    saving = true
    failed = false
    scope.launch {
      if (runCatching { work() }.isSuccess) onClose() else failed = true
      saving = false
    }
  }
  Sheet(onDismiss = onClose, detents = Detents.Large, ground = groundOfGroups) {
    SheetBar(stringResource(R.string.religion), leading = { BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose) })
    Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
      Spacer(Modifier.size(WSTokens.Space.xs))
      RoleText(
        stringResource(R.string.religion_yours),
        WSTokens.Role.subhead,
        Modifier.padding(horizontal = WSTokens.Space.md * 2),
        tone = WSTokens.Color.ink2,
      )
      GroupedSection(
        rows =
          Religion.entries.map { religion ->
            {
              ChoiceRow(stringResource(religion.label), choice == religion, onClick = { choice = if (choice == religion) null else religion }, enabled = !saving)
            }
          },
      )
      Spacer(Modifier.size(WSTokens.Space.md))
    }
    Actions(failed) {
      PrimaryAction(stringResource(R.string.continue_on), onClick = { choice?.let { act { account.setReligion(it) } } }, enabled = choice != null, busy = saving)
      if (profile?.religion != null) {
        GlassAction(
          stringResource(R.string.remove),
          null,
          onClick = { confirmsRemoval = true },
          Modifier.fillMaxWidth(),
          large = true,
          tone = WSTokens.Color.danger,
          enabled = !saving,
        )
      }
    }
  }
  if (confirmsRemoval) {
    AlertDialog(
      onDismissRequest = { confirmsRemoval = false },
      title = { Text(stringResource(R.string.religion_remove_question)) },
      text = if (profile?.communityId != null) ({ Text(stringResource(R.string.religion_remove_community)) }) else null,
      confirmButton = {
        TextButton(onClick = {
          confirmsRemoval = false
          act { account.removeReligion() }
        }) { Text(stringResource(R.string.remove), color = WSTokens.Color.danger.color) }
      },
      dismissButton = { TextButton(onClick = { confirmsRemoval = false }) { Text(stringResource(R.string.cancel)) } },
    )
  }
}

/** A choosing sheet's buttons at its foot, the line that it was not saved above them when it was not. */
@Composable
internal fun ColumnScope.Actions(failed: Boolean, buttons: @Composable ColumnScope.() -> Unit) {
  Column(
    Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.md * 2, vertical = WSTokens.Space.md),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    if (failed) RoleText(stringResource(R.string.not_saved), WSTokens.Role.subhead, tone = WSTokens.Color.danger)
    buttons()
  }
}
