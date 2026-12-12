package org.wikisubmission.android.features.account

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import kotlinx.serialization.json.put
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.JsonObject
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.R
import org.wikisubmission.android.design.Remote
import org.wikisubmission.android.design.rememberRemoteImage
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * The six tile tones a made picture stands on, in the order the site's `geometryFor` picks from,
 * as the iOS app's `AvatarTone`.
 */
enum class AvatarTone(val tone: Tone) {
  Indigo(WSTokens.Color.tileIndigo),
  Teal(WSTokens.Color.tileTeal),
  Sage(WSTokens.Color.tileSage),
  Amber(WSTokens.Color.tileAmber),
  Rose(WSTokens.Color.tileRose),
  Plum(WSTokens.Color.tilePlum);

  companion object {
    /**
     * The tone a name picks, as the site and the iOS app pick it (FNV-1a over the name's UTF-16
     * units, then the hash's second byte), so a person's monogram is the same color everywhere.
     */
    fun picked(by: String): AvatarTone {
      var hash = FNV_OFFSET
      for (unit in by) {
        hash = hash xor unit.code.toUInt()
        hash *= FNV_PRIME
      }
      return entries[((hash shr BYTE) % entries.size.toUInt()).toInt()]
    }

    private const val FNV_OFFSET = 2_166_136_261u
    private const val FNV_PRIME = 16_777_619u
    private const val BYTE = 8
  }
}

/**
 * The name a monogram is read from, as the iOS app's: the profile's, else an email; and its first
 * letter, uppercased, from the first word that has one. Empty where there is none.
 */
fun monogramName(profile: Profile?, email: String?): String? =
  listOfNotNull(profile?.displayName, profile?.email, email).map(String::trim).firstOrNull(String::isNotEmpty)

fun monogram(name: String?): String =
  name.orEmpty().split(Regex("\\s+")).firstNotNullOfOrNull { word -> word.firstOrNull(Char::isLetterOrDigit) }?.uppercase().orEmpty()

/**
 * The person's picture, round, as the iOS app's `Avatar`: the one they chose, else the provider's,
 * on a plain fill while it loads; where there is none, or it failed, their first initial in white
 * on the tone their name picks, under a soft sheen; with no letter, the person glyph. `ringed`
 * sets it off a page with a hairline; a bar's stands without one.
 */
@Composable
fun Avatar(size: Dp, ringed: Boolean = true) {
  val account = LocalAccount.current
  val profile by account.profile.collectAsStateWithLifecycle()
  val user by account.user.collectAsStateWithLifecycle()
  val name = monogramName(profile, user?.email)
  val picture by rememberRemoteImage(account.pictureUrl(profile))
  Box(
    Modifier.size(size)
      .clip(CircleShape)
      .then(if (ringed) Modifier.border(WSTokens.hairline, WSTokens.Color.hairline1.color, CircleShape) else Modifier)
      .clearAndSetSemantics {},
    contentAlignment = Alignment.Center,
  ) {
    when (val shown = picture) {
      is Remote.Loaded -> Image(shown.image, contentDescription = null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
      Remote.Loading -> Box(Modifier.fillMaxSize().background(WSTokens.Color.fill2.color))
      Remote.Failed -> AvatarArt(AvatarTone.picked(name.orEmpty()), monogram(name), size)
    }
  }
}

/**
 * A made picture, as the site's `.avatar` and the iOS app's `AvatarArt` draw one: the tile tone, a
 * sheen falling at CSS's 160 degrees, the letters in white (one, or the first and last, smaller);
 * with no letter, the person glyph.
 */
@Composable
fun AvatarArt(tone: AvatarTone, letters: String, size: Dp) {
  val ink = WSTokens.Color.accentInk.color
  val fill = tone.tone.color
  Box(
    Modifier.size(size).drawBehind {
      drawRect(fill)
      drawRect(Brush.linearGradient(0f to ink.copy(alpha = SHEEN), SHEEN_ENDS to ink.copy(alpha = 0f), start = Offset(this.size.width * SHEEN_FROM_X, this.size.height * SHEEN_FROM_Y), end = Offset(this.size.width * SHEEN_TO_X, this.size.height * SHEEN_TO_Y)))
    },
    contentAlignment = Alignment.Center,
  ) {
    if (letters.isEmpty()) {
      Icon(painterResource(R.drawable.person), contentDescription = null, Modifier.size(size * GLYPH), tint = ink)
    } else {
      val sp = with(LocalDensity.current) { (size * letterShare(letters)).toSp() }
      Text(letters, color = ink, fontSize = sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
    }
  }
}

/** How much of the picture's side the letters stand at: two stand smaller, as on iOS. */
private fun letterShare(letters: String) = if (letters.length > 1) LETTERS else LETTER

/** Whether the made picture takes the name's first letter or its first and last. */
enum class AvatarLetters(val key: String) {
  One("one"),
  Two("two"),
}

/** `profiles.avatar_style`: what a made picture was made from; a value not known reads as the default. */
data class AvatarStyle(val tone: AvatarTone, val letters: AvatarLetters) {
  fun json(): JsonObject = buildJsonObject {
    put("tone", tone.name.lowercase())
    put("letters", letters.key)
  }

  companion object {
    fun from(row: JsonObject): AvatarStyle {
      fun text(name: String) = runCatching { row[name]?.jsonPrimitive?.contentOrNull }.getOrNull()
      return AvatarStyle(
        AvatarTone.entries.firstOrNull { it.name.equals(text("tone"), ignoreCase = true) } ?: AvatarTone.Indigo,
        AvatarLetters.entries.firstOrNull { it.key == text("letters") } ?: AvatarLetters.One,
      )
    }
  }
}

/** The two kinds of file the app puts in `avatars`: a photo as JPEG, a made picture as PNG. */
enum class AvatarFile(val ext: String, val contentType: String) {
  Jpeg("jpg", "image/jpeg"),
  Png("png", "image/png"),
}

/** The first letter of each word of the name that has one, uppercased. */
fun initials(name: String?): List<String> =
  name.orEmpty().split(Regex("\\s+")).mapNotNull { word -> word.firstOrNull(Char::isLetterOrDigit)?.uppercase() }

/** The letters a choice takes from the name: the first word's, or the first and last words'. */
fun monogram(name: String?, letters: AvatarLetters): String {
  val all = initials(name)
  val first = all.firstOrNull() ?: return ""
  return if (letters == AvatarLetters.Two && all.size > 1) first + all.last() else first
}

/**
 * The made picture as a PNG at the upload's side, drawn in the light appearance's tone so the file
 * is the same whichever appearance made it, as the iOS app renders it.
 */
fun renderArt(style: AvatarStyle, letters: String, side: Int = AVATAR_SIDE): ByteArray {
  val bitmap = android.graphics.Bitmap.createBitmap(side, side, android.graphics.Bitmap.Config.ARGB_8888)
  val canvas = android.graphics.Canvas(bitmap)
  val white = android.graphics.Color.WHITE
  canvas.drawColor(style.tone.tone.light.toArgb())
  val sheen = android.graphics.Paint().apply {
    shader =
      android.graphics.LinearGradient(
        side * SHEEN_FROM_X, side * SHEEN_FROM_Y, side * SHEEN_TO_X, side * SHEEN_TO_Y,
        intArrayOf(android.graphics.Color.argb((SHEEN * 255).toInt(), 255, 255, 255), android.graphics.Color.argb(0, 255, 255, 255)),
        floatArrayOf(0f, SHEEN_ENDS),
        android.graphics.Shader.TileMode.CLAMP,
      )
  }
  canvas.drawRect(0f, 0f, side.toFloat(), side.toFloat(), sheen)
  if (letters.isNotEmpty()) {
    val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
      color = white
      textAlign = android.graphics.Paint.Align.CENTER
      textSize = side * letterShare(letters)
      typeface =
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) android.graphics.Typeface.create(android.graphics.Typeface.DEFAULT, SEMIBOLD, false)
        else android.graphics.Typeface.DEFAULT_BOLD
    }
    val middle = side / 2f - (paint.descent() + paint.ascent()) / 2f
    canvas.drawText(letters, side / 2f, middle, paint)
  }
  return java.io.ByteArrayOutputStream().use { out ->
    bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, out)
    bitmap.recycle()
    out.toByteArray()
  }
}

/** The side of every uploaded picture, in pixels, as the bucket asks. */
const val AVATAR_SIDE = 512

private const val SHEEN = 0.22f
private const val SHEEN_ENDS = 0.7f
// CSS's 160 degrees across a square, so the sheen falls where the site's does.
private const val SHEEN_FROM_X = 0.28f
private const val SHEEN_FROM_Y = -0.1f
private const val SHEEN_TO_X = 0.72f
private const val SHEEN_TO_Y = 1.1f
private const val GLYPH = 0.45f
private const val LETTER = 0.46f
private const val LETTERS = 0.4f
private const val SEMIBOLD = 600
