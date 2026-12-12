package org.wikisubmission.android.features.settings

import org.wikisubmission.android.features.account.CommunitySheet
import org.wikisubmission.android.features.account.ReligionSheet
import org.wikisubmission.android.features.account.Religion
import androidx.compose.runtime.produceState
import org.wikisubmission.android.features.account.Contribute
import org.wikisubmission.android.design.glassSurface
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.platform.LocalContext
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.clickable
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.AuthUser
import org.wikisubmission.android.design.BarWord
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.GroupedRow
import org.wikisubmission.android.design.GroupedSection
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.groundOfGroups
import org.wikisubmission.android.features.account.Avatar
import org.wikisubmission.android.features.account.LocalAccount
import org.wikisubmission.android.features.account.Profile
import org.wikisubmission.android.features.account.Role
import org.wikisubmission.android.features.account.SignInButtons
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color
import org.wikisubmission.tokens.style

/**
 * The account's sections of Settings, as the iOS app's: signed in, who it is (their picture, their
 * name, the address with the provider it signs in with, a role above member beneath at the
 * trailing end), then Name, Religion and, for a Submitter, Community, with since when beneath;
 * Permissions while the person holds or asked for any; signed out, the two ways in on the page's
 * ground. The picture opens its editor. `follow` lowers Settings onto a page of the site.
 */
@Composable
fun AccountSections(follow: (String) -> Unit) {
  val account = LocalAccount.current
  val user by account.user.collectAsStateWithLifecycle()
  val profile by account.profile.collectAsStateWithLifecycle()
  var naming by rememberSaveable { mutableStateOf(false) }
  var choosingReligion by rememberSaveable { mutableStateOf(false) }
  var choosingCommunity by rememberSaveable { mutableStateOf(false) }
  var editingPicture by rememberSaveable { mutableStateOf(false) }
  var permissionsOpen by rememberSaveable { mutableStateOf(false) }
  val app = LocalContext.current.applicationContext as org.wikisubmission.android.app.WikiSubmissionApp
  val all = stringResource(R.string.all_short)
  val requested = stringResource(R.string.requested)
  // Permissions' glance: how many, never the names, and whether there is any record to open.
  val glance by produceState<Pair<String, Boolean>?>(null, user?.id, profile?.role, permissionsOpen) {
    if (user == null || permissionsOpen) return@produceState
    val grants = runCatching { app.contribute.access() }.getOrNull().orEmpty()
    val open = runCatching { app.contribute.requests() }.getOrNull().orEmpty().filter { it.isOpen }
    val everything = (profile?.role ?: Role.Member) >= Role.Developer
    value = Contribute.summary(grants.size, open.size, everything, all, requested) to (grants.isNotEmpty() || open.isNotEmpty())
  }
  // The community's name, read by its id, since the profile holds the id alone.
  val communityName by produceState<String?>(null, profile?.communityId) {
    value = profile?.communityId?.let { id -> runCatching { account.communityName(id) }.getOrNull() }
  }
  val signedIn = user
  if (signedIn == null) {
    SignInButtons(Modifier.padding(horizontal = WSTokens.Space.md))
    return
  }
  val role = profile?.role ?: Role.Member
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
    Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      GroupedSection(rows = listOf({ Who(signedIn, profile) { editingPicture = true } }))
      if (role > Role.Member) RoleSeal(role)
    }
    GroupedSection(
      footer = since(profile?.createdAt ?: signedIn.createdAt)?.let { stringResource(R.string.member_since, it) },
      rows =
        listOfNotNull(
          { GroupedRow(stringResource(R.string.name), value = profile?.displayName.orEmpty()) { naming = true } },
          {
            val religion = Religion.of(profile?.religion)?.let { stringResource(it.label) } ?: stringResource(R.string.none)
            GroupedRow(stringResource(R.string.religion), value = religion) { choosingReligion = true }
          },
          if (Religion.of(profile?.religion) == Religion.Submitter) {
            { GroupedRow(stringResource(R.string.community), value = communityName ?: stringResource(R.string.none)) { choosingCommunity = true } }
          } else {
            null
          },
          // What the person may edit, asked for and was answered, while there is any of it.
          glance?.takeIf { (value, record) -> record || value.isNotEmpty() || role > Role.Member }?.let { (value, _) ->
            { GroupedRow(stringResource(R.string.permissions), value = value) { permissionsOpen = true } }
          },
        ),
    )
  }
  if (naming) NameSheet(profile?.displayName.orEmpty(), onClose = { naming = false })
  if (choosingReligion) ReligionSheet(profile, onClose = { choosingReligion = false })
  if (choosingCommunity) CommunitySheet(profile, onClose = { choosingCommunity = false })
  if (editingPicture) org.wikisubmission.android.features.account.AvatarEditor(onClose = { editingPicture = false })
  if (permissionsOpen) {
    EditAccessSheet(onClose = { permissionsOpen = false }, openCommunity = {
      permissionsOpen = false
      follow("/communities/$it")
    })
  }
}

/** Who is signed in: the picture, the name, and the address with the provider's mark before it. */
@Composable
private fun Who(user: AuthUser, profile: Profile?, editPicture: () -> Unit) {
  Row(
    Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.sm),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    // The pencil over the picture's corner says it changes, as the site's profile card has it.
    val change = stringResource(R.string.change_picture)
    Box(Modifier.clickable(onClickLabel = change, role = androidx.compose.ui.semantics.Role.Button, onClick = editPicture).semantics { contentDescription = change }) {
      Avatar(WSTokens.Space.hitLg)
      Box(
        Modifier.align(Alignment.BottomEnd).offset(x = WSTokens.Space.xs, y = WSTokens.Space.xs).size(WSTokens.Icon.lg).glassSurface(WSTokens.Radius.pill),
        contentAlignment = Alignment.Center,
      ) {
        Icon(painterResource(R.drawable.edit_glyph), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink1.color)
      }
    }
    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 2)) {
      RoleText(profile?.displayName ?: stringResource(R.string.signed_in), WSTokens.Role.heading, maxLines = 1)
      Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalAlignment = Alignment.CenterVertically) {
        val mark =
          when (user.provider) {
            "apple" -> R.drawable.apple_mark
            "google" -> R.drawable.google_mark
            else -> null
          }
        if (mark != null) Icon(painterResource(mark), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
        RoleText(shownAddress(profile?.email ?: user.email.orEmpty()), WSTokens.Role.subhead, tone = WSTokens.Color.ink3, maxLines = 1)
      }
    }
  }
}

/** A role above member under the card at its trailing end, the seal in the green of a thing confirmed. */
@Composable
private fun RoleSeal(role: Role) {
  Row(
    Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.md * 2),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs, Alignment.End),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Icon(painterResource(R.drawable.verified_glyph), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.success.color)
    RoleText(role.title, WSTokens.Role.subhead, tone = WSTokens.Color.ink3)
  }
}

/**
 * The name as the site asks for it, as the iOS app's `NameSheet`: one field, Cancel and Save, Save
 * only for a name that differs and is not blank.
 */
@Composable
private fun NameSheet(current: String, onClose: () -> Unit) {
  val account = LocalAccount.current
  val scope = rememberCoroutineScope()
  var name by rememberSaveable { mutableStateOf(current) }
  var saving by remember { mutableStateOf(false) }
  val focus = remember { FocusRequester() }
  val trimmed = name.trim()
  val savable = !saving && trimmed.isNotEmpty() && trimmed != current
  val save = {
    if (savable) {
      saving = true
      scope.launch {
        runCatching { account.setDisplayName(trimmed) }
        saving = false
        onClose()
      }
    }
  }
  val label = stringResource(R.string.name)
  // The whole screen, so the field stands above the keyboard, as the iOS app's sheet rises over it.
  Sheet(onDismiss = onClose, detents = Detents.Large, ground = groundOfGroups) {
    SheetBar(
      label,
      leading = { BarWord(stringResource(R.string.cancel), onClose) },
      trailing = { BarWord(stringResource(R.string.save), { save() }, enabled = savable) },
    )
    Spacer(Modifier.size(WSTokens.Space.sm))
    BasicTextField(
      name,
      { name = it },
      Modifier.padding(horizontal = WSTokens.Space.md)
        .fillMaxWidth()
        .clip(RoundedCornerShape(WSTokens.Radius.card))
        .background(WSTokens.Color.panel.color)
        .heightIn(min = WSTokens.Space.hit)
        .padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.sm)
        .focusRequester(focus)
        .clearAndSetSemantics { contentDescription = label },
      singleLine = true,
      textStyle = WSTokens.Role.body.style().copy(color = WSTokens.Color.ink1.color),
      cursorBrush = SolidColor(WSTokens.Color.accent.color),
      keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Done),
      keyboardActions = KeyboardActions(onDone = { save() }),
    )
  }
  LaunchedEffect(Unit) { focus.requestFocus() }
}

/** When the account began, as a date written out ("December 10, 2026"). */
private fun since(stamp: String?): String? =
  stamp?.let { runCatching { OffsetDateTime.parse(it.replace(' ', 'T')).format(DateTimeFormatter.ofLocalizedDate(FormatStyle.LONG)) }.getOrNull() }

/**
 * An address Apple's Hide My Email relays, shown by its first few letters, since the relay's
 * random name and domain say nothing; any other as it is. As the iOS app's `AccountAddress`.
 */
fun shownAddress(address: String): String =
  if (address.lowercase().endsWith("@privaterelay.appleid.com")) address.substringBefore('@').take(RELAY_SHOWN) + "***" else address

private const val RELAY_SHOWN = 4
