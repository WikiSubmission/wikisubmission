package org.wikisubmission.android.features.player

import android.app.Activity
import android.app.PictureInPictureParams
import android.content.pm.ActivityInfo
import android.content.res.Configuration
import android.util.Rational
import android.view.TextureView
import androidx.activity.compose.LocalActivity
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.DialogWindowProvider
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.delay
import org.wikisubmission.android.R
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.tokens.LocalDarkAppearance
import org.wikisubmission.tokens.WSTokens

/**
 * A video's picture, drawn by the engine in a view of its own. The player keeps the views shown
 * in a stack, so the stage, full screen and picture in picture can stand over each other and each
 * hands the picture back as it goes (`Player.show`, `Player.hide`).
 */
@Composable
fun VideoPicture(player: Player, modifier: Modifier = Modifier) {
  AndroidView(factory = { TextureView(it).also(player::show) }, modifier, onRelease = player::hide)
}

/**
 * A Library video in Now Playing, where a song's artwork stands, as the iOS app's `VideoStage`:
 * its picture at its own shape (an old program's 4:3, a newer one's 16:9), 16:9 until the video
 * says, with the sheet's scrubber and transport driving it. A tap on the picture, the expand glyph
 * at its corner, or the phone turned on its side opens it full screen.
 */
@Composable
fun VideoStage(player: Player, onFullScreen: () -> Unit, modifier: Modifier = Modifier) {
  val aspect by player.videoAspect.collectAsStateWithLifecycle()
  // The phone turned on its side, not one already held so, as a phone's video opens full screen.
  val orientation = LocalConfiguration.current.orientation
  var held by remember { mutableIntStateOf(orientation) }
  LaunchedEffect(orientation) {
    if (orientation == Configuration.ORIENTATION_LANDSCAPE && held != Configuration.ORIENTATION_LANDSCAPE) onFullScreen()
    held = orientation
  }
  val video = stringResource(R.string.video)
  Box(
    modifier.fillMaxWidth().aspectRatio(aspect ?: WSTokens.Aspect.video).clip(RoundedCornerShape(WSTokens.Radius.card)).background(Color.Black)
      .semantics { contentDescription = video },
  ) {
    VideoPicture(player, Modifier.fillMaxSize())
    // Over the picture, so the tap reaches here rather than the picture's own view.
    Box(Modifier.fillMaxSize().clickable(onClickLabel = stringResource(R.string.full_screen), onClick = onFullScreen))
    GlassAction(null, R.drawable.expand_glyph, onFullScreen, Modifier.align(Alignment.BottomEnd).padding(WSTokens.Space.sm), description = stringResource(R.string.full_screen))
  }
}

/**
 * The video over everything, on its side, as the iOS app's `FullScreenVideo`: the picture on
 * black, and over it while they are wanted Close at the top leading corner, play and pause, and
 * the scrubber; a tap shows and hides them, and they go on their own while it plays. The screen
 * only asks to be turned on its side as it opens; once it closes it stands as the phone is held.
 */
@Composable
fun FullScreenVideo(player: Player, onClose: () -> Unit) {
  val activity = LocalActivity.current
  DisposableEffect(activity) {
    activity?.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
    onDispose { activity?.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED }
  }
  Dialog(onClose, DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
    val view = LocalView.current
    DisposableEffect(view) {
      val window = (view.parent as? DialogWindowProvider)?.window
      if (window != null) {
        WindowCompat.getInsetsController(window, view).apply {
          hide(WindowInsetsCompat.Type.systemBars())
          systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
      }
      onDispose {}
    }
    val now by player.now.collectAsStateWithLifecycle()
    val clock by player.clock.collectAsStateWithLifecycle()
    val aspect by player.videoAspect.collectAsStateWithLifecycle()
    val elapsed by smoothElapsed(clock.first, now.playing)
    var controls by remember { mutableStateOf(true) }
    LaunchedEffect(controls, now.playing) {
      if (controls && now.playing) {
        delay(CONTROLS_SHOWN)
        controls = false
      }
    }
    // Dark whatever the appearance, as a video's own screen is.
    CompositionLocalProvider(LocalDarkAppearance provides true) {
      Box(Modifier.fillMaxSize().background(Color.Black)) {
        VideoPicture(player, Modifier.fillMaxSize().wrapContentSize().aspectRatio(aspect ?: WSTokens.Aspect.video, matchHeightConstraintsFirst = true))
        Box(Modifier.fillMaxSize().clickable(onClickLabel = null) { controls = !controls })
        AnimatedVisibility(controls, Modifier.fillMaxSize(), enter = fadeIn(), exit = fadeOut()) {
          Box(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing).padding(WSTokens.Space.md)) {
            GlassAction(null, R.drawable.close, onClose, Modifier.align(Alignment.TopStart), description = stringResource(R.string.close))
            Box(Modifier.align(Alignment.Center)) { PlayPause(now.playing, now.loading, WSTokens.Space.hitLg, player::toggle, glyph = WSTokens.Space.xl) }
            Column(Modifier.align(Alignment.BottomCenter).fillMaxWidth()) { Scrubber(elapsed, clock.second, player::seek) }
          }
        }
      }
    }
  }
}

/**
 * Moves a video playing into picture in picture as the app is left, as the iOS app's player does,
 * at the video's shape within the bounds the system takes; whether it did.
 */
fun Activity.pictureVideo(player: Player): Boolean {
  val now = player.now.value
  if (now.current?.video != true || !now.playing) return false
  val aspect = (player.videoAspect.value ?: WSTokens.Aspect.video).coerceIn(MIN_ASPECT, MAX_ASPECT)
  val params = PictureInPictureParams.Builder().setAspectRatio(Rational((aspect * SCALE).toInt(), SCALE)).build()
  return runCatching { enterPictureInPictureMode(params) }.getOrDefault(false)
}

/** How long the full screen's controls stay while it plays, in milliseconds. */
private const val CONTROLS_SHOWN = 3_000L

// The system's bounds for a picture in picture's shape, and the denominator its ratio is set over.
private const val MIN_ASPECT = 1 / 2.39f
private const val MAX_ASPECT = 2.39f
private const val SCALE = 1000
