// GENERATED from tokens.json. Do not edit.
package org.wikisubmission.tokens

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** A color in both appearances. `Tone.color`, beside this file, reads the one in use. */
class Tone(val light: androidx.compose.ui.graphics.Color, val dark: androidx.compose.ui.graphics.Color)

enum class Face { Voice, Interface, Instrument, Arabic, Naskh }

/**
 * A type role as the manifest sets it: size and line in scaled pixels, tracking in points at
 * 16 as the web's em is. `compact` is the role a phone takes in its place, where it has one.
 */
class TextRole(
  val face: Face,
  val size: Float,
  val lineHeight: Float,
  val weight: FontWeight,
  val tracking: Float,
  val italic: Boolean,
  val compact: TextRole? = null,
)

/** A spring as Apple names one: a perceptual duration in seconds and a bounce. */
class Spring(val duration: Float, val bounce: Float)

private fun rgba(r: Int, g: Int, b: Int, a: Float) =
  androidx.compose.ui.graphics.Color(r / 255f, g / 255f, b / 255f, a)

object WSTokens {
  object Color {
    val page = Tone(rgba(255, 255, 255, 1f), rgba(0, 0, 0, 1f))
    val band = Tone(rgba(242, 242, 247, 1f), rgba(13, 13, 15, 1f))
    val panel = Tone(rgba(255, 255, 255, 1f), rgba(28, 28, 30, 1f))
    val card = Tone(rgba(255, 255, 255, 1f), rgba(44, 44, 46, 1f))
    val cardFrost = Tone(rgba(246, 246, 250, 0.6f), rgba(46, 46, 50, 0.6f))
    val cardEdge = Tone(rgba(60, 60, 67, 0.2f), rgba(255, 255, 255, 0.13f))
    val cardRim = Tone(rgba(255, 255, 255, 1f), rgba(255, 255, 255, 0.18f))
    val cardSheen = Tone(rgba(255, 255, 255, 0.9f), rgba(255, 255, 255, 0.035f))
    val inset = Tone(rgba(242, 242, 247, 1f), rgba(44, 44, 46, 1f))
    val fill = Tone(rgba(118, 118, 128, 0.12f), rgba(118, 118, 128, 0.24f))
    val fill2 = Tone(rgba(118, 118, 128, 0.28f), rgba(118, 118, 128, 0.4f))
    val glass = Tone(rgba(255, 255, 255, 0.96f), rgba(28, 28, 30, 0.96f))
    val bar = Tone(rgba(250, 250, 252, 0.8f), rgba(28, 28, 30, 0.8f))
    val barFloat = Tone(rgba(250, 250, 252, 0.62f), rgba(44, 44, 48, 0.55f))
    val glassStroke = Tone(rgba(0, 0, 0, 0.07f), rgba(255, 255, 255, 0.1f))
    val glassLift = Tone(rgba(0, 0, 0, 0.1f), rgba(0, 0, 0, 0.55f))
    val mediaGlass = Tone(rgba(255, 255, 255, 0.16f), rgba(255, 255, 255, 0.16f))
    val mediaGlassHi = Tone(rgba(255, 255, 255, 0.55f), rgba(255, 255, 255, 0.55f))
    val mediaGlassStroke = Tone(rgba(255, 255, 255, 0.22f), rgba(255, 255, 255, 0.22f))
    val barSheen = Tone(rgba(255, 255, 255, 0.55f), rgba(255, 255, 255, 0.05f))
    val glassHighlight = Tone(rgba(255, 255, 255, 1f), rgba(255, 255, 255, 0f))
    val glassRim = Tone(rgba(255, 255, 255, 0.9f), rgba(255, 255, 255, 0.2f))
    val glassShade = Tone(rgba(0, 0, 0, 0.08f), rgba(0, 0, 0, 0.4f))
    val prominent = Tone(rgba(28, 28, 30, 0.88f), rgba(255, 255, 255, 0.86f))
    val tinted = Tone(rgba(52, 30, 118, 0.97f), rgba(112, 80, 226, 0.84f))
    val controlSheen = Tone(rgba(255, 255, 255, 0.26f), rgba(255, 255, 255, 0.34f))
    val tintedRim = Tone(rgba(255, 255, 255, 0.32f), rgba(255, 255, 255, 0.28f))
    val glassDepth = Tone(rgba(0, 0, 0, 0.18f), rgba(0, 0, 0, 0f))
    val glassLight = Tone(rgba(255, 255, 255, 0.5f), rgba(255, 255, 255, 0.16f))
    val ink1 = Tone(rgba(0, 0, 0, 1f), rgba(255, 255, 255, 1f))
    val ink2 = Tone(rgba(60, 60, 67, 1f), rgba(209, 209, 214, 1f))
    val ink3 = Tone(rgba(108, 108, 112, 1f), rgba(174, 174, 178, 1f))
    val hairline1 = Tone(rgba(60, 60, 67, 0.16f), rgba(84, 84, 88, 0.55f))
    val hairline2 = Tone(rgba(60, 60, 67, 0.29f), rgba(84, 84, 88, 0.75f))
    val scrim = Tone(rgba(0, 0, 0, 0.2f), rgba(0, 0, 0, 0.5f))
    val sheetScrim = Tone(rgba(0, 0, 0, 0.3f), rgba(0, 0, 0, 0.58f))
    val accent = Tone(rgba(52, 30, 118, 1f), rgba(154, 132, 234, 1f))
    val accentPressed = Tone(rgba(36, 20, 83, 1f), rgba(131, 110, 207, 1f))
    val accentWash = Tone(rgba(52, 30, 118, 0.07f), rgba(154, 132, 234, 0.13f))
    val accentHighlight = Tone(rgba(52, 30, 118, 0.11f), rgba(154, 132, 234, 0.28f))
    val accentOutline = Tone(rgba(52, 30, 118, 0.32f), rgba(154, 132, 234, 0.55f))
    val accentInk = Tone(rgba(255, 255, 255, 1f), rgba(255, 255, 255, 1f))
    val veilLine = Tone(rgba(52, 30, 118, 0.3f), rgba(192, 172, 255, 0.32f))
    val tileIndigo = Tone(rgba(61, 74, 158, 1f), rgba(70, 84, 176, 1f))
    val tileTeal = Tone(rgba(29, 106, 115, 1f), rgba(35, 120, 131, 1f))
    val tileSage = Tone(rgba(59, 106, 82, 1f), rgba(68, 120, 93, 1f))
    val tileAmber = Tone(rgba(143, 90, 28, 1f), rgba(160, 102, 31, 1f))
    val tileRose = Tone(rgba(150, 58, 88, 1f), rgba(168, 67, 100, 1f))
    val tilePlum = Tone(rgba(98, 53, 122, 1f), rgba(111, 61, 138, 1f))
    val danger = Tone(rgba(215, 0, 21, 1f), rgba(255, 105, 97, 1f))
    val dangerWash = Tone(rgba(215, 0, 21, 0.1f), rgba(255, 69, 58, 0.2f))
    val success = Tone(rgba(31, 122, 52, 1f), rgba(48, 209, 88, 1f))
    val successWash = Tone(rgba(31, 122, 52, 0.1f), rgba(48, 209, 88, 0.2f))
    val warning = Tone(rgba(178, 80, 0, 1f), rgba(255, 159, 10, 1f))
    val hover = Tone(rgba(60, 60, 67, 0.04f), rgba(235, 235, 245, 0.06f))
  }

  /** The Arabic scripture face's family name, which the app bundles. */
  const val quranFace = "Amiri Quran"
  /** How far over a role's size Persian and Urdu are set. */
  const val naskhScale = 1.35f

  object Role {
    val pageTitle = TextRole(Face.Interface, 40f, 44f, FontWeight.SemiBold, -0.6f, false)
    val hero = TextRole(Face.Interface, 56f, 60f, FontWeight.SemiBold, -0.6f, false, pageTitle)
    val display = TextRole(Face.Interface, 80f, 84f, FontWeight.SemiBold, -1f, false, hero)
    val title = TextRole(Face.Interface, 32f, 38f, FontWeight.SemiBold, -0.4f, false)
    val heading = TextRole(Face.Interface, 22f, 28f, FontWeight.SemiBold, -0.1f, false)
    val reading = TextRole(Face.Voice, 19f, 30f, FontWeight.Normal, 0f, false)
    val verse = TextRole(Face.Interface, 19f, 30f, FontWeight.Normal, 0f, false)
    val body = TextRole(Face.Interface, 16f, 24f, FontWeight.Normal, 0f, false)
    val lead = TextRole(Face.Interface, 18f, 28f, FontWeight.Medium, 0f, false)
    val numeral = TextRole(Face.Interface, 40f, 40f, FontWeight.Bold, -1f, false)
    val label = TextRole(Face.Interface, 16f, 20f, FontWeight.Medium, -0.1f, false)
    val labelSm = TextRole(Face.Interface, 14f, 18f, FontWeight.Medium, 0f, false)
    val subhead = TextRole(Face.Interface, 14f, 20f, FontWeight.Normal, 0f, false)
    val caption = TextRole(Face.Interface, 12f, 16f, FontWeight.Normal, 0.1f, false)
    val badge = TextRole(Face.Interface, 11f, 14f, FontWeight.Normal, 0.1f, false)
    val statement = TextRole(Face.Interface, 20f, 32f, FontWeight.Normal, -0.1f, false)
    val quote = TextRole(Face.Voice, 22f, 32f, FontWeight.Normal, -0.1f, true)
    val arabic = TextRole(Face.Arabic, 24f, 42f, FontWeight.Normal, 0f, false)
  }

  object Space {
    val xs = 6.dp
    val sm = 10.dp
    val md = 16.dp
    val lg = 28.dp
    val xl = 40.dp
    val pageMargin = 20.dp
    val deskMargin = 40.dp
    val sheetMargin = 24.dp
    val railMargin = 8.dp
    val controlX = 20.dp
    val controlXSm = 12.dp
    val controlXXs = 10.dp
    val hit = 44.dp
    val hitSm = 32.dp
    val hitXs = 26.dp
    val hitLg = 52.dp
    val row = 36.dp
  }

  object Radius {
    val control = 10.dp
    val card = 20.dp
    val sheet = 24.dp
    val pill = 999.dp
  }

  val hairline: Dp = 1.dp

  object Icon {
    val sm = 16.dp
    val md = 20.dp
    val lg = 24.dp
  }

  object Screen {
    val maxWidth = 1200.dp
    val narrow = 760.dp
    val reading = 640.dp
    val sheet = 520.dp
    val status = 420.dp
    val sidebar = 200.dp
    val wide = 1120.dp
  }

  object Breakpoint {
    val md = 768.dp
    val lg = 1024.dp
  }

  object Figure {
    val hero = 320.dp
    val section = 200.dp
    val card = 96.dp
    val pick = 84.dp
  }

  object Material {
    val blur = 20f
    val saturate = 1.8f
    val sheenDepth = 24f
    val barBlur = 28f
    val barSaturate = 2f
    val floatBlur = 24f
    val floatSaturate = 1.8f
    val floatLift = 30f
    val cardLiftY = 8f
    val cardLiftBlur = 24f
  }

  object Aspect {
    val tile = 4f / 3f
    val gallery = 3f / 2f
    val email = 4f / 5f
    val artwork = 1f / 1f
    val video = 16f / 9f
    val cover = 3f / 4f
    val chapter = 4f / 5f
  }

  object Opacity {
    val disabled = 0.4f
  }

  object Motion {
    /** Milliseconds. */
    object Duration {
      const val fast = 120 // label flips, color changes
      const val snap = 180 // symbol swaps
      const val settle = 260 // expand and collapse
      const val page = 400 // a route's content entering
      const val turn = 640 // a page of the book turning over
      const val form = 600 // a backdrop forming in, once
      const val drift = 28000 // a backdrop's ambient drift, one way and back
      const val trace = 3200 // a line drawing itself through and letting go, once
      const val type = 45 // the step between letters of a line typed in
      const val typing = 1400 // one round of the typing indicator's dots, each rising in turn
      const val breathe = 1800 // a line being recited fading into the accent and back, half a round
      const val pause = 1600 // a prompt standing alone before its first sample, so the page settles first
      const val crossfade = 5000 // one song fading out as the next fades in
    }

    const val pressScale = 0.98f
    const val pressOpacity = 0.85f
    const val pressRelease = 160
    val rise: Dp = 6.dp
    const val pullShare = 0.25f
    const val pullSpeed = 0.6f

    object Springs {
      val press = Spring(0.24f, 0.2f)
      val release = Spring(0.5f, 0.42f)
      val light = Spring(0.42f, 0f)
    }

    object Curve {
      val standard = CubicBezierEasing(0.2f, 0f, 0f, 1f)
      val settle = CubicBezierEasing(0.3f, 0f, 0.1f, 1f)
      val turn = CubicBezierEasing(0.65f, 0f, 0.35f, 1f)
    }
  }
}
