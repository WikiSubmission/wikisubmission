package org.wikisubmission.android.design

import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.produceState
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.wikisubmission.tokens.WSTokens

/** A picture at an address: still coming, there, or failed, as the iOS app's `RemoteImage` phases. */
sealed interface Remote {
  data object Loading : Remote

  data class Loaded(val image: ImageBitmap) : Remote

  data object Failed : Remote
}

private val http = OkHttpClient()
private val held = LruCache<String, ImageBitmap>(HELD)

/**
 * The picture at `url`, fetched once and held for the rest of the run, so an avatar in every bar
 * is one download. Small pictures only: it is decoded whole. Another address is another picture,
 * loading from its start, never the last one's left standing in its place.
 */
@Composable
fun rememberRemoteImage(url: String?): State<Remote> =
  key(url) {
    produceState(url?.let(held::get)?.let(Remote::Loaded) ?: if (url == null) Remote.Failed else Remote.Loading) {
      if (url == null || value is Remote.Loaded) return@produceState
      value =
        withContext(Dispatchers.IO) {
          runCatching {
            http.newCall(Request.Builder().url(url).build()).execute().use { response ->
              if (!response.isSuccessful) return@use null
              BitmapFactory.decodeStream(response.body.byteStream())?.asImageBitmap()
            }
          }.getOrNull()
        }?.also { held.put(url, it) }?.let(Remote::Loaded) ?: Remote.Failed
    }
  }

/** How far a picture, and the words and shade over it, have come in: none while it loads, then all, at once where it was held. */
@Composable
fun arrival(picture: Remote): Float {
  val shown by animateFloatAsState(if (picture == Remote.Loading) 0f else 1f, tween(WSTokens.Motion.Duration.settle), label = "arrival")
  return shown
}

private const val HELD = 16
