package org.wikisubmission.android.features.onboarding

import org.wikisubmission.android.features.practices.LocalPlaces
import org.wikisubmission.android.features.assistant.AIConsentStep
import org.wikisubmission.android.features.notifications.NotificationsStep

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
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
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.wikisubmission.android.design.motionReduced
import org.wikisubmission.android.features.account.Account
import org.wikisubmission.android.features.account.CommunityStep
import org.wikisubmission.android.features.account.LocalAccount
import org.wikisubmission.android.features.account.Religion
import org.wikisubmission.android.features.account.ReligionStep
import org.wikisubmission.android.features.practices.LocalCity
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * What stands before the app, as the iOS app's `GateView`: the onboarding, a sequence of stages.
 * On a first launch it sets the phone up, whoever is holding it: the welcome (a sign-in or a
 * guest), then for an account that has not given its religion the question; then the city, the
 * community for a Submitter who gave it (after the city, as on iOS), notifications, SubmissionAI's
 * consent, and Ready, a
 * summary every path ends on. A sign-in made later, from Settings, puts in the account's stages alone. Between
 * stages the words fade out and each scene of the one backdrop gives way to the next
 * (`OnboardingBackdrop`); the welcome takes the passage once on the way in. Back passes over the stage in view, as Not now
 * and Skip do, except on the welcome, which is the way in. `finish` is called once the last
 * stage is done.
 *
 * Left out until their features come: the earlier app's step and the arrival
 * (`docs/Features/android-app.md`).
 */
@Composable
fun Gate(firstRun: Boolean, finish: () -> Unit) {
  val account = LocalAccount.current
  val city = LocalCity.current
  val places = LocalPlaces.current
  val profile by account.profile.collectAsStateWithLifecycle()
  val user by account.user.collectAsStateWithLifecycle()
  val scope = rememberCoroutineScope()
  var shown by rememberSaveable { mutableStateOf<Stage?>(null) }
  var moving by remember { mutableStateOf(false) }
  val still = motionReduced()
  // A later sign-in starts inside the passage; a gate brought back stands where it was.
  val journey = remember { Journey(shown?.scene ?: if (firstRun && account.user.value == null) Scene.Entrance else Scene.Passage) }
  // Whether a Submitter is asked for a community: given here, and not yet chosen.
  var asksCommunity by rememberSaveable { mutableStateOf(false) }

  /** The phone's own stages, on a first launch: the city where it is to be asked (`City.asked`), then notifications. A later sign-in goes into the app. */
  fun setup(): Stage? = if (!firstRun) null else if (city.asked(places.allowed)) Stage.City else Stage.Notifications

  /** The words fade while the next stage is worked out; none left, the gate is done. */
  fun move(next: suspend () -> Stage?) {
    if (moving) return
    moving = true
    shown = null
    val throughDoor = journey.to == Scene.Entrance && !still
    scope.launch {
      val words = launch { delay(WSTokens.Motion.Duration.form + if (throughDoor) PASSAGE_PAUSE else 0L) }
      if (throughDoor) launch { journey.advance(Scene.Passage) }
      val stage = next()
      if (stage != null) {
        // The passage is seen before the next view; elsewhere the view changes as the words fade.
        if (throughDoor) words.join() else journey.settle()
        scope.launch { journey.advance(stage.scene) }
      }
      words.join()
      moving = false
      if (stage != null) shown = stage else finish()
    }
  }

  fun go(after: Stage, gave: Religion? = null) {
    when (after) {
      Stage.Welcome -> move { afterWelcome(account, ::setup) }
      Stage.Religion -> {
        asksCommunity = gave == Religion.Submitter && profile?.communityId == null
        move { setup() ?: if (asksCommunity) Stage.Community else null }
      }
      Stage.City -> move { if (asksCommunity) Stage.Community else Stage.Notifications }
      Stage.Community -> {
        asksCommunity = false
        move { if (firstRun) Stage.Notifications else null }
      }
      Stage.Notifications -> move { Stage.AI }
      Stage.AI -> move { Stage.Ready }
      Stage.Ready -> move { null }
    }
  }

  // The first stage: the welcome on a first launch with no one signed in; else the account's stages.
  LaunchedEffect(Unit) {
    if (shown != null || moving) return@LaunchedEffect
    if (firstRun && account.user.value == null) shown = Stage.Welcome else move { afterWelcome(account, ::setup) }
  }
  // A sign-in from the welcome: what follows a sign-in comes in next, once the browser has gone.
  LaunchedEffect(user) {
    if (user == null || shown != Stage.Welcome) return@LaunchedEffect
    delay(WSTokens.Motion.Duration.form.toLong())
    if (shown == Stage.Welcome) go(Stage.Welcome)
  }

  BackHandler(enabled = shown != null && shown != Stage.Welcome) { shown?.let { go(it) } }

  Box(Modifier.fillMaxSize().background(WSTokens.Color.page.color), contentAlignment = Alignment.TopCenter) {
    OnboardingBackdrop(journey, crossing = moving, Modifier.fillMaxWidth().fillMaxHeight(0.6f))
    AnimatedContent(
      shown,
      Modifier.windowInsetsPadding(WindowInsets.safeDrawing),
      transitionSpec = {
        val curve = WSTokens.Motion.Curve.settle
        fadeIn(tween(WSTokens.Motion.Duration.form, easing = curve)) togetherWith fadeOut(tween(WSTokens.Motion.Duration.form, easing = curve))
      },
      contentAlignment = Alignment.TopCenter,
      label = "stage",
    ) { stage ->
      when (stage) {
        Stage.Welcome -> Welcome { go(Stage.Welcome) }
        Stage.Religion -> ReligionStep(profile) { go(Stage.Religion, it) }
        Stage.Community -> CommunityStep(profile) { go(Stage.Community) }
        Stage.City -> CityStep { go(Stage.City) }
        Stage.Notifications -> NotificationsStep { go(Stage.Notifications) }
        Stage.AI -> AIConsentStep { go(Stage.AI) }
        Stage.Ready -> ReadyStep { go(Stage.Ready) }
        null -> Box(Modifier.fillMaxSize())
      }
    }
  }
}

/**
 * After the welcome, by a sign-in or as a guest: for an account, the religion when it has not
 * given one, else the phone's own stages. The profile is waited for a few seconds, as on iOS; one
 * not in by then asks nothing, so an account yet to give a religion is asked from Settings.
 */
private suspend fun afterWelcome(account: Account, setup: () -> Stage?): Stage? {
  if (account.user.value == null) return setup()
  var waited = 0
  while (account.profile.value == null && waited < PROFILE_WAIT) {
    delay(STEP)
    waited += STEP.toInt()
  }
  val profile = account.profile.value ?: return setup()
  return if (profile.religion == null) Stage.Religion else setup()
}

private enum class Stage(val scene: Scene) {
  Welcome(Scene.Entrance),
  Religion(Scene.Gallery),
  Community(Scene.Town),
  City(Scene.Horizon),
  Notifications(Scene.Signals),
  AI(Scene.Folds),
  // Ready ends in the room of tall panes the account's steps stand in.
  Ready(Scene.Gallery),
}

/** Time to see the passage after going through the door, in milliseconds. */
private const val PASSAGE_PAUSE = 240L

private const val PROFILE_WAIT = 4_000
private const val STEP = 100L
