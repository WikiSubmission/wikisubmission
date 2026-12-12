package org.wikisubmission.android.app

import android.content.Intent
import android.content.res.Configuration
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import org.wikisubmission.android.features.player.VideoPicture
import org.wikisubmission.android.features.player.pictureVideo
import android.net.Uri
import androidx.browser.customtabs.CustomTabsIntent
import kotlinx.coroutines.launch
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.lifecycle.ViewModel
import java.net.URI
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.receiveAsFlow
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.design.WSTheme
import org.wikisubmission.android.features.notifications.MessagingService
import org.wikisubmission.android.features.notices.OpenedNotification

/** The links opened from outside, each handed to the screens once, across a turn of the screen. */
class Links : ViewModel() {
  private val opened = Channel<Route>(Channel.BUFFERED)
  val routes = opened.receiveAsFlow()

  /** An announcement tapped, which opens in its own sheet rather than on a screen. */
  val announced = kotlinx.coroutines.flow.MutableStateFlow<OpenedNotification?>(null)

  fun open(route: Route) {
    opened.trySend(route)
  }
}

/**
 * The app's one activity: the rooms in Compose, and the way in for a link to the site. A turn of
 * the screen and picture in picture keep it as it is (the manifest's `configChanges`), so a video
 * playing keeps its picture and full screen opens on the phone turned.
 */
class MainActivity : ComponentActivity() {
  private val links: Links by viewModels()

  /** Whether the app stands as a video's picture in picture, where only the picture shows. */
  private var picture by mutableStateOf(false)

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    // A screen turned is the same launch: its link was opened the first time.
    if (savedInstanceState == null) open(intent)
    val app = application as WikiSubmissionApp
    setContent {
      WSTheme {
        AppRoot(app, links.routes, links.announced)
        if (picture) Box(Modifier.fillMaxSize().background(Color.Black)) { VideoPicture(app.player, Modifier.fillMaxSize()) }
      }
    }
  }

  // A video playing goes on in picture in picture as the app is left, as on iOS.
  override fun onUserLeaveHint() {
    super.onUserLeaveHint()
    pictureVideo((application as WikiSubmissionApp).player)
  }

  override fun onPictureInPictureModeChanged(isInPictureInPictureMode: Boolean, newConfig: Configuration) {
    super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
    picture = isInPictureInPictureMode
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    open(intent)
  }

  /**
   * Opens the place a link names. Every path the manifest claims is one the router reads, so a
   * link that names no screen only brings the app to the front where the reader left it.
   */
  private fun open(intent: Intent?) {
    // A notification tapped: its path on the site, opened where the app has a screen for it and
    // in the browser where it has none, as the iOS app's router does.
    if (intent?.action == MessagingService.OPEN) {
      // An announcement's words are the point, so it opens in full over the app, as on iOS.
      val stream = intent.getStringExtra(MessagingService.STREAM)
      val title = intent.getStringExtra(MessagingService.TITLE)
      if (stream in OpenedNotification.STREAMS && title != null) {
        links.announced.value =
          OpenedNotification(title, intent.getStringExtra(MessagingService.BODY).orEmpty(), intent.getStringExtra(MessagingService.PATH), intent.getStringExtra(MessagingService.ACTION))
        return
      }
      val path = intent.getStringExtra(MessagingService.PATH) ?: return
      val link = runCatching { URI(AppConfig.siteUrl + path) }.getOrNull() ?: return
      val route = Route.of(link, siteHost = runCatching { URI(AppConfig.siteUrl).host }.getOrNull())
      if (route != null) links.open(route) else onSite(Uri.parse(link.toString()))
      return
    }
    if (intent?.action != Intent.ACTION_VIEW) return
    // A sign-in back from the browser: its code, or the provider's refusal, handed to the account.
    val data = intent.data
    if (data?.scheme == "org.wikisubmission" && data.host == "auth-callback") {
      val app = application as WikiSubmissionApp
      val query = data.queryParameterNames.associateWith { data.getQueryParameter(it).orEmpty() }
      // Auth puts a refusal in the fragment when the flow ends before a code.
      val fragment = data.fragment?.split('&')?.mapNotNull { part -> part.split('=', limit = 2).takeIf { it.size == 2 }?.let { it[0] to Uri.decode(it[1]) } }.orEmpty().toMap()
      app.scope.launch { app.account.complete(fragment + query) }
      return
    }
    val link = intent.dataString?.let { runCatching { URI(it) }.getOrNull() } ?: return
    val route = Route.of(link, siteHost = runCatching { URI(AppConfig.siteUrl).host }.getOrNull())
    // A claimed address with no screen here (a place looked up on Practices, `?q=Cairo`) opens on
    // the site, as the iOS app's association leaves it to; a filter cannot exclude a query.
    if (route != null) links.open(route) else onSite(Uri.parse(link.toString()))
  }

  /**
   * The site's page in a Custom Tab, which stays in the browser: a plain view of an address the
   * app claims would be handed straight back to it.
   */
  private fun onSite(uri: Uri) {
    runCatching { CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(this, uri) }
  }
}
