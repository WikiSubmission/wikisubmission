package org.wikisubmission.android.features.communities

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.ClickableText
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import androidx.compose.runtime.collectAsState
import androidx.compose.ui.platform.LocalContext
import org.wikisubmission.android.app.WikiSubmissionApp
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.BarWord
import org.wikisubmission.android.design.FieldRow
import org.wikisubmission.android.design.FoldTitle
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.GroupedSection
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.groundOfGroups
import org.wikisubmission.tokens.style
import org.wikisubmission.tokens.color
import org.wikisubmission.android.features.account.Contribute
import org.wikisubmission.android.features.account.LocalAccount
import org.wikisubmission.android.features.account.SignInButtons
import org.wikisubmission.tokens.WSTokens

/**
 * Where the person stands with one community's listing and what the page offers for it, as the
 * iOS app's `CommunityEditing`: Edit for someone who keeps it, Request to manage for one who does
 * not (asking for this one community with an optional note, offering Suggest a change as the
 * lighter way), Requested with Withdraw request while that waits, and for someone signed out the
 * way to sign in. Read each time the page opens, and again as the community, the account or its
 * role changes, so an approval shows as Edit on the next visit. Null until read, or where it could
 * not be read: nothing is offered.
 */
class CommunityHelpWays(
  val standing: Contribute.Standing,
  val city: String,
  /** A suggestion has gone from this page: its button says so. */
  val suggested: Boolean,
  val edit: () -> Unit,
  val ask: () -> Unit,
  val suggest: () -> Unit,
  val withdraw: () -> Unit,
  val withdrawing: Boolean,
)

/**
 * Reads the standing and holds the sheets it opens: the editor (`CommunityEditor`, after which the
 * page is read again by `reload`), the request, the suggestion and sign-in. The page puts the pencil in its bar (`CommunityPencil`) and
 * the Help section at its foot (`CommunityHelp`) from what this returns.
 */
@Composable
fun communityHelp(id: String, community: Community?, reload: () -> Unit): CommunityHelpWays? {
  val app = LocalContext.current.applicationContext as WikiSubmissionApp
  val account = LocalAccount.current
  val user by account.user.collectAsState()
  val profile by account.profile.collectAsState()
  val scope = rememberCoroutineScope()
  var tries by remember { mutableStateOf(0) }
  var asking by remember { mutableStateOf(false) }
  var suggesting by remember { mutableStateOf(false) }
  var suggested by remember { mutableStateOf(false) }
  var signInFor by remember { mutableStateOf<String?>(null) }
  var withdrawing by remember { mutableStateOf(false) }
  var editing by remember { mutableStateOf(false) }
  var refused by remember { mutableStateOf<String?>(null) }
  val standing by produceState<Contribute.Standing?>(null, id, community?.area, user?.id, profile?.role, tries) {
    if (user != null && community == null) return@produceState
    value = app.contribute.standing("communities", "community:$id", community?.area)
  }
  val city = community?.city.orEmpty()
  val askSignIn = stringResource(R.string.cm_sign_in_manage, city)
  val suggestSignIn = stringResource(R.string.cm_sign_in_suggest, city)

  if (asking) {
    AskToManage("community:$id", city, suggested, onClose = {
      asking = false
      tries++
    }) {
      asking = false
      suggesting = true
    }
  }
  if (editing) {
    CommunityEditor(id) {
      editing = false
      reload()
    }
  }
  if (suggesting) SuggestionSheet("community", id, city, onClose = { suggesting = false }) { suggested = true }
  signInFor?.let { reason ->
    // Signed in from here, the sheet lowers and the standing is read again.
    LaunchedEffect(user) { if (user != null) signInFor = null }
    Sheet(onDismiss = { signInFor = null }) {
      SheetBar(stringResource(R.string.sign_in), leading = { BarGlyph(R.drawable.close, stringResource(R.string.close)) { signInFor = null } })
      Column(Modifier.padding(WSTokens.Space.lg), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
        RoleText(reason, WSTokens.Role.lead, tone = WSTokens.Color.ink2)
        SignInButtons()
      }
    }
  }
  refused?.let { message ->
    AlertDialog(
      onDismissRequest = { refused = null },
      title = { Text(stringResource(R.string.not_withdrawn)) },
      text = { Text(message) },
      confirmButton = { TextButton(onClick = { refused = null }) { Text(stringResource(R.string.ok)) } },
    )
  }

  val held = standing ?: return null
  return CommunityHelpWays(
    standing = held,
    city = city,
    suggested = suggested,
    edit = { editing = true },
    ask = { if (held == Contribute.Standing.Outside) signInFor = askSignIn else asking = true },
    suggest = { if (held == Contribute.Standing.Outside) signInFor = suggestSignIn else suggesting = true },
    withdraw = {
      val request = (held as? Contribute.Standing.Asked)?.id ?: return@CommunityHelpWays
      withdrawing = true
      scope.launch {
        runCatching { app.contribute.withdraw(request) }.onFailure { refused = it.message }
        tries++
        withdrawing = false
      }
    },
    withdrawing = withdrawing,
  )
}

/**
 * The pencil in the page's bar, whatever the standing, what it opens saying the rest: the editor
 * for a keeper, the request for anyone else, sign-in for a stranger, and while a request waits, a
 * menu saying so with the way to withdraw it.
 */
@Composable
fun CommunityPencil(ways: CommunityHelpWays) {
  var menu by remember { mutableStateOf(false) }
  val label =
    stringResource(
      when (ways.standing) {
        Contribute.Standing.May -> R.string.edit
        is Contribute.Standing.Asked -> R.string.requested
        else -> R.string.cm_request_manage
      },
    )
  Box {
    BarGlyph(R.drawable.edit_glyph, label) {
      when (ways.standing) {
        Contribute.Standing.May -> ways.edit()
        is Contribute.Standing.Asked -> if (!ways.withdrawing) menu = true
        else -> ways.ask()
      }
    }
    DropdownMenu(menu, onDismissRequest = { menu = false }) {
      DropdownMenuItem(text = { Text(stringResource(R.string.requested)) }, onClick = {}, enabled = false)
      DropdownMenuItem(
        text = { Text(stringResource(R.string.cm_withdraw_request), color = WSTokens.Color.danger.color) },
        onClick = {
          menu = false
          ways.withdraw()
        },
      )
    }
  }
}

/**
 * A community page's last section, above the footnote, as the site's `CommunityHelp` and the
 * iPhone app's: its own folding title, folded at first, its buttons hung from the title on the
 * page's tree, a line each and no other words. For a keeper the seal, You can edit and Edit; for
 * anyone else Request to manage and Suggest a change, each closed with the seal once it has gone.
 */
@Composable
fun CommunityHelp(ways: CommunityHelpWays) {
  var open by remember { mutableStateOf(false) }
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    FoldTitle(stringResource(R.string.cm_help_listing), open) { open = !open }
    if (open) HelpRows(ways)
  }
}

@Composable
fun HelpRows(ways: CommunityHelpWays) {
  Column {
    if (ways.standing == Contribute.Standing.May) {
      Row(Modifier.branch(last = true, control = true), horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm), verticalAlignment = Alignment.CenterVertically) {
        Seal(WSTokens.Icon.md)
        RoleText(stringResource(R.string.cm_you_can_edit, ways.city), WSTokens.Role.body, Modifier.weight(1f))
        GlassAction(stringResource(R.string.edit), null, ways.edit)
      }
    } else {
      Box(Modifier.branch(last = false, control = true)) {
        when (ways.standing) {
          is Contribute.Standing.Asked -> Done(stringResource(R.string.requested))
          else -> GlassAction(stringResource(R.string.cm_request_manage), null, ways.ask)
        }
      }
      Box(Modifier.branch(last = true, control = true)) {
        if (ways.suggested) Done(stringResource(R.string.sent)) else GlassAction(stringResource(R.string.cm_suggest_change), null, ways.suggest)
      }
    }
  }
}

/** A way already taken: the same small button, closed, the seal leading. */
@Composable
private fun Done(label: String) {
  GlassAction(label, R.drawable.verified_glyph, {}, enabled = false)
}

/**
 * Request to manage one community, in the site's words (`COMMUNITY_EDIT`): the sheet names it by
 * its city, takes an optional note for whoever decides, and asks; its footer ends on the lighter
 * way, suggest, a link that lowers the sheet for the suggestion's own, unless one has gone from
 * this page already. The database's refusal (three requests already open, say) stands in the
 * footer in its place.
 */
@Composable
private fun AskToManage(scope: String, city: String, suggested: Boolean, onClose: () -> Unit, suggest: () -> Unit) {
  val app = LocalContext.current.applicationContext as WikiSubmissionApp
  val launch = rememberCoroutineScope()
  var note by remember { mutableStateOf("") }
  var asking by remember { mutableStateOf(false) }
  var refused by remember { mutableStateOf<String?>(null) }
  Sheet(onDismiss = onClose, ground = groundOfGroups) {
    SheetBar(
      stringResource(R.string.cm_request_manage),
      leading = { BarWord(stringResource(R.string.cancel), onClose) },
      trailing = {
        BarWord(stringResource(R.string.cm_request_send), {
          asking = true
          launch.launch {
            runCatching { app.contribute.ask("communities", scope, note.trim().take(500)) }
              .onSuccess { onClose() }
              .onFailure { refused = it.message }
            asking = false
          }
        }, enabled = !asking)
      },
    )
    Spacer(Modifier.size(WSTokens.Space.sm))
    GroupedSection(rows = listOf({ FieldRow(note, { note = it }, stringResource(R.string.cm_notes_optional), lines = 3..6) }))
    Box(Modifier.padding(horizontal = WSTokens.Space.lg, vertical = WSTokens.Space.xs)) {
      val failed = refused
      if (failed != null) {
        RoleText(failed, WSTokens.Role.subhead, tone = WSTokens.Color.danger)
      } else {
        val first = stringResource(R.string.cm_request_footer, city)
        val also = stringResource(R.string.cm_also_suggest_before)
        val link = stringResource(R.string.cm_suggest_word)
        val after = stringResource(R.string.cm_also_suggest_after)
        val words =
          buildAnnotatedString {
            append(first)
            if (!suggested) {
              append(" $also ")
              pushStringAnnotation("suggest", "suggest")
              withStyle(SpanStyle(color = WSTokens.Color.accent.color)) { append(link) }
              pop()
              append(" $after")
            }
          }
        @Suppress("DEPRECATION")
        ClickableText(words, style = WSTokens.Role.subhead.style().copy(color = WSTokens.Color.ink2.color)) { at ->
          if (words.getStringAnnotations("suggest", at, at).isNotEmpty()) suggest()
        }
      }
    }
  }
}

/**
 * The way to suggest a change, as the iPhone app's `SuggestionSheet` and the site's `SuggestChange`:
 * a field for what should change, a line naming the thing, and Send, which hands it to whoever
 * keeps it. The database's refusal (five already open, say) stands in the line's place. `sent` is
 * told once it has gone, so the button that opened it can say so.
 */
@Composable
fun SuggestionSheet(kind: String, subject: String, what: String, onClose: () -> Unit, sent: () -> Unit) {
  val app = LocalContext.current.applicationContext as WikiSubmissionApp
  val launch = rememberCoroutineScope()
  var words by remember { mutableStateOf("") }
  var sending by remember { mutableStateOf(false) }
  var refused by remember { mutableStateOf<String?>(null) }
  Sheet(onDismiss = onClose, ground = groundOfGroups) {
    SheetBar(
      stringResource(R.string.cm_suggest_change),
      leading = { BarWord(stringResource(R.string.cancel), onClose) },
      trailing = {
        BarWord(stringResource(R.string.send), {
          sending = true
          launch.launch {
            runCatching { app.contribute.suggest(kind, subject, words) }
              .onSuccess {
                sent()
                onClose()
              }
              .onFailure { refused = it.message }
            sending = false
          }
        }, enabled = !sending && words.isNotBlank())
      },
    )
    Spacer(Modifier.size(WSTokens.Space.sm))
    GroupedSection(
      footer = refused ?: stringResource(R.string.cm_suggest_note, what),
      rows = listOf({ FieldRow(words, { words = it }, stringResource(R.string.cm_what_to_change), lines = 4..8) }),
    )
  }
}
