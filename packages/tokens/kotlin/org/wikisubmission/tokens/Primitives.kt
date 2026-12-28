// Hand-written. The smallest set that makes the tokens usable in Jetpack Compose: a tone read in
// the appearance in use, and a type role as a text style. Composed views live in the app.
package org.wikisubmission.tokens

import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp

/** Whether the dark appearance is in use. The app's theme provides it from the system's. */
val LocalDarkAppearance = staticCompositionLocalOf { false }

/** The Arabic scripture face, which the app bundles and provides; the system's serif until it does. */
val LocalQuranFace = staticCompositionLocalOf<FontFamily> { FontFamily.Serif }

/**
 * The book's voice, which the app bundles and provides, since the system's serif on Android is not
 * the one iOS reads in; the system's serif until it does.
 */
val LocalVoiceFace = staticCompositionLocalOf<FontFamily> { FontFamily.Serif }

/**
 * The face Persian and Urdu are set in, Amiri, the Quran face's own family, which the app bundles
 * and provides; the system's until it does.
 */
val LocalNaskhFace = staticCompositionLocalOf<FontFamily> { FontFamily.Default }

/**
 * Whether text here is a Persian or Urdu translation, which every role sets in `LocalNaskhFace` a
 * step over its size (`naskhScale`), upright, as the iOS app's `TranslationFace` does.
 */
val LocalNaskh = staticCompositionLocalOf { false }

/** The tone in the appearance in use. */
val Tone.color: Color
  @Composable @ReadOnlyComposable
  get() = if (LocalDarkAppearance.current) dark else light

/**
 * The role as a text style. Sizes are scaled pixels, so they grow with the system's font size, as
 * a role grows with Dynamic Type on iOS. Below the narrow breakpoint a role takes its compact
 * metrics, as a phone takes them on the web. Arabic scripture is set in the Quran face and named
 * as Arabic, so the system shapes it and a screen reader says it as Arabic. `naskh` is for a style
 * made outside the text it is for (`LocalNaskh`).
 */
@Composable
@ReadOnlyComposable
fun TextRole.style(naskh: Boolean = LocalNaskh.current): TextStyle {
  val width = with(LocalDensity.current) { LocalWindowInfo.current.containerSize.width.toDp() }
  val role = if (width < WSTokens.Breakpoint.md) compact ?: this else this
  // Persian and Urdu in any role but the Quran's own Arabic, as the iOS app's `TranslationFace`.
  val persian = naskh && role.face != Face.Arabic
  val scale = if (persian) WSTokens.naskhScale else 1f
  return TextStyle(
    fontFamily =
      if (persian) LocalNaskhFace.current
      else when (role.face) {
        Face.Voice -> LocalVoiceFace.current
        Face.Instrument -> FontFamily.Monospace
        Face.Arabic -> LocalQuranFace.current
        Face.Interface, Face.Naskh -> FontFamily.Default
      },
    fontSize = (role.size * scale).sp,
    // The Quran face takes its own line, as the iOS app's does: it stands taller than the role's
    // for the marks over its letters, and the role's line set its lines closer than iOS and the web.
    lineHeight = if (role.face == Face.Arabic) TextUnit.Unspecified else (role.lineHeight * scale).sp,
    fontWeight = role.weight,
    fontStyle = if (role.italic && !persian) FontStyle.Italic else FontStyle.Normal,
    // The manifest's tracking is points at 16, as the web's em is, so it grows with the size.
    letterSpacing = (role.tracking / 16f).em,
    lineHeightStyle = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None),
    localeList = if (role.face == Face.Arabic) LocaleList("ar") else null,
  )
}
