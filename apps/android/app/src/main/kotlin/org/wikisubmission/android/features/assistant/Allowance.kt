package org.wikisubmission.android.features.assistant

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import java.io.IOException
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.Rest
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * What SubmissionAI allows today, as the iOS app's `AllowanceStore.Allowance`: messages and deeper
 * answers, how many are used, and when the day turns.
 */
data class Allowance(val messages: Int, val deeper: Int, val messagesUsed: Int, val deeperUsed: Int, val resetsAt: Instant?) {
  val messagesLeft: Int get() = maxOf(0, messages - messagesUsed)

  /** Deeper answers left, never more than the messages left, since each is a message too. */
  val deeperLeft: Int get() = minOf(messagesLeft, maxOf(0, deeper - deeperUsed))

  /** How much of the day's messages is left, 0 to 1. */
  val share: Double get() = if (messages > 0) messagesLeft.toDouble() / messages else 0.0

  /** How near the limit is, by what is left: ample, running low, nearly out. */
  val level: Level get() = if (messagesLeft == 0 || share < 0.2) Level.Low else if (share < 0.5) Level.Half else Level.Ample

  /** How near the limit is, each with its own tone in the chat's bar, so the glyph draws the eye as the day runs down. */
  enum class Level(val tone: Tone, val heard: Int) {
    Ample(WSTokens.Color.success, R.string.usage_plenty),
    Half(WSTokens.Color.warning, R.string.usage_running_low),
    Low(WSTokens.Color.danger, R.string.usage_nearly_out),
  }

  companion object {
    fun of(json: JsonObject): Allowance? {
      fun int(name: String) = (json[name] as? JsonPrimitive)?.intOrNull
      return Allowance(
        int("messages") ?: return null,
        int("deeper") ?: 0,
        int("messagesUsed") ?: 0,
        int("deeperUsed") ?: 0,
        (json["resetsAt"] as? JsonPrimitive)?.contentOrNull?.let { runCatching { Instant.parse(it) }.getOrNull() },
      )
    }
  }
}

/**
 * The day's allowance, as the iOS app's `AllowanceStore`: an account's read from the database
 * (`my_ai_allowance`), a guest's from the ai service, which alone sees the address it is counted
 * by. Shared by the chat's bar, which shows how near the limit is, and the Usage sheet.
 */
class AllowanceStore(private val client: AssistantClient, private val signed: suspend () -> Rest?) {
  private val held = MutableStateFlow<Allowance?>(null)
  val allowance: StateFlow<Allowance?> = held
  private val missed = MutableStateFlow(false)
  val failed: StateFlow<Boolean> = missed

  /** Whose allowance was read last, so a guest's is never shown as an account's, or the reverse. */
  @Volatile var signedIn = false
    private set

  suspend fun load(signedIn: Boolean) {
    missed.value = false
    if (signedIn != this.signedIn) held.value = null
    this.signedIn = signedIn
    try {
      val read =
        if (signedIn) {
          val rest = signed() ?: throw IOException("signed out")
          Allowance.of(rest.value("my_ai_allowance", buildJsonObject {}).jsonObject) ?: throw IOException("no allowance")
        } else {
          client.guestAllowance()
        }
      if (signedIn == this.signedIn) held.value = read
    } catch (failed: Exception) {
      if (failed is kotlinx.coroutines.CancellationException) throw failed
      if (signedIn == this.signedIn) missed.value = true
    }
  }

  fun reset() {
    held.value = null
    missed.value = false
  }

  companion object {
    /**
     * "in 3h 12m, 5 PM", as the dashboard says it (`reset-time.ts`); under an hour, the minutes
     * alone; the time as every time is said (`Clock`).
     */
    fun describe(at: Instant, now: Instant = Instant.now(), zone: ZoneId = ZoneId.systemDefault(), words: Words): String {
      val seconds = Duration.between(now, at).seconds
      val hours = seconds / 3600
      val minutes = seconds % 3600 / 60
      val whenSaid =
        when {
          seconds <= 0 -> words.now
          seconds < 60 -> words.underMinute
          hours == 0L -> words.minutes(minutes.toInt())
          else -> words.hours(hours.toInt(), minutes.toInt())
        }
      return "$whenSaid, ${org.wikisubmission.android.features.practices.Clock.time(at, zone)}"
    }
  }

  /** How `describe` says how long is left, in the app's words. */
  class Words(val now: String, val underMinute: String, val minutes: (Int) -> String, val hours: (Int, Int) -> String)
}

/** The words `AllowanceStore.describe` says a reset in. */
@Composable
fun resetWords(): AllowanceStore.Words {
  val now = stringResource(R.string.resets_now)
  val under = stringResource(R.string.resets_under_minute)
  val context = androidx.compose.ui.platform.LocalContext.current
  return AllowanceStore.Words(now, under, { context.getString(R.string.resets_in_minutes, it) }, { h, m -> context.getString(R.string.resets_in_hours, h, m) })
}

/**
 * The allowance as cards, as the iOS app's `AllowanceCards`: messages left and, for an account,
 * deeper answers left, each the figure large, its name, the meter of what is left, and the day's
 * whole. A guest is never given a deeper answer, so theirs is not shown.
 */
@Composable
fun AllowanceCards(allowance: Allowance, signedIn: Boolean) {
  Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    Tile(stringResource(R.string.messages_left), allowance.messagesLeft, allowance.messages, WSTokens.Color.tileIndigo, Modifier.weight(1f))
    if (signedIn && allowance.deeper > 0) {
      Tile(stringResource(R.string.deeper_left), allowance.deeperLeft, allowance.deeper, WSTokens.Color.tilePlum, Modifier.weight(1f))
    }
  }
}

@Composable
private fun Tile(name: String, value: Int, max: Int, tone: Tone, modifier: Modifier) {
  val whole = stringResource(R.string.of_today, max)
  val heard = stringResource(R.string.allowance_heard, name, value, max)
  Column(
    modifier.clip(RoundedCornerShape(WSTokens.Radius.card)).background(tone.color).padding(WSTokens.Space.md).clearAndSetSemantics { contentDescription = heard },
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      RoleText("$value", WSTokens.Role.numeral, tone = WSTokens.Color.accentInk, features = TABULAR)
      RoleText(name, WSTokens.Role.subhead, tone = WSTokens.Color.accentInk, maxLines = 2)
      val filled = if (max > 0) minOf(value, max).toFloat() / max else 0f
      Box(Modifier.fillMaxWidth().height(WSTokens.Space.xs).clip(CircleShape).background(WSTokens.Color.accentInk.color.copy(alpha = 0.2f))) {
        Box(Modifier.fillMaxHeight().fillMaxWidth(filled).clip(CircleShape).background(WSTokens.Color.accentInk.color))
      }
    }
    RoleText(whole, WSTokens.Role.labelSm, Modifier.fillMaxWidth(), tone = WSTokens.Color.accentInk, align = TextAlign.End)
  }
}

/**
 * The allowance from the chat's bar, in a sheet, as the iOS app's `UsageSheet`: the same cards,
 * when the day turns, and a line on what a limit means. A guest is offered the way in beneath
 * that line (`signIn`), as History offers it under its own: the glass action in the accent.
 */
@Composable
fun UsageSheet(store: AllowanceStore, signedIn: Boolean, signIn: () -> Unit, onClose: () -> Unit) {
  val allowance by store.allowance.collectAsStateWithLifecycle()
  val failed by store.failed.collectAsStateWithLifecycle()
  val scope = rememberCoroutineScope()
  val words = resetWords()
  LaunchedEffect(signedIn) { store.load(signedIn) }
  Sheet(onDismiss = onClose, detents = Detents.MediumLarge) {
    Column(Modifier.fillMaxSize()) {
      SheetBar(stringResource(R.string.usage), leading = { BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose) })
      Column(
        Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.md),
        verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
      ) {
        val day = allowance
        when {
          day != null && store.signedIn == signedIn -> {
            AllowanceCards(day, signedIn)
            day.resetsAt?.let { RoleText(stringResource(R.string.resets_at, AllowanceStore.describe(it, words = words)), WSTokens.Role.subhead, tone = WSTokens.Color.ink2) }
            RoleText(stringResource(if (signedIn) R.string.usage_account else R.string.usage_guest), WSTokens.Role.caption, tone = WSTokens.Color.ink3)
            if (!signedIn) GlassAction(stringResource(R.string.sign_in), null, signIn, tone = WSTokens.Color.accent)
          }
          failed ->
            EmptyState(stringResource(R.string.usage_failed)) {
              GlassAction(stringResource(R.string.try_again), null, { scope.launch { store.load(signedIn) } })
            }
          else -> Box(Modifier.fillMaxWidth().padding(top = WSTokens.Space.xl), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        }
      }
    }
  }
}
