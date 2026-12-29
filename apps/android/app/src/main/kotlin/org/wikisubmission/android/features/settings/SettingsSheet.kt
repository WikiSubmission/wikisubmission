package org.wikisubmission.android.features.settings

import org.wikisubmission.android.features.notifications.NotificationsSection

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import org.wikisubmission.android.BuildConfig
import org.wikisubmission.android.features.account.AccountDeletionRefused
import org.wikisubmission.android.features.account.LocalAccount
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import java.io.IOException
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.design.BarWord
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.GroupedRow
import org.wikisubmission.android.design.GroupedSection
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.groundOfGroups
import org.wikisubmission.android.features.assistant.AIConsentSection
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * Settings, a sheet from the avatar at the top of every room, as the iOS app's `SettingsView`,
 * holding what Android has of it: the account, or the ways in (`AccountSections`); About (the
 * version; Contact, a letter to us with the app's version in it; the privacy policy, the terms
 * and the website, each leaving the app); Support us (Share the app, Write a review, Donate); then the ways out in
 * the danger ink: Sign out while signed in, and apart, Reset app and, while signed in, Delete
 * account, each confirmed first. The city, notifications, SubmissionAI and offline join it as each
 * comes to Android. `onReset` clears the phone, after a reset or a deleted account.
 */
@Composable
fun SettingsSheet(onReset: () -> Unit, onClose: () -> Unit, follow: (String) -> Unit) {
  val context = LocalContext.current
  val account = LocalAccount.current
  val user by account.user.collectAsStateWithLifecycle()
  val scope = rememberCoroutineScope()
  var confirmsReset by rememberSaveable { mutableStateOf(false) }
  var confirmsSignOut by rememberSaveable { mutableStateOf(false) }
  var confirmsDelete by rememberSaveable { mutableStateOf(false) }
  var deleting by remember { mutableStateOf(false) }
  var deleteError by remember { mutableStateOf<String?>(null) }
  val tryAgain = stringResource(R.string.try_again_sentence)
  val site = AppConfig.siteUrl.trimEnd('/')
  val app = context.applicationContext as org.wikisubmission.android.app.WikiSubmissionApp
  val notices by app.notices.state.collectAsStateWithLifecycle()
  val editions by app.whatsNew.state.collectAsStateWithLifecycle()
  var noticesOpen by rememberSaveable { mutableStateOf(false) }
  // The cards count as seen once they show here, which clears the bell's dot.
  LaunchedEffect(notices.cards) { app.notices.markCardsSeen() }
  // A notice's link lowers Settings onto the screen it names.
  val followed: (String) -> Unit = {
    onClose()
    follow(it)
  }
  Sheet(onDismiss = onClose, detents = Detents.Large, ground = groundOfGroups) {
    SheetBar(stringResource(R.string.settings), trailing = { BarWord(stringResource(R.string.done), onClose) })
    Column(
      Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState()).navigationBarsPadding(),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
    ) {
      Spacer(Modifier.size(WSTokens.Space.xs))
      // A notice of normal or high priority, above the account, until it is closed.
      for (notice in notices.cards) {
        org.wikisubmission.android.features.notices.NoticeCard(
          notice,
          followed,
          close = if (notice.dismissible) ({ app.notices.close(notice) }) else null,
          modifier = Modifier.padding(horizontal = WSTokens.Space.md),
        )
      }
      AccountSections(followed)
      // Notices holds What's New's newest editions too, so it stands while either is there and
      // counts the edition not yet seen with the notices.
      if (notices.notices.isNotEmpty() || app.whatsNew.recent(editions).isNotEmpty()) {
        val unseen = notices.unseen + if (app.whatsNew.pending(editions) == null) 0 else 1
        GroupedSection(
          rows =
            listOf({
              GroupedRow(
                stringResource(R.string.notices),
                R.drawable.megaphone_glyph,
                badge = if (unseen > 0) ({ org.wikisubmission.android.features.notices.CountBadge(unseen) }) else null,
              ) { noticesOpen = true }
            }),
        )
      }
      CitySection()
      NotificationsSection()
      AIConsentSection()
      OfflineSection()
      GroupedSection(
        header = stringResource(R.string.about),
        rows =
          listOf(
            { GroupedRow(stringResource(R.string.version), R.drawable.info_glyph, value = version) },
            { GroupedRow(stringResource(R.string.contact), R.drawable.mail_glyph, leaves = true) { context.open(supportLetter(context)) } },
            { GroupedRow(stringResource(R.string.privacy_policy), R.drawable.privacy_glyph, leaves = true) { context.open(Uri.parse("$site/legal/privacy")) } },
            { GroupedRow(stringResource(R.string.terms), R.drawable.terms_glyph, leaves = true) { context.open(Uri.parse("$site/legal/terms")) } },
            { GroupedRow(stringResource(R.string.visit_site), R.drawable.website_glyph, leaves = true) { context.open(Uri.parse(site)) } },
          ),
      )
      GroupedSection(
        header = stringResource(R.string.support_us),
        rows =
          listOf(
            { GroupedRow(stringResource(R.string.share_app), R.drawable.share, marked = false) { context.shareApp(site) } },
            // The app's page in Google Play, with its reviews; the Play app where the phone has it.
            { GroupedRow(stringResource(R.string.write_review), R.drawable.star_glyph, leaves = true) { context.writeReview() } },
            { GroupedRow(stringResource(R.string.donate), R.drawable.favorite_outline, leaves = true) { context.open(Uri.parse("$site/donate")) } },
          ),
      )
      if (user != null) {
        GroupedSection(rows = listOf({ GroupedRow(stringResource(R.string.sign_out), R.drawable.sign_out_glyph, tone = WSTokens.Color.danger) { confirmsSignOut = true } }))
      }
      GroupedSection(
        rows =
          listOfNotNull(
            { GroupedRow(stringResource(R.string.reset_app), R.drawable.reset_glyph, tone = WSTokens.Color.danger) { confirmsReset = true } },
            if (user != null) ({ GroupedRow(stringResource(R.string.delete_account), R.drawable.delete_account_glyph, tone = WSTokens.Color.danger) { if (!deleting) confirmsDelete = true } }) else null,
          ),
      )
      Spacer(Modifier.size(WSTokens.Space.lg))
    }
  }
  if (noticesOpen) org.wikisubmission.android.features.notices.NoticesSheet(followed, onClose = { noticesOpen = false })
  if (confirmsReset) {
    AlertDialog(
      onDismissRequest = { confirmsReset = false },
      title = { Text(stringResource(R.string.reset_app_question)) },
      text = { Text(stringResource(R.string.reset_app_explained)) },
      confirmButton = {
        TextButton(onClick = {
          confirmsReset = false
          onReset()
        }) { Text(stringResource(R.string.reset), color = WSTokens.Color.danger.color) }
      },
      dismissButton = { TextButton(onClick = { confirmsReset = false }) { Text(stringResource(R.string.cancel)) } },
    )
  }
  if (confirmsSignOut) {
    Confirm(R.string.sign_out_question, R.string.sign_out_explained, R.string.sign_out, onDismiss = { confirmsSignOut = false }) {
      scope.launch { account.signOut() }
    }
  }
  if (confirmsDelete) {
    Confirm(R.string.delete_account_question, R.string.delete_account_explained, R.string.delete_account, onDismiss = { confirmsDelete = false }) {
      deleting = true
      scope.launch {
        try {
          account.deleteAccount()
          onReset()
        } catch (refused: AccountDeletionRefused) {
          deleteError = refused.message
        } catch (failed: IOException) {
          deleteError = tryAgain
        }
        deleting = false
      }
    }
  }
  deleteError?.let { message ->
    AlertDialog(
      onDismissRequest = { deleteError = null },
      title = { Text(stringResource(R.string.account_not_deleted)) },
      text = { Text(message) },
      confirmButton = { TextButton(onClick = { deleteError = null }) { Text(stringResource(R.string.ok)) } },
    )
  }
}

/** A way out asked first, as the iOS app's confirmation: what happens, then the action in the danger ink or Cancel. */
@Composable
private fun Confirm(question: Int, explained: Int, action: Int, onDismiss: () -> Unit, onConfirm: () -> Unit) {
  AlertDialog(
    onDismissRequest = onDismiss,
    title = { Text(stringResource(question)) },
    text = { Text(stringResource(explained)) },
    confirmButton = {
      TextButton(onClick = {
        onDismiss()
        onConfirm()
      }) { Text(stringResource(action), color = WSTokens.Color.danger.color) }
    },
    dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.cancel)) } },
  )
}

/** The version as the iOS app shows its own: the name, then the build in parentheses. */
internal val version: String
  get() = "${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})"

/**
 * A letter to us about the app, its version and the phone's system already in it, so help starts
 * from what is running, as the iOS app's `supportLetter`.
 */
internal fun supportLetter(context: Context): Uri {
  val subject = Uri.encode(context.getString(R.string.help_with_app))
  val body = Uri.encode("\n\n${context.getString(R.string.version)} $version, Android ${Build.VERSION.RELEASE}")
  return Uri.parse("mailto:${org.wikisubmission.android.backend.AppConfig.contactEmail}?subject=$subject&body=$body")
}

/** The app's listing in Google Play, where a review is written: the Play app's, else the web's. */
internal fun Context.writeReview() {
  val market = Uri.parse("market://details?id=$packageName")
  try {
    startActivity(Intent(Intent.ACTION_VIEW, market).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  } catch (none: ActivityNotFoundException) {
    open(Uri.parse("https://play.google.com/store/apps/details?id=$packageName"))
  }
}

/** An address in whatever the phone opens it with; nothing happens where nothing can. */
internal fun Context.open(uri: Uri) {
  try {
    startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  } catch (none: ActivityNotFoundException) {
    // No app takes this kind of address; the row stays where it was.
  }
}

/**
 * The app shared as the site with its tagline, where the iOS app shares its App Store page: the
 * site leads to every app there is.
 */
internal fun Context.shareApp(site: String) {
  val text = "WikiSubmission: ${getString(R.string.tagline)} $site"
  val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, "WikiSubmission").putExtra(Intent.EXTRA_TEXT, text)
  startActivity(Intent.createChooser(send, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}

