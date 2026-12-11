package org.wikisubmission.android.features.onboarding

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.features.account.CommunityStep
import org.wikisubmission.android.features.account.LocalAccount
import org.wikisubmission.android.features.account.Religion
import org.wikisubmission.android.features.account.ReligionStep
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * What stands over the rooms after a sign-in, as the iOS app's `GateView` does for a sign-in made
 * from Settings: the account's stages alone. An account that has not given its religion is asked
 * for it, and one that gives Submitter is then asked for its community. Between stages the words
 * fade out and the next fade in. Back passes over the stage in view, as Not now and Skip do.
 * Raised only while `Account.arriving` holds; `finish` is called once the last stage is done.
 */
@Composable
fun Gate(finish: () -> Unit) {
  val account = LocalAccount.current
  val profile by account.profile.collectAsStateWithLifecycle()
  var shown by rememberSaveable { mutableStateOf(Stage.Religion) }

  fun go(after: Stage, gave: Religion? = null) {
    when (after) {
      // Giving Submitter asks for a community, at once, since a sign-in from Settings has its
      // city already where it will have one.
      Stage.Religion -> if (gave == Religion.Submitter && profile?.communityId == null) shown = Stage.Community else finish()
      Stage.Community -> finish()
    }
  }

  BackHandler { go(shown) }

  Box(Modifier.fillMaxSize().background(WSTokens.Color.page.color).windowInsetsPadding(WindowInsets.safeDrawing), contentAlignment = Alignment.TopCenter) {
    AnimatedContent(
      shown,
      transitionSpec = {
        val curve = WSTokens.Motion.Curve.settle
        fadeIn(tween(WSTokens.Motion.Duration.form, WSTokens.Motion.Duration.form, curve)) togetherWith fadeOut(tween(WSTokens.Motion.Duration.form, easing = curve))
      },
      contentAlignment = Alignment.TopCenter,
      label = "stage",
    ) { stage ->
      when (stage) {
        Stage.Religion -> ReligionStep(profile) { go(Stage.Religion, it) }
        Stage.Community -> CommunityStep(profile) { go(Stage.Community) }
      }
    }
  }
}

private enum class Stage { Religion, Community }
