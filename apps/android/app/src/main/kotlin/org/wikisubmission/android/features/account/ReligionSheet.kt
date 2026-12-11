package org.wikisubmission.android.features.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.design.entering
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
  Sheet(onDismiss = onClose, detents = Detents.Large, ground = groundOfGroups) {
    SheetBar(stringResource(R.string.religion), leading = { BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose) })
    ReligionChoice(profile, greets = false, done = { onClose() })
  }
}

/**
 * After a sign-in, for an account that has not given its religion, as the iOS app's
 * `ReligionStep`: the welcome, then the question, and Continue gives it. Not now leaves it for a
 * later sign-in. `done` moves on with the religion given, or none.
 */
@Composable
fun ReligionStep(profile: Profile?, done: (Religion?) -> Unit) {
  Column(Modifier.widthIn(max = WSTokens.Screen.sheet).fillMaxSize().padding(horizontal = WSTokens.Space.xl - WSTokens.Space.md)) {
    ReligionChoice(profile, greets = true, done = done)
  }
}

/**
 * The question both ask. On the way in it greets, names itself and offers Not now, its parts
 * entering one after another; as a sheet its bar names it, and Remove is offered once one is given.
 */
@Composable
private fun ColumnScope.ReligionChoice(profile: Profile?, greets: Boolean, done: (Religion?) -> Unit) {
  val account = LocalAccount.current
  val user by account.user.collectAsStateWithLifecycle()
  val scope = rememberCoroutineScope()
  var choice by rememberSaveable { mutableStateOf(if (greets) null else Religion.of(profile?.religion)) }
  var saving by remember { mutableStateOf(false) }
  var failed by remember { mutableStateOf(false) }
  var confirmsRemoval by rememberSaveable { mutableStateOf(false) }
  var appeared by remember { mutableStateOf(!greets) }
  LaunchedEffect(Unit) { appeared = true }
  // On the way in the words stand at the card's edge, at the gutter; in a sheet, at the rows' labels.
  val inset = if (greets) WSTokens.Space.md else WSTokens.Space.md * 2
  fun act(given: Religion?, work: suspend () -> Unit) {
    saving = true
    failed = false
    scope.launch {
      if (runCatching { work() }.isSuccess) done(given) else failed = true
      saving = false
    }
  }
  Column(
    Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(top = if (greets) WSTokens.Space.xl else WSTokens.Space.xs + WSTokens.Space.md),
    verticalArrangement = Arrangement.spacedBy(if (greets) WSTokens.Space.lg else WSTokens.Space.md),
  ) {
    if (greets) {
      WelcomeHeading(firstName(profile, user), Modifier.padding(horizontal = inset).entering(appeared, 300, rise = false))
    }
    Column(Modifier.padding(horizontal = inset).entering(appeared, 700), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      // As a sheet the bar names it.
      if (greets) RoleText(stringResource(R.string.religion_question), WSTokens.Role.heading, Modifier.semantics { heading() })
      RoleText(stringResource(R.string.religion_yours), WSTokens.Role.subhead, tone = WSTokens.Color.ink2)
    }
    Box(Modifier.entering(appeared, 950)) {
      GroupedSection(
        solid = greets,
        rows =
          Religion.entries.map { religion ->
            {
              ChoiceRow(stringResource(religion.label), choice == religion, onClick = { choice = if (choice == religion) null else religion }, enabled = !saving)
            }
          },
      )
    }
    Spacer(Modifier.size(WSTokens.Space.md))
  }
  Actions(failed, inset, Modifier.entering(appeared, 1150)) {
    PrimaryAction(stringResource(R.string.continue_on), onClick = { choice?.let { act(it) { account.setReligion(it) } } }, enabled = choice != null, busy = saving)
    if (!greets && profile?.religion != null) {
      GlassAction(
        stringResource(R.string.remove),
        null,
        onClick = { confirmsRemoval = true },
        Modifier.fillMaxWidth(),
        large = true,
        tone = WSTokens.Color.danger,
        enabled = !saving,
      )
    } else if (greets) {
      GlassAction(stringResource(R.string.not_now), null, onClick = { done(null) }, Modifier.fillMaxWidth(), large = true, enabled = !saving)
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
          act(null) { account.removeReligion() }
        }) { Text(stringResource(R.string.remove), color = WSTokens.Color.danger.color) }
      },
      dismissButton = { TextButton(onClick = { confirmsRemoval = false }) { Text(stringResource(R.string.cancel)) } },
    )
  }
}

/**
 * A choice's buttons at its foot, the line that it was not saved above them when it was not, set
 * in from the edge by `inset`.
 */
@Composable
internal fun ColumnScope.Actions(failed: Boolean, inset: Dp, modifier: Modifier = Modifier, buttons: @Composable ColumnScope.() -> Unit) {
  Column(
    modifier.fillMaxWidth().padding(horizontal = inset, vertical = WSTokens.Space.md),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    if (failed) RoleText(stringResource(R.string.not_saved), WSTokens.Role.subhead, tone = WSTokens.Color.danger)
    buttons()
  }
}
