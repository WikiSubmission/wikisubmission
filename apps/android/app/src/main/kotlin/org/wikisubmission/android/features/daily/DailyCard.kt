package org.wikisubmission.android.features.daily

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.paint
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.painter.BitmapPainter
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import org.wikisubmission.android.R
import org.wikisubmission.android.design.MediaAction
import org.wikisubmission.android.design.PrimaryAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.rememberCover
import org.wikisubmission.android.features.quran.ChapterTone
import org.wikisubmission.tokens.LocalDarkAppearance
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color
import java.time.format.DateTimeFormatter

/** How a day's painting is shaded, so white words read on it. */
enum class Shade { Foot, Both, None }

/**
 * A day's painting filling what it is given, shaded as asked; the fill while it loads. A day with
 * no sura of its own stands on a tile's tone seeded by its date, as the iOS app's `DailyArt`.
 */
@Composable
fun DailyArt(day: QuranDay, modifier: Modifier = Modifier, pixels: Int = 1200, shade: Shade = Shade.Foot) {
  val chapter = day.chapter
  val image = chapter?.let { rememberCover("sura-$it", pixels) }
  val ground = if (chapter != null) WSTokens.Color.fill.color else ChapterTone.tone(seed(day.date)).color
  Box(modifier.background(ground)) {
    if (image != null) {
      val painting = Modifier.paint(BitmapPainter(image), sizeToIntrinsics = false, contentScale = ContentScale.Crop, colorFilter = if (shade == Shade.Foot) Held else null)
      Box(Modifier.matchParentSize().then(painting))
      // Under words at its foot the painting goes out of focus, since it is as busy there as
      // anywhere, as the site's day card and the iOS app's. Before Android 12 there is no blur, and
      // the shade alone settles it.
      if (shade == Shade.Foot) {
        Box(
          Modifier.matchParentSize()
            .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
            .drawWithContent {
              drawContent()
              drawRect(Brush.verticalGradient(0.25f to Color.Transparent, 0.7f to Color.Black), blendMode = BlendMode.DstIn)
            }
            .blur(WSTokens.Space.md)
            .then(painting),
        )
      }
    }
    when (shade) {
      Shade.Foot ->
        Box(
          Modifier.matchParentSize().background(
            Brush.verticalGradient(
              0f to Color.Black.copy(alpha = 0.12f),
              0.25f to Color.Black.copy(alpha = 0.18f),
              0.5f to Color.Black.copy(alpha = 0.42f),
              0.75f to Color.Black.copy(alpha = 0.68f),
              1f to Color.Black.copy(alpha = 0.82f),
            ),
          ),
        )
      Shade.Both ->
        Box(
          Modifier.matchParentSize().background(
            Brush.verticalGradient(0f to Color.Black.copy(alpha = 0.6f), 0.38f to Color.Transparent, 0.5f to Color.Transparent, 1f to Color.Black.copy(alpha = 0.75f)),
          ),
        )
      Shade.None -> Unit
    }
  }
}

/** A painting's colors held back, as the site's day card holds them. */
private val Held = ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0.8f) })

/** A sura's number to seed a tile's tone from a date, so a day keeps its tone. */
private fun seed(date: String): Int = (date.hashCode().mod(114)) + 1

/** "Sura 12 · 12:4 to 20", as the site's card says it: the title already names the day. */
@Composable
fun dayReference(day: QuranDay): String? {
  val chapter = day.from?.chapter ?: day.chapter ?: return null
  return listOfNotNull(stringResource(R.string.sura_number, chapter), QuranDay.range(day.from, day.to, stringResource(R.string.range_to)))
    .joinToString(" · ")
}

/**
 * The Daily reading at the head of the Quran's row, as the iOS app's `DailyCard`: the day's
 * painting fills the card, shaded toward its foot, and over the foot the kind of day in a clear
 * capsule, the title, the sura and passage. The card opens the Daily reading; at its foot Learn
 * leads, Flashcards beside it on the glass over media, each only where the day has it.
 */
@Composable
fun DailyCard(day: QuranDay, onOpen: () -> Unit, onLearn: () -> Unit, onCards: () -> Unit, modifier: Modifier = Modifier) {
  val ink = WSTokens.Color.accentInk
  val shape = RoundedCornerShape(WSTokens.Radius.card)
  val open = onOpen
  // Dark whatever the phone's appearance, as the iOS app's card: white words on a painting.
  CompositionLocalProvider(LocalDarkAppearance provides true) {
  Box(modifier.clip(shape).clickable(onClickLabel = stringResource(R.string.open_daily_reading), onClick = open)) {
    DailyArt(day, Modifier.matchParentSize())
    // The day, at the top trailing corner: the way to the calendar, said as today's date.
    MediaAction(shortDate(day.date), open, Modifier.align(Alignment.TopEnd).padding(WSTokens.Space.md), glyph = R.drawable.calendar_glyph, large = false)
    Column(
      Modifier.fillMaxSize().padding(WSTokens.Space.md + WSTokens.Space.xs),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm, Alignment.Bottom),
    ) {
      RoleText(
        stringResource(if (day.passage) R.string.passage else R.string.topic),
        WSTokens.Role.caption,
        Modifier.clip(CircleShape)
          .background(Color.White.copy(alpha = CAPSULE))
          .padding(horizontal = WSTokens.Space.sm, vertical = WSTokens.Space.xs / 2),
        tone = ink,
        weight = FontWeight.SemiBold,
        maxLines = 1,
      )
      Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 2)) {
        RoleText(day.theme, WSTokens.Role.title, Modifier.semantics { heading() }, tone = ink)
        dayReference(day)?.let { RoleText(it, WSTokens.Role.subhead, Modifier.alpha(HELD_BACK), tone = ink, maxLines = 1) }
      }
      if (day.hasStudy || day.hasCards) {
        Row(Modifier.padding(top = WSTokens.Space.xs), horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
          if (day.hasStudy) PrimaryAction(stringResource(R.string.learn), onLearn, Modifier.width(IntrinsicSize.Max), glyph = R.drawable.book_outline)
          if (day.hasCards) MediaAction(stringResource(R.string.flashcards), onCards, glyph = R.drawable.cards_glyph)
        }
      }
    }
  }  }
}

/** "December 18". */
private fun shortDate(day: String): String =
  DailyCalendar.date(day)?.format(DateTimeFormatter.ofPattern("MMMM d", java.util.Locale.getDefault())) ?: day

/** The clear capsule's white, as the media glass reads over a painting. */
private const val CAPSULE = 0.2f

/** The white held back for the line under the title. */
private const val HELD_BACK = 0.78f
