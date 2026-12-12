package org.wikisubmission.android.features.assistant

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withLink
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import org.wikisubmission.android.R
import org.wikisubmission.android.app.LocalStore
import org.wikisubmission.android.app.WikiSubmissionApp
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.design.Backdrop
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.Drawing
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.GroupedRow
import org.wikisubmission.android.design.GroupedSection
import org.wikisubmission.android.design.PrimaryAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.entering
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * Whether SubmissionAI may be used on this phone, as the iOS app's `AIConsent`: empty until the
 * person chooses, then allowed or declined. Every request to the AI service asks it first
 * (`AssistantClient`), and Reset clears it, so the choice is asked again.
 */
class AIConsent(private val store: LocalStore) {
  private val state = MutableStateFlow((store.record(KEY) as? JsonPrimitive)?.contentOrNull.orEmpty())

  /** "", "allowed" or "declined", as the iOS app keeps it. */
  val permission: StateFlow<String> = state

  val allowed: Boolean get() = state.value == ALLOWED

  fun choose(allow: Boolean) {
    val value = if (allow) ALLOWED else DECLINED
    store.keep(KEY, JsonPrimitive(value))
    state.value = value
  }

  /** As on a fresh install: the choice is asked again. */
  fun reset() {
    store.forget(KEY)
    state.value = ""
  }

  companion object {
    const val KEY = "ai_permission"
    const val ALLOWED = "allowed"
    const val DECLINED = "declined"
  }
}

/** The app's consent, for a screen that reads or asks it. */
@Composable
internal fun rememberAIConsent(): AIConsent = (LocalContext.current.applicationContext as WikiSubmissionApp).aiConsent

/**
 * The same choice at the first launch and when it is revisited from Settings or the chat, as the
 * iOS app's `AIConsentSheet`: the stage on the backdrop, the whole screen, with no handle, since
 * the choice at its foot is how it closes. `held` keeps it up until a choice is made, as it stands
 * when the app asks it of its own accord.
 */
@Composable
fun AIConsentSheet(onClose: () -> Unit, held: Boolean = false) {
  Sheet(onDismiss = onClose, detents = Detents.Large, handle = false, held = held) {
    BoxWithConstraints(Modifier.fillMaxWidth().weight(1f)) {
      Backdrop(Drawing.Flourish, Modifier.fillMaxWidth().fillMaxHeight(0.6f), prominence = 1.3f)
      Box(Modifier.fillMaxWidth().navigationBarsPadding(), contentAlignment = Alignment.TopCenter) { AIConsentStep(done = onClose) }
    }
  }
}

private data class Point(@DrawableRes val glyph: Int, val title: Int, val detail: Int)

/** What it does, then how it keeps a person's privacy, each said briefly. */
private val points =
  listOf(
    Point(R.drawable.sparkle_glyph, R.string.ai_point_answers, R.string.ai_point_answers_detail),
    Point(R.drawable.person, R.string.ai_point_private, R.string.ai_point_private_detail),
    Point(R.drawable.lock_glyph, R.string.ai_point_training, R.string.ai_point_training_detail),
  )

/**
 * SubmissionAI's stage, as the iOS app's `AIConsentStep`: the name and a line that says what
 * turning it on gives, then what it does and how it keeps a person's privacy, a glyph bare beside
 * each, entering one after another; at the foot, the choice and the line that names who processes
 * what is sent, with the privacy policy.
 */
@Composable
fun AIConsentStep(done: () -> Unit) {
  val consent = rememberAIConsent()
  var appeared by remember { mutableStateOf(false) }
  LaunchedEffect(Unit) { appeared = true }
  val policy = stringResource(R.string.privacy_policy)
  val accent = WSTokens.Color.accent.color
  val disclosure =
    buildAnnotatedString {
      append(stringResource(R.string.ai_disclosure))
      append(" ")
      withLink(LinkAnnotation.Url("${AppConfig.siteUrl.trimEnd('/')}/legal/privacy", TextLinkStyles(SpanStyle(color = accent)))) { append(policy) }
    }
  Column(Modifier.widthIn(max = WSTokens.Screen.sheet).fillMaxHeight().padding(horizontal = WSTokens.Space.xl)) {
    Column(
      Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(top = WSTokens.Space.xl, bottom = WSTokens.Space.md),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
    ) {
      Column(Modifier.entering(appeared, 400), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
        RoleText(stringResource(R.string.submission_ai), WSTokens.Role.display, Modifier.semantics { heading() })
        RoleText(stringResource(R.string.ai_turn_on_lead), WSTokens.Role.lead, tone = WSTokens.Color.ink2)
      }
      Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
        points.forEachIndexed { index, point ->
          val title = stringResource(point.title)
          val detail = stringResource(point.detail)
          Row(
            Modifier.fillMaxWidth().heightIn(min = WSTokens.Space.hit).entering(appeared, 900 + index * 220).clearAndSetSemantics { contentDescription = "$title, $detail" },
            horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
          ) {
            Box(Modifier.size(WSTokens.Space.xl), contentAlignment = Alignment.TopCenter) {
              Icon(painterResource(point.glyph), contentDescription = null, Modifier.size(WSTokens.Icon.lg), tint = WSTokens.Color.ink1.color)
            }
            Column(Modifier.weight(1f)) {
              RoleText(title, WSTokens.Role.label)
              RoleText(detail, WSTokens.Role.subhead, tone = WSTokens.Color.ink2)
            }
          }
        }
      }
    }
    Column(
      Modifier.padding(vertical = WSTokens.Space.md).entering(appeared, 900 + points.size * 220),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
      horizontalAlignment = Alignment.CenterHorizontally,
    ) {
      PrimaryAction(stringResource(R.string.enable_ai), onClick = {
        consent.choose(true)
        done()
      })
      GlassAction(stringResource(R.string.not_now), glyph = null, onClick = {
        consent.choose(false)
        done()
      }, Modifier.fillMaxWidth(), large = true)
      RoleText(disclosure, WSTokens.Role.caption, tone = WSTokens.Color.ink3, align = TextAlign.Center)
    }
  }
}

/**
 * SubmissionAI in Settings, as the iOS app's `AIConsentSettings`: Turn on SubmissionAI, which
 * opens the same stage as the first launch, or while it is on, Turn off SubmissionAI, asked first.
 */
@Composable
fun AIConsentSection() {
  val consent = rememberAIConsent()
  val permission by consent.permission.collectAsStateWithLifecycle()
  var turningOn by rememberSaveable { mutableStateOf(false) }
  var confirmsOff by rememberSaveable { mutableStateOf(false) }
  val on = permission == AIConsent.ALLOWED
  GroupedSection(
    header = stringResource(R.string.submission_ai),
    rows =
      listOf(
        if (on) ({ GroupedRow(stringResource(R.string.ai_turn_off), tone = WSTokens.Color.danger) { confirmsOff = true } })
        else ({ GroupedRow(stringResource(R.string.ai_turn_on), R.drawable.sparkle_glyph, marked = false) { turningOn = true } }),
      ),
  )
  if (turningOn) AIConsentSheet(onClose = { turningOn = false })
  if (confirmsOff) {
    AlertDialog(
      onDismissRequest = { confirmsOff = false },
      title = { Text(stringResource(R.string.ai_turn_off_question)) },
      text = { Text(stringResource(R.string.ai_turn_off_explained)) },
      confirmButton = {
        TextButton(onClick = {
          confirmsOff = false
          consent.choose(false)
        }) { Text(stringResource(R.string.turn_off), color = WSTokens.Color.danger.color) }
      },
      dismissButton = { TextButton(onClick = { confirmsOff = false }) { Text(stringResource(R.string.cancel)) } },
    )
  }
}
