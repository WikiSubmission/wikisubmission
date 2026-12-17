package org.wikisubmission.android.design

import android.graphics.Bitmap
import android.graphics.Rect
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.wikisubmission.tokens.WSTokens

/**
 * How light a picture is where words stand on it, and the shade that keeps white words legible
 * there, as the iOS app's `PictureLight` and the site's `picture-light.ts`: the mean relative
 * luminance of a band, weighed as WCAG weighs the channels; the shade over it enough to bring white
 * words to 4.5:1, held between a floor, so every card in a set reads alike, and a ceiling, so the
 * picture still shows.
 */
object PictureLight {
  /** The share of a card's height each band covers: from its top, the name; from its foot, the pills. */
  private const val BAND = 0.3f
  private const val FLOOR = 0.2
  private const val CEILING = 0.6

  /** The shade at each end of a card: over the head where the name stands and the foot where the pills do. */
  data class Shade(val head: Float, val foot: Float)

  /** The shade before a picture is measured, or where it cannot be. */
  val unmeasured = Shade(0.45f, 0.35f)

  /** A picture as a card crops it: its address, and the card's width over its height. */
  private data class Crop(val url: String, val aspect: Float)

  private val measured = ConcurrentHashMap<Crop, Shade>()

  fun known(url: String, aspect: Float): Shade? = measured[Crop(url, aspect)]

  /** A card's width over its height, to the nearest quarter, so a window drawn wider measures its pictures again at a few shapes rather than at every point. */
  fun aspect(width: Int, height: Int): Float =
    if (width <= 0 || height <= 0) WSTokens.Aspect.gallery else max(0.25f, (width.toFloat() / height * 4).roundToInt() / 4f)

  /** How dark the shade over a band of this light is: a night sky takes the floor, a noon sky the most. */
  fun shade(light: Double): Double {
    if (!light.isFinite() || light <= 0) return FLOOR
    return min(CEILING, max(FLOOR, 1 - (1.05 / 4.5 - 0.05) / light))
  }

  /** The shade for the picture at `url`, measured off the main thread as a card of `aspect` (width over height) crops it about its middle. */
  suspend fun measure(image: ImageBitmap, url: String, aspect: Float): Shade? {
    val crop = Crop(url, aspect)
    measured[crop]?.let { return it }
    val lights = withContext(Dispatchers.Default) { runCatching { bands(image.asAndroidBitmap(), aspect) }.getOrNull() } ?: return null
    return Shade(shade(lights.first).toFloat(), shade(lights.second).toFloat()).also { measured[crop] = it }
  }

  /** The light of the head and foot bands of a picture as a card of `aspect` crops it. */
  private fun bands(picture: Bitmap, aspect: Float): Pair<Double, Double>? {
    val width = picture.width.toFloat()
    val height = picture.height.toFloat()
    if (width <= 0 || height <= 0 || aspect <= 0) return null
    var left = 0f
    var top = 0f
    var w = width
    var h = height
    if (width / height > aspect) {
      w = height * aspect
      left = (width - w) / 2
    } else {
      h = width / aspect
      top = (height - h) / 2
    }
    val source = if (picture.config == Bitmap.Config.HARDWARE) picture.copy(Bitmap.Config.ARGB_8888, false) else picture
    fun light(from: Float): Double {
      val rect = Rect(left.roundToInt(), (top + from * h).roundToInt(), (left + w).roundToInt(), (top + (from + BAND) * h).roundToInt())
      val part = Bitmap.createBitmap(source, rect.left, rect.top, max(1, rect.width()), max(1, rect.height()))
      val small = Bitmap.createScaledBitmap(part, 24, 6, true)
      var sum = 0.0
      for (y in 0 until small.height) {
        for (x in 0 until small.width) {
          val p = small.getPixel(x, y)
          sum += 0.2126 * linear((p shr 16) and 0xFF) + 0.7152 * linear((p shr 8) and 0xFF) + 0.0722 * linear(p and 0xFF)
        }
      }
      return sum / (small.width * small.height)
    }
    return light(0f) to light(1 - BAND)
  }

  private fun linear(channel: Int): Double {
    val v = channel / 255.0
    return if (v <= 0.04045) v / 12.92 else ((v + 0.055) / 1.055).pow(2.4)
  }
}
