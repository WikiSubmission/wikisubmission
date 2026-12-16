package org.wikisubmission.android.features.account

import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.entering
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.stringResource
import java.util.Locale
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.ChoiceRow
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.GroupedSection
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.PrimaryAction
import org.wikisubmission.android.design.SearchField
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.groundOfGroups
import org.wikisubmission.android.features.communities.Community
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * A Submitter's community from Settings, as the iOS app's `CommunityStep` raised as a sheet: each
 * community under its region, the region holding theirs first and then the phone's country's, each
 * a row of its city with its state and country beneath, the one chosen checked. A field over the
 * rows finds one by a city, a state, a country or a name. Continue sets it through `set_member`;
 * with one chosen, Remove leaves it, asked first.
 */
@Composable
fun CommunitySheet(profile: Profile?, onClose: () -> Unit) {
  Sheet(onDismiss = onClose, detents = Detents.Large, ground = groundOfGroups) {
    SheetBar(stringResource(R.string.community), leading = { BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose) })
    CommunityChoice(profile, greets = false, done = onClose)
  }
}

/**
 * After a person gives Submitter on the way in, as the iOS app's `CommunityStep`: their physical
 * community, if they have one, named and asked for over the same rows. It is optional: Skip leaves
 * none.
 */
@Composable
fun CommunityStep(profile: Profile?, done: () -> Unit) {
  Column(Modifier.widthIn(max = WSTokens.Screen.sheet).fillMaxSize().padding(horizontal = WSTokens.Space.xl - WSTokens.Space.md)) {
    CommunityChoice(profile, greets = true, done = done)
  }
}

/**
 * The choice both ask. On the way in it names itself above the field, its parts entering one after
 * another, and offers Skip; as a sheet its bar names it, and Remove is offered once one is chosen.
 * While the field has the keyboard the rows take the room the words above and the buttons would.
 */
@Composable
private fun ColumnScope.CommunityChoice(profile: Profile?, greets: Boolean, done: () -> Unit) {
  val account = LocalAccount.current
  val scope = rememberCoroutineScope()
  var tries by remember { mutableIntStateOf(0) }
  val load by produceState<Load<Community.Directory>>(Load.Waiting, tries) { value = Load.of { account.communities() } }
  var chosen by rememberSaveable { mutableStateOf(profile?.communityId) }
  var query by rememberSaveable { mutableStateOf("") }
  var searching by remember { mutableStateOf(false) }
  var saving by remember { mutableStateOf(false) }
  var failed by remember { mutableStateOf(false) }
  var confirmsLeaving by rememberSaveable { mutableStateOf(false) }
  var appeared by remember { mutableStateOf(!greets) }
  LaunchedEffect(Unit) { appeared = true }
  // On the way in the words stand at the card's edge, at the gutter; in a sheet, at the rows' labels.
  val inset = if (greets) WSTokens.Space.md else WSTokens.Space.md * 2
  fun act(work: suspend () -> Unit) {
    saving = true
    failed = false
    scope.launch {
      if (runCatching { work() }.isSuccess) done() else failed = true
      saving = false
    }
  }
  val elsewhere = stringResource(R.string.elsewhere)
  // The window's that holds the field: a sheet's own, read inside it, or the gate's.
  val focus = LocalFocusManager.current
  if (greets) {
    Column(
      Modifier.padding(horizontal = inset)
        .padding(top = if (searching) WSTokens.Space.lg else WSTokens.Space.xl, bottom = WSTokens.Space.lg)
        .animateContentSize(tween(WSTokens.Motion.Duration.settle, easing = WSTokens.Motion.Curve.settle))
        .entering(appeared, 300),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    ) {
      RoleText(stringResource(R.string.community_yours), if (searching) WSTokens.Role.heading else WSTokens.Role.display, Modifier.semantics { heading() })
      if (!searching) RoleText(stringResource(R.string.community_ask), WSTokens.Role.lead, tone = WSTokens.Color.ink2)
    }
  }
  Column(Modifier.weight(1f).entering(appeared, 700)) {
    SearchField(
      query,
      onValue = { query = it },
      prompt = stringResource(R.string.community_prompt),
      onSubmit = { focus.clearFocus() },
      modifier = Modifier.padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.xs).onFocusChanged { searching = it.isFocused },
    )
    LoadView(load, retry = { tries++ }, Modifier.weight(1f)) { directory ->
      val words = query.split(Regex("\\s+")).filter { it.isNotEmpty() }
      val sections =
        Community.byNearness(directory.communities, directory.areas, elsewhere, own = profile?.communityId, country = Locale.getDefault().country)
          .mapNotNull { (title, items) ->
            Community.byState(items).filter { c -> words.isEmpty() || c.matches(words, title, directory.vicinities.firstOrNull { it.id == c.vicinity }?.title.orEmpty()) }.takeIf { it.isNotEmpty() }?.let { title to it }
          }
      LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
        item { Spacer(Modifier.size(WSTokens.Space.xs)) }
        if (sections.isEmpty()) {
          item { EmptyState(stringResource(R.string.community_nothing_matches, query), Modifier.padding(horizontal = WSTokens.Space.md)) }
        }
        for ((title, items) in sections) {
          item(key = title) {
            GroupedSection(
              header = title,
              solid = greets,
              rows =
                items.map { community ->
                  {
                    ChoiceRow(
                      community.titled,
                      chosen == community.id,
                      onClick = {
                        chosen = if (chosen == community.id) null else community.id
                        // A choice made with the keyboard up puts it away, so Continue comes back into view.
                        focus.clearFocus()
                      },
                      detail = community.listedPlace(directory.vicinities),
                      enabled = !saving,
                    )
                  }
                },
            )
          }
        }
        item { Spacer(Modifier.size(WSTokens.Space.md)) }
      }
    }
  }
  // While the field has the keyboard the rows take the room the buttons would.
  if (!searching) {
    Actions(failed, inset, Modifier.entering(appeared, 900)) {
      PrimaryAction(stringResource(R.string.continue_on), onClick = { chosen?.let { id -> act { account.setCommunity(id) } } }, enabled = chosen != null, busy = saving)
      if (!greets && profile?.communityId != null) {
        GlassAction(
          stringResource(R.string.remove),
          null,
          onClick = { confirmsLeaving = true },
          Modifier.fillMaxWidth(),
          large = true,
          tone = WSTokens.Color.danger,
          enabled = !saving,
        )
      } else if (greets) {
        GlassAction(stringResource(R.string.skip), null, onClick = done, Modifier.fillMaxWidth(), large = true, enabled = !saving)
      }
    }
  }
  if (confirmsLeaving) {
    AlertDialog(
      onDismissRequest = { confirmsLeaving = false },
      title = { Text(stringResource(R.string.community_leave_question)) },
      confirmButton = {
        TextButton(onClick = {
          confirmsLeaving = false
          act { account.setCommunity(null) }
        }) { Text(stringResource(R.string.leave), color = WSTokens.Color.danger.color) }
      },
      dismissButton = { TextButton(onClick = { confirmsLeaving = false }) { Text(stringResource(R.string.cancel)) } },
    )
  }
}
