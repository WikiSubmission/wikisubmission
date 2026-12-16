package org.wikisubmission.android.features.onboarding

import android.content.Context
import android.provider.Settings
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.entering
import org.wikisubmission.android.features.account.SignInButtons
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * The first launch, as the iOS app's `OnboardingView`: the mark and the name, a line typed out in
 * the middle of the screen on the choice beneath it, then the ways in. Nothing is asked here and
 * the rooms are not toured; what the phone needs is set up in the stages after (`Gate`). It enters
 * in order: the title, then the line as it is typed, with the ways in as the typing begins.
 * `done` is Continue as guest; a sign-in moves the gate on by itself.
 */
@Composable
fun Welcome(done: () -> Unit) {
  val context = LocalContext.current
  val lead = stringResource(R.string.welcome_lead)
  val line = lead + " " + stringResource(R.string.welcome_rest)
  var appeared by remember { mutableStateOf(false) }
  var typed by remember { mutableIntStateOf(0) }
  val still = context.animationsOff()
  LaunchedEffect(Unit) {
    appeared = true
    if (still) {
      typed = line.length
      return@LaunchedEffect
    }
    delay(WORDS.toLong())
    for ((index, letter) in line.withIndex()) {
      typed = index + 1
      // Quicker than a hand: half the step, and a rest of three after a pause in the line.
      delay((WSTokens.Motion.Duration.type * if (letter in ",.?\n") 3.0 else 0.5).toLong())
    }
  }
  Column(Modifier.widthIn(max = WSTokens.Screen.sheet).fillMaxSize().padding(horizontal = WSTokens.Space.xl)) {
    Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(top = WSTokens.Space.xl * 2, bottom = WSTokens.Space.lg)) {
      Column(Modifier.entering(appeared, TITLE), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
        Image(painterResource(R.drawable.mark), contentDescription = null, Modifier.size(MARK))
        // One word: on the narrowest phone it runs a little into the margin rather than breaking.
        RoleText(stringResource(R.string.app_name_words), WSTokens.Role.hero, Modifier.wrapContentWidth(Alignment.Start, unbounded = true).semantics { heading() })
      }
      // The line stands in the middle of what is left, between the title and the ways in.
      Spacer(Modifier.weight(1f).size(WSTokens.Space.xl))
      RoleText(typedLine(line, typed, lead.length), WSTokens.Role.title, Modifier.semantics { contentDescription = line })
      Spacer(Modifier.weight(1f).size(WSTokens.Space.xl))
    }
    Column(
      Modifier.fillMaxWidth().padding(top = WSTokens.Space.sm, bottom = WSTokens.Space.md).entering(appeared, WORDS),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    ) {
      SignInButtons()
      GlassAction(stringResource(R.string.continue_as_guest), null, onClick = done, Modifier.fillMaxWidth(), large = true)
      RoleText(agreement(), WSTokens.Role.caption, Modifier.fillMaxWidth(), tone = WSTokens.Color.ink3, align = TextAlign.Center)
    }
  }
}

/**
 * The line laid out whole from the start, the letters not yet typed clear, so it breaks where it
 * will end and nothing moves as it is written; what leads in the first ink, its turn in the second.
 */
@Composable
private fun typedLine(line: String, shown: Int, lead: Int): AnnotatedString {
  val second = WSTokens.Color.ink2.color
  return buildAnnotatedString {
    line.forEachIndexed { index, letter ->
      val ink = if (index >= shown) Color.Transparent else if (index >= lead) second else null
      if (ink == null) append(letter) else withStyle(SpanStyle(color = ink)) { append(letter) }
    }
  }
}

/** What signing in or coming in as a guest agrees to, each document a link to the site's page. */
@Composable
private fun agreement(): AnnotatedString {
  val terms = stringResource(R.string.terms_of_service)
  val privacy = stringResource(R.string.privacy_policy_words)
  val whole = stringResource(R.string.agreement, terms, privacy)
  val site = AppConfig.siteUrl.trimEnd('/')
  val link = TextLinkStyles(SpanStyle(color = WSTokens.Color.accent.color))
  return buildAnnotatedString {
    var at = 0
    for ((words, path) in listOf(terms to "legal/terms", privacy to "legal/privacy").sortedBy { whole.indexOf(it.first) }) {
      val start = whole.indexOf(words, at).takeIf { it >= 0 } ?: continue
      append(whole.substring(at, start))
      withLink(LinkAnnotation.Url("$site/$path", link)) { append(words) }
      at = start + words.length
    }
    append(whole.substring(at))
  }
}

/** Whether the system's animations are off, as Reduce Motion is on iOS: the line then stands whole. */
internal fun Context.animationsOff(): Boolean = Settings.Global.getFloat(contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f

/** When each part enters, in milliseconds: the title once the page settles, then the typing with the ways in. */
private const val TITLE = 600
private const val WORDS = TITLE + 500

private val MARK: Dp = 72.dp // tokens-allow: the mark's size on the welcome, as the iOS app's
