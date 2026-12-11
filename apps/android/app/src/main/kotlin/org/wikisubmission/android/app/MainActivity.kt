package org.wikisubmission.android.app

import android.content.Intent
import android.net.Uri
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

/** The links opened from outside, each handed to the screens once, across a turn of the screen. */
class Links : ViewModel() {
  private val opened = Channel<Route>(Channel.BUFFERED)
  val routes = opened.receiveAsFlow()

  fun open(route: Route) {
    opened.trySend(route)
  }
}

/** The app's one activity: the rooms in Compose, and the way in for a link to the site. */
class MainActivity : ComponentActivity() {
  private val links: Links by viewModels()

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    // A screen turned is the same launch: its link was opened the first time.
    if (savedInstanceState == null) open(intent)
    val app = application as WikiSubmissionApp
    setContent { WSTheme { AppRoot(app, links.routes) } }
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
    Route.of(link, siteHost = runCatching { URI(AppConfig.siteUrl).host }.getOrNull())?.let(links::open)
  }
}
