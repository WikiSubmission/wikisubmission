package org.wikisubmission.android.design

import kotlin.math.hypot
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.draw.drawBehind
import android.content.res.AssetManager
import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * The painted covers (docs/Design/COVERS.md), the web's own files in `packages/ui/assets/covers`,
 * bundled as the app's assets as the iOS app bundles them. Each is decoded at about the size it
 * is shown at, away from the main thread, and kept, so a shelf of 114 stays light.
 */
object Covers {
  private val kept = LruCache<String, ImageBitmap>(KEPT)

  private fun file(visual: String) = "cover-$visual-1200x1600.webp"

  fun cached(visual: String, pixels: Int): ImageBitmap? = kept.get("$visual-$pixels")

  /** The cover for a visual, such as `sura-2`, at least `pixels` on its long side, or null where none is bundled. */
  suspend fun image(assets: AssetManager, visual: String, pixels: Int): ImageBitmap? {
    val key = "$visual-$pixels"
    cached(visual, pixels)?.let { return it }
    val image =
      withContext(Dispatchers.IO) {
        runCatching {
          val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
          assets.open(file(visual)).use { BitmapFactory.decodeStream(it, null, bounds) }
          var sample = 1
          while (maxOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= pixels) sample *= 2
          val options = BitmapFactory.Options().apply { inSampleSize = sample }
          assets.open(file(visual)).use { BitmapFactory.decodeStream(it, null, options) }?.asImageBitmap()
        }.getOrNull()
      }
    if (image != null) kept.put(key, image)
    return image
  }

  private var bundled: Set<String>? = null

  /** Whether a cover is bundled for a visual; the bundle is listed once and kept. */
  fun has(assets: AssetManager, visual: String): Boolean =
    (bundled ?: runCatching { assets.list("").orEmpty().toSet() }.getOrDefault(emptySet()).also { bundled = it }).contains(file(visual))

  /** How many decoded covers are kept at once: a shelf's worth of thumbs and the cards. */
  private const val KEPT = 160
}

/** A cover as it loads: null until it has, or where none is bundled. */
@Composable
fun rememberCover(visual: String, pixels: Int): ImageBitmap? {
  val assets = LocalContext.current.assets
  // Draw a returning shelf with its paintings on the first frame. A recycled slot must never
  // show the previous painting while the next one loads.
  return key(visual, pixels) {
    val cached = remember { Covers.cached(visual, pixels) }
    cached ?: produceState<ImageBitmap?>(null) { value = Covers.image(assets, visual, pixels) }.value
  }
}

/**
 * A cover at a row's size, as the iOS app's `CoverThumb`: the painting cropped to its middle in a
 * square a hit wide at the control radius, inside its rim; with `aspect`, upright in its own shape
 * at `size` wide, as an appendix's card carries it. The plain fill and nothing on it until it
 * loads. The row names it, so it says nothing to a screen reader. On the book's shelves its
 * `number` stands over the lower end corner on a shade, which comes in with the painting, never
 * before it: over the empty fill the shade read as a shadow on the square.
 */
@Composable
fun CoverThumb(visual: String, modifier: Modifier = Modifier, size: Dp = WSTokens.Space.hit, aspect: Float = 1f, number: Int? = null) {
  val shape = RoundedCornerShape(WSTokens.Radius.control)
  val assets = LocalContext.current.assets
  // Three times its long side, for the sharpest screen.
  val image = rememberCover(visual, (THUMB_PIXELS / minOf(aspect, 1f) * (size / WSTokens.Space.hit)).toInt())
  val shown = image != null || !remember(visual) { Covers.has(assets, visual) }
  Box(
    modifier.size(size, size / aspect)
      .clip(shape)
      .background(WSTokens.Color.fill.color)
      .border(WSTokens.hairline, WSTokens.Color.cardEdge.color, shape),
  ) {
    if (image != null) Image(image, contentDescription = null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
    if (number != null && shown) {
      // The site's `.artwork-number`: the figure over the lower corner, on a shade of that corner
      // alone, so the painting reads whole and the figure reads on a light one.
      Box(
        Modifier.fillMaxSize().drawBehind {
          drawRect(
            Brush.radialGradient(
              0f to Color.Black.copy(alpha = 0.78f),
              0.38f to Color.Black.copy(alpha = 0.45f),
              0.68f to Color.Transparent,
              center = Offset(this.size.width, this.size.height),
              radius = hypot(this.size.width, this.size.height),
            ),
          )
        },
      )
      RoleText(
        number.toString(),
        WSTokens.Role.label,
        Modifier.align(Alignment.BottomEnd).padding(horizontal = WSTokens.Space.xs).padding(bottom = WSTokens.Space.xs / 2),
        tone = WSTokens.Color.accentInk,
        weight = FontWeight.Bold,
        features = TABULAR,
        maxLines = 1,
      )
    }
  }
}

private const val THUMB_PIXELS = 160
