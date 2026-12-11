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
      Remote.Failed -> Monogram(monogram(name), AvatarTone.picked(name.orEmpty()), size)
    }
  }
}

/** A made picture, as the site's `.avatar` draws one: the tile tone, a sheen from the top, the letter in white. */
@Composable
private fun Monogram(letter: String, tone: AvatarTone, size: Dp) {
  val ink = WSTokens.Color.accentInk.color
  Box(
    Modifier.fillMaxSize()
      .background(tone.tone.color)
      .background(Brush.verticalGradient(0f to ink.copy(alpha = SHEEN), SHEEN_ENDS to ink.copy(alpha = 0f))),
    contentAlignment = Alignment.Center,
  ) {
    if (letter.isEmpty()) {
      Icon(painterResource(R.drawable.person), contentDescription = null, Modifier.size(size * GLYPH), tint = ink)
    } else {
      val sp = with(LocalDensity.current) { (size * LETTER).toSp() }
      Text(letter, color = ink, fontSize = sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
    }
  }
}

private const val SHEEN = 0.22f
private const val SHEEN_ENDS = 0.7f
private const val GLYPH = 0.45f
private const val LETTER = 0.46f
