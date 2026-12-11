package org.wikisubmission.android.design

import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.produceState
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request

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
 * is one download. Small pictures only: it is decoded whole.
 */
@Composable
fun rememberRemoteImage(url: String?): State<Remote> =
  produceState(url?.let(held::get)?.let(Remote::Loaded) ?: if (url == null) Remote.Failed else Remote.Loading, url) {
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

private const val HELD = 16
