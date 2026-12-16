package org.wikisubmission.android.features.onboarding

import org.wikisubmission.android.features.notifications.NotifyGroup
import android.icu.text.ListFormatter
import org.wikisubmission.android.features.assistant.AIConsent
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.R
import org.wikisubmission.android.app.WikiSubmissionApp
import org.wikisubmission.android.design.PrimaryAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.entering
import org.wikisubmission.android.features.account.LocalAccount
import org.wikisubmission.android.features.account.Religion
import org.wikisubmission.android.features.practices.LocalCity
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * The onboarding's last stage on a first launch, the same for every path, as the iOS app's
 * `ReadyStep`: what the phone is now set up with, a row each (who is signed in or that they came
 * as a guest, their religion, the city, the notifications, SubmissionAI, and the bookmarks when there are some), then
 * Continue into the app. What was left for later says so, and Settings changes any of it.
 */
@Composable
fun ReadyStep(done: () -> Unit) {
  val account = LocalAccount.current
  val app = LocalContext.current.applicationContext as WikiSubmissionApp
  val user by account.user.collectAsStateWithLifecycle()
  val profile by account.profile.collectAsStateWithLifecycle()
  val place by LocalCity.current.place.collectAsStateWithLifecycle()
  val bookmarks by app.bookmarks.list.collectAsStateWithLifecycle()
  val ai by app.aiConsent.permission.collectAsStateWithLifecycle()
  val allowed by app.notifications.allowed.collectAsStateWithLifecycle()
  val choices by app.notifications.choices.collectAsStateWithLifecycle()
  val paused by app.notifications.paused.collectAsStateWithLifecycle()
  var appeared by remember { mutableStateOf(false) }
  LaunchedEffect(Unit) { appeared = true }

  val rows = buildList {
    if (user != null) {
      add(Line(stringResource(R.string.account), profile?.displayName ?: profile?.email ?: user?.email.orEmpty(), set = true))
      val religion = Religion.of(profile?.religion)
      add(Line(stringResource(R.string.religion), religion?.let { stringResource(it.label) } ?: stringResource(R.string.not_given), set = religion != null))
    } else {
      // Coming in as a guest is a choice made, not a step missed.
      add(Line(stringResource(R.string.account), stringResource(R.string.ready_guest), set = true))
    }
    add(Line(stringResource(R.string.city), place?.label ?: stringResource(R.string.not_set), set = place != null))
    // An account may come back with everything paused, which no switch here says.
    val groups = NotifyGroup.welcomed.filter { choices[it] ?: true }
    val reaches = allowed && !paused && groups.isNotEmpty()
    val names = groups.map { stringResource(it.title) }
    val detail = if (allowed && paused) stringResource(R.string.paused) else if (reaches) ListFormatter.getInstance().format(names) else stringResource(R.string.off)
    add(Line(stringResource(R.string.notifications), detail, set = reaches))
    // On or Off, plainly: what it is on for is the feature's own to say.
    val on = ai == AIConsent.ALLOWED
    add(Line(stringResource(R.string.submission_ai), stringResource(if (on) R.string.on else R.string.off), set = on))
    // Only when some came; none is nothing to report.
    if (bookmarks.isNotEmpty()) add(Line(stringResource(R.string.bookmarks), pluralStringResource(R.plurals.bookmarks_kept, bookmarks.size, bookmarks.size), set = true))
  }

  Column(Modifier.widthIn(max = WSTokens.Screen.sheet).fillMaxSize().padding(horizontal = WSTokens.Space.xl)) {
    RoleText(
      stringResource(R.string.ready),
      WSTokens.Role.display,
      Modifier.padding(top = WSTokens.Space.xl, bottom = WSTokens.Space.lg).entering(appeared, 400).semantics { heading() },
    )
    Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(vertical = WSTokens.Space.sm), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
      rows.forEachIndexed { index, row ->
        Row(
          Modifier.fillMaxWidth().entering(appeared, 900 + index * 220).clearAndSetSemantics { contentDescription = "${row.title}, ${row.detail}" },
          horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Column(Modifier.weight(1f)) {
            RoleText(row.title, WSTokens.Role.label)
            RoleText(row.detail, WSTokens.Role.subhead, tone = WSTokens.Color.ink3)
          }
          Mark(row.set)
        }
      }
    }
    PrimaryAction(stringResource(R.string.continue_on), onClick = done, Modifier.padding(vertical = WSTokens.Space.md).entering(appeared, 900 + rows.size * 220))
  }
}

private data class Line(val title: String, val detail: String, val set: Boolean)

/** Set, the filled check in the success ink; left for later, a dashed ring in the third ink. */
@Composable
private fun Mark(set: Boolean) {
  Box(Modifier.size(WSTokens.Icon.lg), contentAlignment = Alignment.Center) {
    if (set) {
      Icon(painterResource(R.drawable.done_glyph), contentDescription = null, Modifier.size(WSTokens.Icon.lg), tint = WSTokens.Color.success.color)
    } else {
      val ink = WSTokens.Color.ink3.color
      Canvas(Modifier.size(WSTokens.Icon.md)) {
        val width = WSTokens.hairline.toPx() * 3
        val dash = size.minDimension * 0.18f
        drawCircle(ink, radius = (size.minDimension - width) / 2, style = Stroke(width, pathEffect = PathEffect.dashPathEffect(floatArrayOf(dash, dash * 0.7f))))
      }
    }
  }
}
