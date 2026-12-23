package org.wikisubmission.android.features.player

import org.wikisubmission.android.design.Covers
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.graphics.Color
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.withFrameNanos
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.State
import org.wikisubmission.android.features.quran.ReciterChoices
import org.wikisubmission.android.design.MenuWidth
import org.wikisubmission.android.design.Popover
import androidx.compose.runtime.setValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableStateOf
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.R
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.floatingGlass
import org.wikisubmission.android.design.rememberCover
import org.wikisubmission.android.features.quran.ChapterTone
import org.wikisubmission.android.features.quran.LocalRecitation
import org.wikisubmission.android.features.quran.Translation
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/** The mini player's height: a small hit and a step either side. */
val MiniPlayerHeight: Dp = WSTokens.Space.hitSm + WSTokens.Space.xs * 2 + WSTokens.Space.xs

/**
 * What plays, above the tab bar, as the iOS app's `MiniPlayer`: its artwork (a verse its sura's
 * cover) ringed by how far it has gone, and its title over who recites it, which open the player;
 * then play or pause and close at the trailing end. One capsule of glass, as the tab bar is.
 */
@Composable
fun MiniPlayer(onOpen: () -> Unit, modifier: Modifier = Modifier) {
  val recitation = LocalRecitation.current
  val player = recitation.player
  val now by player.now.collectAsStateWithLifecycle()
  val item = now.current ?: return
  val voice = recitation.reciter(LocalReaderSettingsReciter())
  val open = stringResource(R.string.open_player, item.title, item.subtitle)
  Row(
    modifier.fillMaxWidth()
      .height(MiniPlayerHeight - WSTokens.Space.xs)
      .floatingGlass(CircleShape)
      .padding(horizontal = WSTokens.Space.sm),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Row(
      Modifier.weight(1f).clip(CircleShape).clickable(onClickLabel = open, role = Role.Button, onClick = onOpen),
      horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Box(Modifier.padding(start = WSTokens.Space.xs / 2).playRing()) { Artwork(item, WSTokens.Space.hitSm) }
      Column(Modifier.weight(1f).clearAndSetSemantics {}) {
        RoleText(item.title, WSTokens.Role.labelSm, maxLines = 1)
        Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalAlignment = Alignment.CenterVertically) {
          if (item.verse != null && voice != null) LanguageMark(voice.language)
          RoleText(item.subtitle, WSTokens.Role.caption, tone = WSTokens.Color.ink3, maxLines = 1)
        }
      }
    }
    // Who recites, chosen where it plays without opening the player, left of play.
    if (item.verse != null) MiniReciter()
    PlayPause(now.playing, now.loading, WSTokens.Space.hitSm, player::toggle)
    Glyph(R.drawable.close, stringResource(R.string.close), WSTokens.Space.hitSm, player::stop)
  }
}

/**
 * Who recites, as a glyph that opens the voices under their languages, the list the reader's menu
 * and Now Playing hold; a new voice restarts the verse being recited. The list opens upward, the
 * bar standing at the foot.
 */
@Composable
private fun MiniReciter() {
  val recitation = LocalRecitation.current
  val settings = org.wikisubmission.android.features.quran.LocalReaderSettings.current
  val voices by recitation.reciters.collectAsStateWithLifecycle()
  if (voices.isEmpty()) return
  var open by remember { mutableStateOf(false) }
  Box {
    Glyph(R.drawable.reciter_glyph, stringResource(R.string.reciter), WSTokens.Space.hitSm, { open = true })
    Popover(open, onClose = { open = false }, width = MenuWidth, trailing = true, below = WSTokens.Space.hitSm, scrolls = true, above = true) {
      ReciterChoices(voices, LocalReaderSettingsReciter()) { voice ->
        open = false
        settings.update { it.copy(reciter = voice.id).showingLanguageOf(voice) }
        recitation.restart()
      }
    }
  }
}

/** The reciter chosen, read where the mini player stands. */
@Composable
private fun LocalReaderSettingsReciter(): String =
  org.wikisubmission.android.features.quran.LocalReaderSettings.current.choices.collectAsStateWithLifecycle().value.reciter

/**
 * What plays drawn small or large: a verse its sura's cover, cropped to a rounded square, on the
 * plain fill until it has loaded; a sura without one its tone with a waveform, as the iOS app draws
 * what has no artwork.
 */
@Composable
fun Artwork(item: PlayItem, size: Dp, modifier: Modifier = Modifier) {
  val chapter = item.verse?.chapter
  val shape = RoundedCornerShape(if (size > WSTokens.Space.hitLg) WSTokens.Radius.card else WSTokens.Radius.control)
  val image = chapter?.let { rememberCover("sura-$it", ARTWORK_PIXELS) }
  val assets = LocalContext.current.assets
  val covered = remember(chapter) { chapter != null && Covers.has(assets, "sura-$chapter") }
  val ground = if (chapter == null) Color.Transparent else (if (covered) WSTokens.Color.fill else ChapterTone.tone(chapter)).color
  Box(
    modifier.size(size).clip(shape).background(ground),
    contentAlignment = Alignment.Center,
  ) {
    if (image != null) {
      Image(image, contentDescription = null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
    } else if (chapter == null) {
      // A track: its artwork, else its tone and a note, as Music's rows show it.
      org.wikisubmission.android.features.music.MediaArt(item.artwork, item.id, Modifier.fillMaxSize(), note = size * 0.4f, moving = size > WSTokens.Space.hitLg)
    } else if (!covered) {
      Icon(painterResource(R.drawable.waveform_glyph), contentDescription = null, Modifier.size(size / 2), tint = WSTokens.Color.accentInk.color)
    }
  }
}

/**
 * How far what plays has gone, as a ring in the accent around the artwork over a hairline track,
 * from twelve o'clock: a recitation through its sura, the verses before and the one so far. The
 * one live state the bar marks, so its only accent.
 */
@Composable
private fun Modifier.playRing(): Modifier {
  val player = LocalRecitation.current.player
  val now by player.now.collectAsStateWithLifecycle()
  val clock by player.clock.collectAsStateWithLifecycle()
  val elapsed by smoothElapsed(clock.first, now.playing)
  val within = if (clock.second > 0) (elapsed / clock.second).coerceIn(0.0, 1.0) else 0.0
  val fraction = if (now.current?.verse != null && now.queue.size > 1) ((now.index + within) / now.queue.size).coerceIn(0.0, 1.0) else within
  val track = WSTokens.Color.hairline2.color
  val accent = WSTokens.Color.accent.color
  val gap = WSTokens.Space.xs / 2
  val weight = WSTokens.hairline * 2
  val radius = WSTokens.Radius.control + gap
  return this.padding(gap).drawBehind {
    val g = gap.toPx()
    val r = radius.toPx()
    val box = RoundRect(-g, -g, size.width + g, size.height + g, CornerRadius(r))
    val stroke = Stroke(weight.toPx(), cap = StrokeCap.Round)
    drawPath(Path().apply { addRoundRect(box) }, track, style = Stroke(weight.toPx()))
    // Traced from the middle of the top edge, so the ring starts at twelve.
    val measure = PathMeasure().apply { setPath(startAtTop(box), false) }
    val lit = Path()
    measure.getSegment(0f, measure.length * fraction.toFloat(), lit, true)
    drawPath(lit, accent, style = stroke)
  }
}

/**
 * The place in what plays, carried on frame by frame between the player's ticks while it plays,
 * so a ring or a bar moves on smoothly rather than in steps a quarter second apart. It never runs
 * past a tick ahead of the last one heard.
 */
@Composable
internal fun smoothElapsed(heard: Double, playing: Boolean): State<Double> {
  val shown = remember { mutableDoubleStateOf(heard) }
  LaunchedEffect(heard, playing) {
    shown.doubleValue = heard
    if (!playing) return@LaunchedEffect
    val start = withFrameNanos { it }
    while (true) {
      withFrameNanos { now -> shown.doubleValue = heard + minOf((now - start) / 1e9, Player.TICK_MS / 1000.0) }
    }
  }
  return shown
}

/** A rounded rectangle's outline from the middle of its top edge, clockwise. */
private fun startAtTop(box: RoundRect): Path {
  val r = box.topLeftCornerRadius.x
  return Path().apply {
    moveTo(box.left + box.width / 2, box.top)
    lineTo(box.right - r, box.top)
    arcTo(androidx.compose.ui.geometry.Rect(Offset(box.right - 2 * r, box.top), Size(2 * r, 2 * r)), -90f, 90f, false)
    lineTo(box.right, box.bottom - r)
    arcTo(androidx.compose.ui.geometry.Rect(Offset(box.right - 2 * r, box.bottom - 2 * r), Size(2 * r, 2 * r)), 0f, 90f, false)
    lineTo(box.left + r, box.bottom)
    arcTo(androidx.compose.ui.geometry.Rect(Offset(box.left, box.bottom - 2 * r), Size(2 * r, 2 * r)), 90f, 90f, false)
    lineTo(box.left, box.top + r)
    arcTo(androidx.compose.ui.geometry.Rect(Offset(box.left, box.top), Size(2 * r, 2 * r)), 180f, 90f, false)
    close()
  }
}

/** Play or pause, or the wait where the file is still coming, which a tap still stops. */
@Composable
fun PlayPause(playing: Boolean, loading: Boolean, size: Dp, onClick: () -> Unit, glyph: Dp = WSTokens.Icon.lg) {
  val label = stringResource(if (loading) R.string.loading_pause else if (playing) R.string.pause else R.string.play)
  Box(
    Modifier.size(size).clip(CircleShape).clickable(onClickLabel = label, role = Role.Button, onClick = onClick),
    contentAlignment = Alignment.Center,
  ) {
    if (loading) {
      CircularProgressIndicator(Modifier.size(glyph), color = WSTokens.Color.ink2.color, strokeWidth = WSTokens.hairline * 2)
    } else {
      Icon(painterResource(if (playing) R.drawable.pause_glyph else R.drawable.play_glyph), contentDescription = label, Modifier.size(glyph), tint = WSTokens.Color.ink1.color)
    }
  }
}

/** A bare glyph that acts, `size` square. */
@Composable
fun Glyph(glyph: Int, label: String, size: Dp, onClick: () -> Unit, mark: Dp = WSTokens.Icon.md, tone: org.wikisubmission.tokens.Tone = WSTokens.Color.ink1) {
  Box(
    Modifier.size(size).clip(CircleShape).clickable(onClickLabel = label, role = Role.Button, onClick = onClick),
    contentAlignment = Alignment.Center,
  ) {
    Icon(painterResource(glyph), contentDescription = label, Modifier.size(mark), tint = tone.color)
  }
}

/**
 * A reciter's language as its two letters in a hairline box ("AR", "EN"), beside the reciter's name
 * wherever a recitation is named, as the iOS app's `LanguageMark`.
 */
@Composable
fun LanguageMark(language: String) {
  val mark = if (language == "arabic") "AR" else Translation.of(language)?.mark ?: language.take(2).uppercase()
  val ink = WSTokens.Color.ink3.color
  Box(
    Modifier.clip(RoundedCornerShape(WSTokens.Radius.control * MARK_CORNER))
      .drawBehind {
        drawRoundRect(
          ink,
          style = Stroke(WSTokens.hairline.toPx()),
          cornerRadius = CornerRadius((WSTokens.Radius.control * MARK_CORNER).toPx()),
        )
      }
      .padding(horizontal = WSTokens.Space.xs / 2),
  ) {
    RoleText(mark, WSTokens.Role.caption, tone = WSTokens.Color.ink3, weight = FontWeight.SemiBold, features = "tnum")
  }
}

private const val ARTWORK_PIXELS = 600
private const val MARK_CORNER = 0.4f
