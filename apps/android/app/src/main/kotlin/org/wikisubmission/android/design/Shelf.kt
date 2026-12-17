package org.wikisubmission.android.design

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.horizontalScroll
import org.wikisubmission.android.R
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.res.stringResource
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import kotlin.math.ceil
import org.wikisubmission.tokens.TextRole
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * A section of a room's front, as the iOS app's `pageSection`: a step of space above and below,
 * on the band where `band` asks, so the sections alternate between the band and the page.
 */
@Composable
fun PageSection(band: Boolean, content: @Composable () -> Unit) {
  Box(
    Modifier.fillMaxWidth()
      .then(if (band) Modifier.background(WSTokens.Color.band.color) else Modifier)
      .padding(vertical = WSTokens.Space.lg),
  ) {
    content()
  }
}

/**
 * A page's head, its title and the line beneath it (`Lede`): the page's own ground at its top, part
 * of the way to the band at its foot, as the site's page header (`.page-head`) and the iOS app's
 * `pageHead`, so its end is seen with no line.
 */
@Composable
fun Modifier.pageHead(): Modifier {
  val band = WSTokens.Color.band.color
  return fillMaxWidth()
    .background(Brush.verticalGradient(listOf(band.copy(alpha = 0f), band.copy(alpha = 0.6f))))
    .padding(vertical = WSTokens.Space.md)
}

/**
 * The line under a title, saying what the page or the section is: the heading role at the light
 * weight in the second ink, as the site's and the iOS app's `Lede`, so it reads as the title's
 * second line and not as body copy.
 */
@Composable
fun Lede(text: String, modifier: Modifier = Modifier) =
  RoleText(text, WSTokens.Role.heading, modifier, tone = WSTokens.Color.ink2, weight = FontWeight.Light)

/** A section's `Lede`, at the page's margin. */
@Composable
fun SectionLede(text: String) = Lede(text, Modifier.padding(horizontal = WSTokens.Space.pageMargin))

/**
 * A section's heading over its row, in the title role at the page's margin, as the iOS app's
 * `SectionHeader`: where the whole of the section is elsewhere (`more`), the heading leads there,
 * a chevron after it; at the trailing end, what else the section offers (`trailing`), such as its
 * order and its list, each a round glass button.
 */
@Composable
fun SectionHeader(
  title: String,
  modifier: Modifier = Modifier,
  more: (() -> Unit)? = null,
  /** A shelf's name under a section's heading stands a step lower, in the heading role. */
  role: TextRole = WSTokens.Role.title,
  trailing: (@Composable RowScope.() -> Unit)? = null,
) {
  Row(
    modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.pageMargin),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    val showsAll = stringResource(R.string.shows_all)
    Row(
      (if (more != null) Modifier.rowPress(bleeds = false, onClick = more).semantics { onClick(showsAll) { more(); true } } else Modifier)
        .semantics(mergeDescendants = true) { heading() },
      horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
      verticalAlignment = Alignment.CenterVertically,
    ) {
      RoleText(title, role, maxLines = 1)
      if (more != null) {
        Icon(painterResource(R.drawable.chevron_forward), contentDescription = null, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink3.color)
      }
    }
    if (trailing != null) {
      Spacer(Modifier.weight(1f))
      // The glyphs keep closer to each other than to the title, as the iOS app's head sets them.
      Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalAlignment = Alignment.CenterVertically) { trailing() }
    }
  }
}

/**
 * Rows in columns that scroll sideways freely, a swipe stopping where it stops, filled a column at
 * a time in the order given, as the iOS app's `RowShelf`: `rows` to a column, a
 * column one and two thirds to a phone, so the next one's edge invites the swipe; `wide` columns,
 * for longer titles, nearly the phone's width with a card's gap between them (`ShelfSize.cards`).
 * The rows stand flush, each padded to its own height (`SuraRow`, `TrackRow`): the shelf adds no
 * padding of its own, which laid over a row's stood them twice as far apart as the site's.
 * `tiles` sets tiles instead, at the same share of a phone, the same gap between the rows as
 * between the columns (the iOS app's `ShelfSize.compactTiles`).
 */
@Composable
fun <T> RowShelf(items: List<T>, key: (T) -> Any, rows: Int = 4, wide: Boolean = false, tiles: Boolean = false, row: @Composable (T) -> Unit) {
  val columns = items.chunked(rows.coerceAtLeast(1))
  val list = rememberLazyListState()
  val margin = WSTokens.Space.pageMargin
  val gap = if (wide) WSTokens.Space.md else WSTokens.Space.sm
  BoxWithConstraints(Modifier.fillMaxWidth()) {
    val width = columnWidth(maxWidth - margin * 2, gap, if (wide) CARDS_SHARE else TILES_SHARE)
    LazyRow(
      state = list,
      contentPadding = PaddingValues(horizontal = margin),
      horizontalArrangement = Arrangement.spacedBy(gap),
    ) {
      items(columns.size, key = { key(columns[it].first()) }) { c ->
        Column(Modifier.width(width), verticalArrangement = if (tiles) Arrangement.spacedBy(gap) else Arrangement.Top) {
          for (item in columns[c]) row(item)
        }
      }
    }
  }
}

/**
 * Cards in a row that scrolls sideways, each the width a share of the phone gives it (`wide` for
 * cards nearly the width, else tiles), every card the row's tallest, as the iOS app's `Shelf` with
 * `even`; with `rows`, that many rows filled a column at a time, as the iOS app's `RowShelf`
 * with `cards`. For a short row, a few dozen at most: it is laid out whole.
 */
@Composable
fun <T> CardShelf(items: List<T>, wide: Boolean, rows: Int = 1, card: @Composable (T, Modifier) -> Unit) {
  val margin = WSTokens.Space.pageMargin
  val gap = if (wide) WSTokens.Space.md else WSTokens.Space.sm
  BoxWithConstraints(Modifier.fillMaxWidth()) {
    val width = columnWidth(maxWidth - margin * 2, gap, if (wide) CARDS_SHARE else TILES_SHARE)
    Row(
      Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).height(IntrinsicSize.Max).padding(horizontal = margin, vertical = WSTokens.Space.xs),
      horizontalArrangement = Arrangement.spacedBy(gap),
    ) {
      if (rows <= 1) {
        for (item in items) card(item, Modifier.width(width).fillMaxHeight())
      } else {
        // Several rows filled a column at a time, as the iOS app's `RowShelf` with `cards`, each
        // card its own height: a column split evenly would cut a card taller than its share. The
        // rows stand a card's gap apart.
        for (column in items.chunked(rows)) {
          Column(Modifier.width(width), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
            for (item in column) card(item, Modifier.width(width))
          }
        }
      }
    }
  }
}

/** A tile's share of a phone's width, one and two thirds, as the site's `shelf-lg` holds it. */
private const val TILES_SHARE = 1.65f

/** A wide card's share of a phone's width, as the site's `shelf-xl` holds it. */
private const val CARDS_SHARE = 1.12f

private fun columnWidth(width: Dp, gap: Dp, share: Float): Dp = (width - gap * (ceil(share) - 1)) / share

/**
 * An action that floats: glass without the accent, its glyph before its label, set semibold as
 * the system's own buttons are, as the iOS app's `glassAction`, small by default; `large` stands a
 * large hit tall across the width given it, its label at the lead role, as a sign-in's. A label
 * alone or a glyph alone where the other is null.
 */
@Composable
fun GlassAction(
  label: String?,
  @DrawableRes glyph: Int?,
  onClick: () -> Unit,
  modifier: Modifier = Modifier,
  description: String? = label,
  large: Boolean = false,
  tone: Tone = WSTokens.Color.ink1,
  enabled: Boolean = true,
  /** The glyph after the label, small, as a way on: See all's chevron, Join's arrow out. */
  after: Boolean = false,
) {
  val ink = if (enabled) tone else WSTokens.Color.ink3
  val height = if (large) WSTokens.Space.hitLg else WSTokens.Space.hitSm
  Row(
    // A glyph alone stands in a circle, as the iOS app's `buttonBorderShape(.circle)`, never a
    // narrow pill.
    modifier.heightIn(min = height)
      .then(if (label == null) Modifier.widthIn(min = height) else Modifier)
      .clip(CircleShape)
      .floatingGlass(CircleShape)
      .clickable(enabled = enabled, onClickLabel = description, role = Role.Button, onClick = onClick)
      .padding(horizontal = if (label == null) WSTokens.Space.xs else WSTokens.Space.controlXSm),
    horizontalArrangement = Arrangement.spacedBy(if (large) WSTokens.Space.sm else WSTokens.Space.xs, Alignment.CenterHorizontally),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    if (glyph != null && !after) {
      Icon(
        painterResource(glyph),
        contentDescription = if (label == null) description else null,
        Modifier.size(if (large) WSTokens.Icon.md else WSTokens.Icon.sm),
        tint = ink.color,
      )
    }
    if (label != null) RoleText(label, if (large) WSTokens.Role.lead else WSTokens.Role.labelSm, tone = ink, weight = FontWeight.SemiBold, maxLines = 1)
    if (glyph != null && after) Icon(painterResource(glyph), null, Modifier.size(WSTokens.Icon.sm * 0.75f), tint = ink.color)
  }
}

/**
 * The one action that leads, as the iOS app's `primaryAction`: the accent's tinted glass across
 * the width given it, a large hit tall (or `small`, at its own width), its label white and semibold, after its glyph where it
 * has one. While `busy` a spinner stands where the label was, so the button keeps its size.
 */
@Composable
fun PrimaryAction(
  label: String,
  onClick: () -> Unit,
  modifier: Modifier = Modifier,
  enabled: Boolean = true,
  busy: Boolean = false,
  @DrawableRes glyph: Int? = null,
  /** A small control's height and words, at its own width, as an action within a notice. */
  small: Boolean = false,
) {
  val on = enabled && !busy
  Box(
    modifier.then(if (small) Modifier else Modifier.fillMaxWidth())
      .heightIn(min = if (small) WSTokens.Space.hitSm else WSTokens.Space.hitLg)
      .clip(CircleShape)
      .background(WSTokens.Color.tinted.color.copy(alpha = if (enabled || busy) 1f else DIMMED))
      .clickable(enabled = on, onClickLabel = label, role = Role.Button, onClick = onClick)
      .padding(horizontal = if (small) WSTokens.Space.controlXSm else WSTokens.Space.md),
    contentAlignment = Alignment.Center,
  ) {
    if (busy) {
      CircularProgressIndicator(Modifier.size(WSTokens.Icon.md), color = WSTokens.Color.accentInk.color, strokeWidth = WSTokens.hairline * 2)
    } else {
      Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm), verticalAlignment = Alignment.CenterVertically) {
        if (glyph != null) Icon(painterResource(glyph), contentDescription = null, Modifier.size(if (small) WSTokens.Icon.sm else WSTokens.Icon.md), tint = WSTokens.Color.accentInk.color)
        RoleText(label, if (small) WSTokens.Role.labelSm else WSTokens.Role.lead, tone = WSTokens.Color.accentInk, weight = FontWeight.SemiBold, maxLines = 1)
      }
    }
  }
}

/**
 * An action over a picture, as the iOS app's `mediaAction`: its white label, semibold, on the
 * glass over media, a capsule; `large` is set as `PrimaryAction` is, as tall, its label and glyph
 * at the same size, so the two read as one pair.
 */
@Composable
fun MediaAction(
  label: String,
  onClick: () -> Unit,
  modifier: Modifier = Modifier,
  @DrawableRes glyph: Int? = null,
  large: Boolean = true,
) {
  val ink = WSTokens.Color.accentInk
  Row(
    // Large stands the primary action's height, so the two stand one height side by side.
    modifier.heightIn(min = if (large) WSTokens.Space.hitLg else WSTokens.Space.hitSm)
      .clip(CircleShape)
      .background(WSTokens.Color.mediaGlass.color)
      .border(WSTokens.hairline, WSTokens.Color.mediaGlassStroke.color, CircleShape)
      .clickable(onClickLabel = label, role = Role.Button, onClick = onClick)
      .padding(horizontal = if (large) WSTokens.Space.controlX else WSTokens.Space.sm),
    horizontalArrangement = Arrangement.spacedBy(if (large) WSTokens.Space.sm else WSTokens.Space.xs, Alignment.CenterHorizontally),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    if (glyph != null) Icon(painterResource(glyph), contentDescription = null, Modifier.size(if (large) WSTokens.Icon.md else WSTokens.Icon.sm), tint = ink.color)
    RoleText(label, if (large) WSTokens.Role.lead else WSTokens.Role.labelSm, tone = ink, weight = FontWeight.SemiBold, maxLines = 1)
  }
}

/** A filled action that cannot be taken yet, held back as the system dims a disabled button. */
private const val DIMMED = 0.45f

/** How far through, as the system's linear progress: a capsule track and its fill in one ink. */
@Composable
fun ProgressLine(fraction: Float, tone: Tone, modifier: Modifier = Modifier) {
  val ink = tone.color
  Box(modifier.fillMaxWidth().height(WSTokens.hairline * 4).clip(CircleShape).background(ink.copy(alpha = TRACK))) {
    Box(Modifier.fillMaxWidth(fraction.coerceIn(0f, 1f)).height(WSTokens.hairline * 4).clip(CircleShape).background(ink))
  }
}

/** The track under a progress line: its ink held back, as the system's track is. */
private const val TRACK = 0.3f
