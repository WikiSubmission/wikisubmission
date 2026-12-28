package org.wikisubmission.android.design

import org.wikisubmission.android.R
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import org.wikisubmission.tokens.LocalVoiceFace
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import org.wikisubmission.tokens.LocalDarkAppearance
import org.wikisubmission.tokens.LocalNaskhFace
import org.wikisubmission.tokens.LocalQuranFace
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color
import org.wikisubmission.tokens.style

/**
 * The app's theme: the system's appearance, the Quran face and the book's voice from the bundled fonts, and Material's
 * own components drawn in the tokens' tones and roles, so a bar, a sheet or a chip the system
 * provides stands in the site's colors with nothing set where it is used. The brand's accent is
 * kept, so the wallpaper's colors are not taken.
 */
@Composable
fun WSTheme(content: @Composable () -> Unit) {
  val assets = LocalContext.current.assets
  val quran = remember(assets) { FontFamily(Font("AmiriQuran-Regular.ttf", assets)) }
  val naskh = remember(assets) { FontFamily(Font("Amiri-Regular.ttf", assets)) }
  CompositionLocalProvider(
    LocalDarkAppearance provides isSystemInDarkTheme(),
    LocalQuranFace provides quran,
    LocalNaskhFace provides naskh,
    LocalVoiceFace provides VOICE,
  ) {
    MaterialTheme(colorScheme = scheme(), typography = typography(), content = content)
  }
}

@Composable
@ReadOnlyComposable
private fun scheme(): ColorScheme {
  val c = WSTokens.Color
  val base = if (LocalDarkAppearance.current) darkColorScheme() else lightColorScheme()
  return base.copy(
    primary = c.accent.color,
    onPrimary = c.accentInk.color,
    primaryContainer = c.accentHighlight.color,
    onPrimaryContainer = c.ink1.color,
    secondary = c.accent.color,
    onSecondary = c.accentInk.color,
    secondaryContainer = c.accentHighlight.color,
    onSecondaryContainer = c.ink1.color,
    tertiary = c.accent.color,
    onTertiary = c.accentInk.color,
    background = c.page.color,
    onBackground = c.ink1.color,
    surface = c.page.color,
    onSurface = c.ink1.color,
    surfaceVariant = c.band.color,
    onSurfaceVariant = c.ink2.color,
    surfaceContainerLowest = c.page.color,
    surfaceContainerLow = c.panel.color,
    surfaceContainer = c.band.color,
    surfaceContainerHigh = c.card.color,
    surfaceContainerHighest = c.inset.color,
    // Depth is tone and hairlines: a raised surface takes no tint of the accent.
    surfaceTint = Color.Transparent,
    outline = c.hairline2.color,
    outlineVariant = c.hairline1.color,
    error = c.danger.color,
    errorContainer = c.dangerWash.color,
    onErrorContainer = c.danger.color,
  )
}

@Composable
@ReadOnlyComposable
private fun typography(): Typography {
  val r = WSTokens.Role
  return Typography(
    displayLarge = r.display.style(),
    displayMedium = r.hero.style(),
    displaySmall = r.title.style(),
    headlineLarge = r.title.style(),
    headlineMedium = r.title.style(),
    headlineSmall = r.heading.style(),
    titleLarge = r.heading.style(),
    titleMedium = r.label.style(),
    titleSmall = r.labelSm.style(),
    bodyLarge = r.body.style(),
    bodyMedium = r.subhead.style(),
    bodySmall = r.caption.style(),
    labelLarge = r.labelSm.style(),
    labelMedium = r.caption.style(),
    labelSmall = r.badge.style(),
  )
}

/**
 * The book's voice: Source Serif 4, nearest among faces free to ship to the New York serif the iOS
 * app reads in, with true small capitals and old style figures (`res/font`, its license in
 * `assets/SourceSerif4-OFL.txt`).
 */
private val VOICE =
  FontFamily(
    androidx.compose.ui.text.font.Font(R.font.source_serif_regular, FontWeight.Normal),
    androidx.compose.ui.text.font.Font(R.font.source_serif_italic, FontWeight.Normal, FontStyle.Italic),
    androidx.compose.ui.text.font.Font(R.font.source_serif_semibold, FontWeight.SemiBold),
    androidx.compose.ui.text.font.Font(R.font.source_serif_semibold_italic, FontWeight.SemiBold, FontStyle.Italic),
  )
