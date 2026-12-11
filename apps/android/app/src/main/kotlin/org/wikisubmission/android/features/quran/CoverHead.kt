package org.wikisubmission.android.features.quran

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.flow.StateFlow
import org.wikisubmission.android.R
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.rememberCover
import org.wikisubmission.android.design.rowPress
import org.wikisubmission.tokens.LocalDarkAppearance
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * The head of a sura, as the iOS app's `CoverHead` opens it and Apple TV opens a title: the
 * painting the screen's width, run up behind the bar to the screen's top, faded at its foot into
 * the dark page, and the sura named over the last of it: its name, the door to every sura
 * (`SuraChooser`); its transliteration beneath in the second ink; then its facts in the third
 * ("Sura 2 · 286 verses · Revealed 87th"). The head is dark whatever the appearance; the page
 * beneath takes its own again. Until the painting loads, the sura's tone stands in its place.
 */
@Composable
fun CoverHead(
  chapter: Chapter,
  chapters: List<Chapter>,
  recent: StateFlow<List<VerseKey>>,
  onSura: (Int) -> Unit,
  modifier: Modifier = Modifier,
) {
  val n = chapter.number
  CoverHead(
    visual = "sura-$n",
    tone = ChapterTone.tone(n),
    name = chapter.title(readingIn()),
    subtitle = chapter.titleTransliterated.takeIf { it.isNotBlank() },
    facts = facts(chapter),
    label = stringResource(R.string.choose_another, chapter.title(readingIn())),
    modifier = modifier,
  ) { open, close -> SuraChooser(open, onClose = close, n, chapters, recent, onSura) }
}

/**
 * A cover's head for any visual (`sura-2`, `appendix-19`, `introduction`), as the iOS app's
 * `CoverHead`: the painting, the name over its foot as the door `chooser` opens, a line beneath
 * in the second ink, and the facts in the third.
 */
@Composable
fun CoverHead(
  visual: String,
  tone: Tone,
  name: String,
  subtitle: String?,
  facts: String,
  /** What the name says it opens, read aloud: "The Heifer. Choose another sura". */
  label: String,
  modifier: Modifier = Modifier,
  chooser: @Composable (open: Boolean, close: () -> Unit) -> Unit,
) {
  val image = rememberCover(visual, COVER_PIXELS)
  var choosing by remember { mutableStateOf(false) }
  val screenHeight = LocalConfiguration.current.screenHeightDp.dp
  CompositionLocalProvider(LocalDarkAppearance provides true) {
    BoxWithConstraints(modifier.fillMaxWidth().background(WSTokens.Color.page.color)) {
      // Whole at its own shape where the screen allows, never past three fifths of it.
      val height: Dp = minOf(maxWidth / WSTokens.Aspect.cover, screenHeight * TALLEST)
      Box(
        Modifier.fillMaxWidth()
          .height(height)
          // The fade wraps the tone too, so the tone standing in fades the same way.
          .fadedFoot()
          .background(tone.color),
      ) {
        if (image != null) Image(image, contentDescription = null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
      }
      Column(
        Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.pageMargin).padding(bottom = WSTokens.Space.lg),
        verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
      ) {
        // The painting's room, less the last of it, which the name stands over.
        Spacer(Modifier.height(height - WSTokens.Space.xl))
        Box(
          Modifier.rowPress { choosing = true }
            .semantics {
              heading()
              contentDescription = label
              role = Role.Button
              onClick { choosing = true; true }
            },
        ) {
          RoleText(name, WSTokens.Role.title)
          chooser(choosing) { choosing = false }
        }
        subtitle?.let { RoleText(it, WSTokens.Role.lead, tone = WSTokens.Color.ink2) }
        if (facts.isNotEmpty()) RoleText(facts, WSTokens.Role.subhead, tone = WSTokens.Color.ink3)
      }
    }
  }
}

/** "Sura 2 · 286 verses · Revealed 87th", as Apple TV lists a title's facts. */
@Composable
private fun facts(chapter: Chapter): String {
  val parts =
    mutableListOf(
      stringResource(R.string.sura_number, chapter.number),
      pluralStringResource(R.plurals.verse_count, chapter.verseCount, chapter.verseCount),
    )
  chapter.revelationOrder?.let { parts += stringResource(R.string.revealed, ordinal(it)) }
  return parts.joinToString(" · ")
}

/** An English ordinal: 1st, 2nd, 3rd, 11th, 87th. */
internal fun ordinal(n: Int): String {
  val teen = n % 100 in 11..13
  val suffix =
    when {
      teen -> "th"
      n % 10 == 1 -> "st"
      n % 10 == 2 -> "nd"
      n % 10 == 3 -> "rd"
      else -> "th"
    }
  return "$n$suffix"
}

/** The painting whole at its top, faded at its foot into the ground, as the iOS app masks it. */
private fun Modifier.fadedFoot(): Modifier =
  this.graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
    .drawWithContent {
      drawContent()
      drawRect(
        Brush.verticalGradient(
          0f to Color.Black,
          WHOLE to Color.Black,
          HALF to Color.Black.copy(alpha = HALF_ALPHA),
          1f to Color.Transparent,
        ),
        blendMode = BlendMode.DstIn,
      )
    }

private const val WHOLE = 0.55f
private const val HALF = 0.8f
private const val HALF_ALPHA = 0.45f

/** The most of the screen's height the painting takes. */
private const val TALLEST = 0.62f

/** A cover decoded at about the size of a phone's width. */
private const val COVER_PIXELS = 1600
