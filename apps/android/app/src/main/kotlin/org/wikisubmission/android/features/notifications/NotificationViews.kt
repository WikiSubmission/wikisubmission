package org.wikisubmission.android.features.notifications

import android.media.MediaPlayer
import android.media.Ringtone
import android.media.RingtoneManager
import androidx.compose.foundation.layout.Spacer
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.saveable.rememberSaveable
import org.wikisubmission.android.design.BarWord
import org.wikisubmission.android.design.ChoiceRow
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.groundOfGroups
import android.Manifest
import android.content.Intent
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.app.WikiSubmissionApp
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.GroupedRow
import org.wikisubmission.android.design.GroupedSection
import org.wikisubmission.android.design.MenuChoice
import org.wikisubmission.android.design.Popover
import org.wikisubmission.android.design.PopoverWidth
import org.wikisubmission.android.design.PrimaryAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.SwitchRow
import org.wikisubmission.android.design.entering
import org.wikisubmission.android.features.account.LocalAccount
import org.wikisubmission.android.features.practices.LocalCity
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

@Composable
internal fun rememberNotifications(): Notifications = (LocalContext.current.applicationContext as WikiSubmissionApp).notifications

/**
 * The way to ask Android: the system's question where it may still be asked, and the app's own
 * notification settings once it was refused, as iOS sends the person to Settings.
 */
@Composable
private fun rememberAsk(notifications: Notifications, after: (Boolean) -> Unit = {}): () -> Unit {
  val context = LocalContext.current
  val asking = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
    notifications.answered(granted)
    after(granted)
  }
  return {
    if (Build.VERSION.SDK_INT >= 33 && !notifications.refused) {
      asking.launch(Manifest.permission.POST_NOTIFICATIONS)
    } else {
      context.startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName))
    }
  }
}

/**
 * What reaches this phone, as the iOS app's `NotificationsSection` and the site's Notifications
 * page set it: Prayer times with how long before, Fasting, the Daily verse, Announcements, and for
 * an account its Contributions, each a switch kept with the account or the device; until Android
 * allows them, the section is the way to allow them alone. Then, apart, Pause all notifications,
 * which stops everything at once, the switches resting while it is on. The sound every
 * notification plays and, for an account, the same kinds by email are a page away each.
 */
@Composable
fun NotificationsSection() {
  val notifications = rememberNotifications()
  val account = LocalAccount.current
  val user by account.user.collectAsStateWithLifecycle()
  val allowed by notifications.allowed.collectAsStateWithLifecycle()
  val choices by notifications.choices.collectAsStateWithLifecycle()
  val paused by notifications.paused.collectAsStateWithLifecycle()
  val streams by notifications.streams.collectAsStateWithLifecycle()
  val lead by notifications.lead.collectAsStateWithLifecycle()
  val sound by notifications.sound.collectAsStateWithLifecycle()
  val scope = rememberCoroutineScope()
  var soundOpen by rememberSaveable { mutableStateOf(false) }
  var emailsOpen by rememberSaveable { mutableStateOf(false) }
  var emails by remember { mutableStateOf(emptyMap<String, Boolean>()) }
  LaunchedEffect(user?.id, emailsOpen) { if (user != null && !emailsOpen) emails = notifications.readEmails() ?: emails }
  if (soundOpen) SoundSheet(sound, onClose = { soundOpen = false }) { scope.launch { notifications.setSound(it) } }
  if (emailsOpen) EmailsSheet(emails, paused, onClose = { emailsOpen = false }) { emails = it }
  // An account's emails, a page away, with how many are on, as Sound says what it is set to.
  val emailsRow: @Composable () -> Unit = {
    val on = Notifications.emailsOn(emails)
    GroupedRow(stringResource(R.string.emails), R.drawable.mail_glyph, value = if (on == 0) stringResource(R.string.off) else stringResource(R.string.emails_on, on)) { emailsOpen = true }
  }
  val ask = rememberAsk(notifications)
  // Back from the system's settings, what Android allows is read again.
  LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { notifications.refreshStatus() }
  LaunchedEffect(user?.id) { notifications.readAccount() }

  if (!allowed) {
    Column(Modifier.padding(horizontal = WSTokens.Space.md), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      RoleText(stringResource(R.string.notifications), WSTokens.Role.subhead, Modifier.padding(horizontal = WSTokens.Space.md).semantics { heading() }, tone = WSTokens.Color.ink3)
      EmptyState(stringResource(R.string.notifications_off)) {
        GlassAction(stringResource(R.string.allow_notifications), R.drawable.bell_glyph, onClick = ask)
      }
    }
    // Email needs no permission from Android, so it stays in reach while notifications are off.
    if (user != null) GroupedSection(rows = listOf(emailsRow))
    return
  }

  fun group(g: NotifyGroup): @Composable () -> Unit = {
    SwitchRow(stringResource(g.title), choices[g] ?: true, glyph = g.glyph, enabled = !paused) {
      val next = choices + (g to !(choices[g] ?: true))
      scope.launch { notifications.choose(next, setOf(g)) }
    }
  }
  fun stream(key: String, title: Int, glyph: Int): @Composable () -> Unit = {
    val on = streams[key] ?: notifications.stream(key)
    SwitchRow(stringResource(title), on, glyph = glyph, enabled = !paused) { scope.launch { notifications.setStream(key, !on) } }
  }
  GroupedSection(
    header = stringResource(R.string.notifications),
    rows =
      listOfNotNull(
        group(NotifyGroup.Prayer),
        if (choices[NotifyGroup.Prayer] != false) ({ RemindMe(lead, enabled = !paused) { scope.launch { notifications.setLead(it) } } }) else null,
        group(NotifyGroup.Fasting),
        stream(Notifications.DAILY_VERSE, R.string.daily_verse, R.drawable.book_outline),
        group(NotifyGroup.Announcements),
        // News of the account's own edit access, which a guest never has.
        if (user != null) stream(Notifications.CONTRIBUTIONS, R.string.notify_contributions, R.drawable.edit_glyph) else null,
        {
          val title = Notifications.SOUNDS.firstOrNull { it.id == sound }?.title ?: R.string.sound_default
          GroupedRow(stringResource(R.string.sound), R.drawable.speaker_glyph, value = stringResource(title)) { soundOpen = true }
        },
        if (user != null) emailsRow else null,
      ),
  )
  GroupedSection(
    footer = stringResource(if (user != null) R.string.pause_all_account else R.string.pause_all_guest),
    rows = listOf({ SwitchRow(stringResource(R.string.pause_all), paused, tone = WSTokens.Color.danger) { scope.launch { notifications.setPaused(!paused) } } }),
  )
}

/** How long before a prayer its notification comes, the leads in a menu beneath the row. */
@Composable
private fun RemindMe(lead: Int, enabled: Boolean, choose: (Int) -> Unit) {
  var open by remember { mutableStateOf(false) }
  val words = @Composable { minutes: Int -> if (minutes == 0) stringResource(R.string.at_the_time) else stringResource(R.string.minutes_before, minutes) }
  Box {
    GroupedRow(stringResource(R.string.remind_me), R.drawable.clock_glyph, value = words(lead), onClick = if (enabled) ({ open = true }) else null)
    Popover(open, onClose = { open = false }, width = PopoverWidth, trailing = true) {
      Column(Modifier.padding(vertical = WSTokens.Space.xs)) {
        for (minutes in Notifications.LEADS) {
          MenuChoice(words(minutes), null, minutes == lead, {
            open = false
            if (minutes != lead) choose(minutes)
          })
        }
      }
    }
  }
}

/**
 * The onboarding's step for notifications, as the iOS app's `NotificationsStep`: what can come,
 * each group a switch, on unless turned off, then the one ask. Where Android already allows them
 * it says so and keeps the switches; where the app was refused, it says where to turn them on.
 */
@Composable
fun NotificationsStep(done: () -> Unit) {
  val notifications = rememberNotifications()
  val account = LocalAccount.current
  val place by LocalCity.current.place.collectAsStateWithLifecycle()
  val allowed by notifications.allowed.collectAsStateWithLifecycle()
  val scope = rememberCoroutineScope()
  var choices by remember { mutableStateOf(notifications.choices.value) }
  // The switches as they stood when the step opened: the account's own when signed in.
  var opening by remember { mutableStateOf(notifications.choices.value) }
  var working by remember { mutableStateOf(false) }
  var appeared by remember { mutableStateOf(false) }
  val off = !allowed && notifications.refused
  LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { notifications.refreshStatus() }
  LaunchedEffect(Unit) {
    appeared = true
    if (account.user.value != null) {
      notifications.readAccount()
      choices = notifications.choices.value
      opening = choices
    }
  }

  /** Signed in, only what changed here; a guest's device has none of its choices yet. */
  fun changed(): Set<NotifyGroup> = if (account.user.value != null) NotifyGroup.welcomed.filter { choices[it] != opening[it] }.toSet() else NotifyGroup.welcomed.toSet()

  val ask =
    rememberAsk(notifications) {
      working = false
      done()
    }
  val needsCity = !off && place == null && NotifyGroup.welcomed.any { it.needsCity && choices[it] == true }

  Column(Modifier.widthIn(max = WSTokens.Screen.sheet).fillMaxSize().padding(horizontal = WSTokens.Space.xl)) {
    Column(
      Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(top = WSTokens.Space.xl, bottom = WSTokens.Space.md),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
    ) {
      Column(Modifier.entering(appeared, 400), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
        RoleText(stringResource(R.string.notifications), WSTokens.Role.display, Modifier.semantics { heading() })
        RoleText(
          stringResource(if (allowed) R.string.notify_step_on else if (off) R.string.notify_step_off else R.string.notify_step_lead),
          WSTokens.Role.lead,
          tone = WSTokens.Color.ink2,
        )
      }
      // The groups as the welcome sets its rooms: each glyph bare on the page, its words beside it, and its switch.
      Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
        if (!off) {
          NotifyGroup.welcomed.forEachIndexed { index, group ->
            val on = choices[group] ?: true
            Row(
              Modifier.fillMaxWidth()
                .toggleable(value = on, role = Role.Switch, onValueChange = { choices = choices + (group to it) })
                .heightIn(min = WSTokens.Space.hit)
                .entering(appeared, 900 + index * 220),
              horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
              verticalAlignment = Alignment.CenterVertically,
            ) {
              Box(Modifier.size(WSTokens.Space.xl), contentAlignment = Alignment.Center) {
                Icon(painterResource(group.glyph), contentDescription = null, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink1.color)
              }
              Column(Modifier.weight(1f)) {
                RoleText(stringResource(group.title), WSTokens.Role.label)
                RoleText(stringResource(group.detail), WSTokens.Role.subhead, tone = WSTokens.Color.ink2)
              }
              Switch(
                checked = on,
                onCheckedChange = null,
                colors =
                  SwitchDefaults.colors(
                    checkedTrackColor = WSTokens.Color.accent.color,
                    checkedBorderColor = WSTokens.Color.accent.color,
                    uncheckedTrackColor = WSTokens.Color.fill.color,
                    uncheckedBorderColor = WSTokens.Color.fill.color,
                  ),
              )
            }
          }
        }
      }
      if (needsCity) RoleText(stringResource(R.string.notify_step_city), WSTokens.Role.caption, tone = WSTokens.Color.ink3)
    }
    Column(
      Modifier.fillMaxWidth().padding(vertical = WSTokens.Space.md).entering(appeared, 900 + (NotifyGroup.welcomed.size + 1) * 220),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    ) {
      when {
        allowed ->
          PrimaryAction(stringResource(R.string.continue_on), onClick = {
            working = true
            scope.launch {
              notifications.choose(choices, changed())
              working = false
              done()
            }
          }, busy = working)
        off -> {
          PrimaryAction(stringResource(R.string.continue_on), onClick = done)
          GlassAction(stringResource(R.string.open_settings), null, onClick = ask, Modifier.fillMaxWidth(), large = true)
        }
        else -> {
          PrimaryAction(stringResource(R.string.turn_on_notifications), onClick = {
            working = true
            scope.launch {
              notifications.choose(choices, changed())
              ask()
            }
          }, busy = working, enabled = choices.values.any { it })
          GlassAction(stringResource(R.string.not_now), null, onClick = done, Modifier.fillMaxWidth(), large = true, enabled = !working)
        }
      }
    }
  }
}

/**
 * The sound every notification plays, as the iPhone app's list and Android's own ringtone picker:
 * the phone's own, then the app's, the one chosen checked. Choosing one plays it, so it is heard
 * before it is kept.
 */
@Composable
private fun SoundSheet(sound: String?, onClose: () -> Unit, choose: (String?) -> Unit) {
  val context = LocalContext.current
  var chosen by remember { mutableStateOf(sound) }
  var player by remember { mutableStateOf<MediaPlayer?>(null) }
  var ringtone by remember { mutableStateOf<Ringtone?>(null) }
  DisposableEffect(Unit) {
    onDispose {
      player?.release()
      ringtone?.stop()
    }
  }
  fun play(id: String?) {
    player?.release()
    player = null
    ringtone?.stop()
    val raw = Notifications.SOUNDS.firstOrNull { it.id == id }?.raw
    if (raw == null) {
      ringtone = RingtoneManager.getRingtone(context, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION))?.also { it.play() }
    } else {
      player = MediaPlayer.create(context, raw)?.also { it.start() }
    }
  }
  fun row(id: String?, title: Int): @Composable () -> Unit = {
    ChoiceRow(stringResource(title), chosen == id, onClick = {
      play(id)
      if (chosen != id) {
        chosen = id
        choose(id)
      }
    })
  }
  Sheet(onDismiss = onClose, detents = Detents.Large, ground = groundOfGroups) {
    SheetBar(stringResource(R.string.sound), trailing = { BarWord(stringResource(R.string.done), onClose) })
    Spacer(Modifier.size(WSTokens.Space.sm))
    GroupedSection(
      footer = stringResource(R.string.sound_footer),
      rows = listOf(row(null, R.string.sound_default)) + Notifications.SOUNDS.map { row(it.id, it.title) },
    )
  }
}

/**
 * What an account takes by email, as the notifications list them and the site's Your emails offers
 * them: each kind a switch with its glyph, kept in `preferences` under `email.` keys, read as the
 * page opens and written at once; a kind never chosen takes its default. A switch whose write
 * failed goes back, and says so.
 */
@Composable
private fun EmailsSheet(chosen: Map<String, Boolean>, paused: Boolean, onClose: () -> Unit, changed: (Map<String, Boolean>) -> Unit) {
  val notifications = rememberNotifications()
  val account = LocalAccount.current
  val profile by account.profile.collectAsStateWithLifecycle()
  val user by account.user.collectAsStateWithLifecycle()
  val scope = rememberCoroutineScope()
  var held by remember { mutableStateOf(chosen) }
  var notSaved by remember { mutableStateOf(false) }
  LaunchedEffect(Unit) { notifications.readEmails()?.let { held = it; changed(it) } }
  val address = profile?.email ?: user?.email
  Sheet(onDismiss = onClose, detents = Detents.Large, ground = groundOfGroups) {
    SheetBar(stringResource(R.string.emails), trailing = { BarWord(stringResource(R.string.done), onClose) })
    Spacer(Modifier.size(WSTokens.Space.sm))
    GroupedSection(
      footer = address?.takeIf { it.isNotBlank() }?.let { stringResource(R.string.emails_address, it) },
      rows =
        Notifications.EMAILS.map { kind ->
          {
            val on = held[kind.key] ?: kind.on
            SwitchRow(stringResource(kind.title), on, glyph = kind.glyph, enabled = !paused) {
              val was = held
              held = held + (kind.key to !on)
              changed(held)
              scope.launch {
                if (!notifications.setEmail(kind.key, !on)) {
                  held = was
                  changed(was)
                  notSaved = true
                }
              }
            }
          }
        },
    )
  }
  if (notSaved) {
    AlertDialog(
      onDismissRequest = { notSaved = false },
      title = { Text(stringResource(R.string.not_saved_short)) },
      confirmButton = { TextButton(onClick = { notSaved = false }) { Text(stringResource(R.string.ok)) } },
    )
  }
}
