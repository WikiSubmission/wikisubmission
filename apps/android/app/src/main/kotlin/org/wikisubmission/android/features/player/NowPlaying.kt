package org.wikisubmission.android.features.player

import androidx.compose.ui.unit.Dp
import androidx.compose.ui.layout.layout
import org.wikisubmission.android.features.quran.ChapterTone
import org.wikisubmission.android.design.rememberRemoteImage
import org.wikisubmission.android.design.Remote
import org.wikisubmission.android.design.Chip
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.Image
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.draw.BlurredEdgeTreatment
import androidx.compose.ui.draw.blur
import org.wikisubmission.android.features.quran.Translation
import org.wikisubmission.android.features.quran.Marks
import org.wikisubmission.android.features.quran.LocalQuran
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.produceState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.height
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import org.wikisubmission.android.design.Detents
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.R
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import org.wikisubmission.android.features.music.Favorites
import org.wikisubmission.android.features.music.LocalMusic
import org.wikisubmission.android.features.music.MusicPlace
import org.wikisubmission.android.features.music.Track
import org.wikisubmission.android.features.music.TrackMenu
import org.wikisubmission.android.design.PopoverWidth
import org.wikisubmission.android.design.Popover
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.android.features.quran.Catalog
import org.wikisubmission.android.features.quran.LocalReaderSettings
import org.wikisubmission.android.features.quran.LocalRecitation
import org.wikisubmission.android.features.quran.ReciterChoices
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.android.features.quran.readingIn
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * What plays, as the iOS app's Now Playing holds a recitation: the sura's cover large, easing back
 * while paused; the verse over its sura's name; a scrubber with the time gone and left; back, play
 * or pause, and on as bare glyphs; and at the foot Verses, who recites, Repeat the sura (lit while
 * on) and Open in reader. Verses takes the artwork's place with the sura's verses lit verse by verse
 * as the recitation moves, where a song's lyrics stand, and the sheet opens on them, as the iOS
 * app's does; closed, they stay closed while the sheet stands. A track's title takes the width of
 * the sheet, More at the head with all its row offers in Music, and the heart at the foot between its lyrics and the queue.
 * It opens on its artwork, its lyrics glyph orange where it has them; opened, they stay from track to
 * track while the sheet stands.
 */
@Composable
fun NowPlaying(
  catalog: Catalog,
  onReader: (VerseKey) -> Unit,
  onClose: () -> Unit,
  music: MusicPlace? = null,
) {
  val recitation = LocalRecitation.current
  val player = recitation.player
  val now by player.now.collectAsStateWithLifecycle()
  val clock by player.clock.collectAsStateWithLifecycle()
  val settings = LocalReaderSettings.current
  val choices by settings.choices.collectAsStateWithLifecycle()
  val item = now.current
  if (item == null) {
    onClose()
    return
  }
  val key = item.verse
  // A track of Music's: Share, its heart, its lyrics, what plays next, shuffle and repeat.
  val track = if (key == null) music?.catalog?.track(item.id) else null
  var panel by rememberSaveable { mutableStateOf<TrackPanel?>(null) }
  // Lyrics opened on one track close on the next that has none, back to its artwork.
  LaunchedEffect(track?.id) {
    if (panel == TrackPanel.Lyrics && track?.hasLyrics != true) panel = null
  }
  val sura = key?.let { catalog.chapter(it.chapter)?.title(readingIn()) } ?: item.subtitle
  val rest by animateFloatAsState(if (now.playing) 1f else PAUSED_SCALE, label = "artwork")
  // The sura's verses in the reader's translation, and beneath each the language recited where it
  // is another, read as the sura starts.
  val quran = LocalQuran.current
  val translation = choices.primary
  val recitedIn = recitation.reciter(choices.reciter)?.language?.takeIf { it != translation.column }
  val verses by produceState(emptyList<RecitedVerse>(), key?.chapter, translation, recitedIn) {
    value = emptyList()
    val chapter = key?.chapter ?: return@produceState
    val second = recitedIn?.let(Translation::of)
    val text = runCatching { quran?.sura(chapter, translation, listOfNotNull(second)) }.getOrNull() ?: return@produceState
    value =
      text.verses.map { verse ->
        val line = if (recitedIn == "arabic") verse.arabic else second?.let { Marks.plain(verse.others[it].orEmpty()) }
        RecitedVerse(verse.number, verse.plain, line?.takeIf(String::isNotBlank), recitedIn == "arabic", second)
      }
  }
  var showing by rememberSaveable { mutableStateOf(false) }
  var opened by rememberSaveable { mutableStateOf(false) }
  LaunchedEffect(verses.isNotEmpty()) {
    if (verses.isNotEmpty() && !opened) {
      opened = true
      showing = true
    }
  }
  val open = showing && key != null && verses.isNotEmpty()
  val elapsed by smoothElapsed(clock.first, now.playing)
  var fullScreen by rememberSaveable { mutableStateOf(false) }
  if (fullScreen && item.video) FullScreenVideo(player) { fullScreen = false }
  Sheet(onDismiss = onClose, detents = Detents.Large, ambience = { Ambience(item) }, toolbar = if (track != null && music != null) ({ TrackMore(track, music) }) else null) {
    Column(
      Modifier.fillMaxWidth().fillMaxHeight().padding(horizontal = WSTokens.Space.lg).padding(bottom = WSTokens.Space.md),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
    ) {
      // A video stands at the top, as a phone's video player sets it, out past most of the
      // sheet's margin so a picture made for a television stands large; its picture holds its
      // size, the thing playing rather than a cover that eases back.
      if (item.video) VideoStage(player, { fullScreen = true }, Modifier.widened(WSTokens.Space.lg - WSTokens.Space.sm))
      if (open && key != null) {
        // The artwork small beside the title, as the stage steps aside for the verses.
        Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md), verticalAlignment = Alignment.CenterVertically) {
          Artwork(item, WSTokens.Space.hitLg)
          Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 2)) {
            RoleText(item.title, WSTokens.Role.label, maxLines = 1)
            RoleText(sura, WSTokens.Role.subhead, tone = WSTokens.Color.ink2, maxLines = 1)
          }
        }
        RecitedVerses(verses, verses.indexOfFirst { it.number == key.verse }.takeIf { it >= 0 }, translation, Modifier.weight(1f)) { verse ->
          val at = now.queue.indexOfFirst { it.verse == VerseKey(key.chapter, verse.number) }
          if (at >= 0) player.jump(at) else recitation.play(key.chapter, maxOf(1, verse.number))
        }
      } else if (track != null && panel != null) {
        Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md), verticalAlignment = Alignment.CenterVertically) {
          Artwork(item, WSTokens.Space.hitLg)
          Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 2)) {
            RoleText(item.title, WSTokens.Role.label, maxLines = 1)
            RoleText(item.subtitle, WSTokens.Role.subhead, tone = WSTokens.Color.ink2, maxLines = 1)
          }
        }
        // Another track's words, or the queue, begin at their head, wherever the last were left.
        key(panel, if (panel == TrackPanel.Lyrics) track.id else null) {
          Column(
            Modifier.weight(1f)
              .softEnds()
              .verticalScroll(rememberScrollState()),
          ) {
            when (panel) {
              TrackPanel.Lyrics -> Lyrics(track)
              TrackPanel.Queue -> Upcoming(now, player)
              null -> Unit
            }
          }
        }
      } else {
        Spacer(Modifier.weight(1f))
        if (!item.video) {
          Artwork(item, WSTokens.Figure.hero, Modifier.align(Alignment.CenterHorizontally).scale(rest))
          Spacer(Modifier.weight(1f))
        }
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 2)) {
          RoleText(item.title, WSTokens.Role.heading, weight = FontWeight.SemiBold, maxLines = 2)
          RoleText(sura, WSTokens.Role.body, tone = WSTokens.Color.ink2, maxLines = 1)
        }
      }
      Scrubber(elapsed, clock.second, player::seek)
      Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
        Glyph(R.drawable.previous_glyph, stringResource(if (key == null) R.string.track_before else R.string.verse_before), WSTokens.Space.hitLg, player::back, mark = WSTokens.Space.lg)
        PlayPause(now.playing, now.loading, WSTokens.Space.hitLg, player::toggle, glyph = WSTokens.Space.xl)
        Glyph(R.drawable.next_glyph, stringResource(if (key == null) R.string.track_after else R.string.verse_after), WSTokens.Space.hitLg, player::forward, mark = WSTokens.Space.lg)
      }
      if (key != null) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
          // The sura's verses take the place a song's lyrics take, lit verse by verse.
          FootGlyph(R.drawable.quote_glyph, stringResource(R.string.verses), on = open) { showing = !open }
          ReciterButton(choices.reciter) { voice ->
            settings.update { it.reciting(voice) }
            recitation.restart()
          }
          FootGlyph(R.drawable.repeat_glyph, stringResource(if (choices.repeats) R.string.repeating_sura else R.string.repeat_sura), on = choices.repeats) {
            settings.update { it.copy(repeats = !it.repeats) }
          }
          FootGlyph(R.drawable.book, stringResource(R.string.open_in_reader), on = false) {
            onClose()
            onReader(key)
          }
        }
      }
      if (track != null) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
          FootGlyph(R.drawable.quote_glyph, stringResource(R.string.lyrics), on = panel == TrackPanel.Lyrics, enabled = track.hasLyrics, available = track.hasLyrics) {
            panel = if (panel == TrackPanel.Lyrics) null else TrackPanel.Lyrics
          }
          music?.let { Heart(it.favorites, track.id) }
          FootGlyph(R.drawable.list_glyph, stringResource(R.string.playing_next), on = panel == TrackPanel.Queue) {
            panel = if (panel == TrackPanel.Queue) null else TrackPanel.Queue
          }
        }
      }
      Spacer(Modifier.size(WSTokens.Space.md))
    }
  }
}

/** Runs out past its parent's margin by `by` on each side. */
private fun Modifier.widened(by: Dp): Modifier =
  layout { measurable, constraints ->
    val extra = (by * 2).roundToPx()
    val placeable = measurable.measure(constraints.copy(minWidth = constraints.maxWidth + extra, maxWidth = constraints.maxWidth + extra))
    layout(constraints.maxWidth, placeable.height) { placeable.place(-extra / 2, 0) }
  }

/**
 * A track's words. What a part is called ("Chorus") is a small heading over them, so it is not read
 * as sung.
 */
@Composable
private fun Lyrics(track: Track) {
  val parts = remember(track.lyrics) { track.lyricsParts }
  Column(
    Modifier.padding(top = WSTokens.Space.md, bottom = WSTokens.Space.xl),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
  ) {
    parts.forEach { part ->
      Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
        part.name?.let { RoleText(it, WSTokens.Role.label, Modifier.semantics { heading() }, tone = WSTokens.Color.ink2) }
        if (part.words.isNotEmpty()) RoleText(part.words, WSTokens.Role.title)
      }
    }
  }
}

/** What takes the artwork's place for a track: its lyrics, or what plays next. */
private enum class TrackPanel { Lyrics, Queue }

/** All a track's row offers in Music (`TrackMenu`), from the sheet's top trailing corner. */
@Composable
private fun TrackMore(track: Track, music: MusicPlace) {
  var open by remember { mutableStateOf(false) }
  Box {
    Box(
      Modifier.size(WSTokens.Space.hit).clip(CircleShape).background(WSTokens.Color.fill.color)
        .clickable(role = Role.Button) { open = true },
      contentAlignment = Alignment.Center,
    ) {
      Icon(painterResource(R.drawable.more_horiz), contentDescription = stringResource(R.string.more), Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink1.color)
    }
    CompositionLocalProvider(LocalMusic provides music) {
      TrackMenu(track, open, onClose = { open = false }, trailing = true)
    }
  }
}

/** The heart at the foot, beside the lyrics: a favorite, or not yet. */
@Composable
private fun Heart(favorites: Favorites, track: String) {
  val kept by favorites.list.collectAsStateWithLifecycle()
  val on = track in kept
  val haptics = LocalHapticFeedback.current
  Box(
    Modifier.size(WSTokens.Space.hit).clip(CircleShape)
      .semantics { selected = on }
      .clickable(onClickLabel = stringResource(if (on) R.string.remove_favorite else R.string.favorite), role = Role.Button) {
        haptics.performHapticFeedback(if (on) HapticFeedbackType.SegmentTick else HapticFeedbackType.Confirm)
        favorites.set(track, !on)
      },
    contentAlignment = Alignment.Center,
  ) {
    Icon(
      painterResource(if (on) R.drawable.favorite else R.drawable.favorite_outline),
      contentDescription = stringResource(if (on) R.string.remove_favorite else R.string.favorite),
      Modifier.size(WSTokens.Icon.md),
      tint = (if (on) WSTokens.Color.ink1 else WSTokens.Color.ink2).color,
    )
  }
}

/** Shuffle and repeat as the list's own switches, then the tracks after this one; a press plays from there. */
@Composable
private fun Upcoming(now: PlayState, player: Player) {
  val next = now.upcoming
  Column(Modifier.padding(vertical = WSTokens.Space.md), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
    Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm), verticalAlignment = Alignment.CenterVertically) {
      RoleText(stringResource(R.string.playing_next), WSTokens.Role.label, Modifier.weight(1f), maxLines = 1)
      Chip(stringResource(if (now.shuffle) R.string.shuffle_on else R.string.shuffle_off), now.shuffle, { player.setShuffle(!now.shuffle) }, glyph = R.drawable.shuffle_glyph, named = false)
      Chip(
        stringResource(
          when (now.repeats) {
            Repeat.Off -> R.string.repeat_off
            Repeat.All -> R.string.repeat_all
            Repeat.One -> R.string.repeat_one
          },
        ),
        now.repeats != Repeat.Off,
        player::cycleRepeat,
        glyph = if (now.repeats == Repeat.One) R.drawable.repeat_one_glyph else R.drawable.repeat_glyph,
        named = false,
      )
    }
    if (next.isEmpty()) {
      RoleText(stringResource(if (now.repeats == Repeat.All) R.string.list_starts_again else R.string.nothing_next), WSTokens.Role.subhead, tone = WSTokens.Color.ink2)
    }
    Column {
      next.forEachIndexed { offset, upcoming ->
        Row(
          Modifier.fillMaxWidth().clip(RoundedCornerShape(WSTokens.Radius.control)).clickable(role = Role.Button) { player.jump(now.index + 1 + offset) }
            .padding(vertical = WSTokens.Space.xs),
          horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Artwork(upcoming, WSTokens.Space.hit)
          Column(Modifier.weight(1f)) {
            RoleText(upcoming.title, WSTokens.Role.labelSm, maxLines = 1)
            RoleText(upcoming.subtitle, WSTokens.Role.caption, tone = WSTokens.Color.ink2, maxLines = 1)
          }
        }
      }
    }
  }
}

/**
 * The player's ground, as the iOS app's: the tone falling to black, what plays blurred wide over
 * it where it has a picture, and a shade so the white inks read.
 */
@Composable
private fun Ambience(item: PlayItem) {
  val tone = (item.verse?.let { ChapterTone.tone(it.chapter) } ?: WSTokens.Color.tileIndigo).color
  val picture by rememberRemoteImage(item.artwork)
  Box(
    Modifier.fillMaxSize().drawBehind {
      // From the top leading corner down to the foot, as the iOS app's gradient runs.
      drawRect(Brush.linearGradient(0f to tone, 0.5f to tone.copy(alpha = 0.55f), 1f to Color.Black, start = Offset.Zero, end = Offset(size.width / 2, size.height)))
    },
  ) {
    (picture as? Remote.Loaded)?.let {
      Image(it.image, contentDescription = null, Modifier.fillMaxSize().scale(AMBIENT_SCALE).blur(AMBIENT_BLUR, BlurredEdgeTreatment.Rectangle), contentScale = ContentScale.Crop)
    }
    Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = AMBIENT_SHADE)))
  }
}

/**
 * The position as the iOS app's `Scrubber` draws it: a slim track that thickens under the finger,
 * the part played in the second ink (the first while held); a drag shows where it will land, and
 * lands when let go. The times either side beneath.
 */
@Composable
internal fun Scrubber(elapsed: Double, duration: Double, seek: (Double) -> Unit) {
  var held by remember { mutableStateOf<Double?>(null) }
  val shown = held ?: elapsed
  val total = duration.coerceAtLeast(1.0)
  val thickness by animateDpAsState(if (held == null) WSTokens.Space.xs else WSTokens.Space.sm, label = "track")
  val ink = if (held == null) WSTokens.Color.ink3 else WSTokens.Color.ink1
  val played = (if (held == null) WSTokens.Color.ink2 else WSTokens.Color.ink1).color
  val track = WSTokens.Color.fill2.color
  val position = stringResource(R.string.position)
  val value = stringResource(R.string.position_of, clock(shown), clock(duration))
  fun place(x: Float, width: Int) = (x / width * total).coerceIn(0.0, total)
  Column(
    Modifier.semantics(mergeDescendants = true) {
      contentDescription = position
      stateDescription = value
      progressBarRangeInfo = ProgressBarRangeInfo((shown / total).toFloat().coerceIn(0f, 1f), 0f..1f)
      setProgress { seek((it * total).coerceIn(0.0, total)); true }
    },
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
  ) {
    Box(
      Modifier.fillMaxWidth()
        .height(WSTokens.Space.lg)
        .pointerInput(duration) {
          if (duration <= 0) return@pointerInput
          awaitEachGesture {
            val down = awaitFirstDown()
            held = place(down.position.x, size.width)
            down.consume()
            while (true) {
              val event = awaitPointerEvent()
              val change = event.changes.firstOrNull { it.id == down.id } ?: break
              if (!change.pressed) break
              held = place(change.position.x, size.width)
              change.consume()
            }
            held?.let(seek)
            held = null
          }
        }
        .drawBehind {
          val h = thickness.toPx()
          val top = (size.height - h) / 2
          val corner = CornerRadius(h / 2)
          drawRoundRect(track, Offset(0f, top), Size(size.width, h), corner)
          val w = size.width * (shown / total).toFloat().coerceIn(0f, 1f)
          if (w > 0f) drawRoundRect(played, Offset(0f, top), Size(w.coerceAtLeast(h), h), corner)
        },
    )
    Row(Modifier.fillMaxWidth()) {
      RoleText(clock(shown), WSTokens.Role.caption, tone = ink, features = TABULAR)
      Spacer(Modifier.weight(1f))
      RoleText("-" + clock((duration - shown).coerceAtLeast(0.0)), WSTokens.Role.caption, tone = ink, features = TABULAR)
    }
  }
}

/** Who recites, a glyph at the foot opening the voices under their languages. */
@Composable
private fun ReciterButton(chosen: String, choose: (org.wikisubmission.android.features.quran.Reciter) -> Unit) {
  val recitation = LocalRecitation.current
  val voices by recitation.reciters.collectAsStateWithLifecycle()
  var open by remember { mutableStateOf(false) }
  Box {
    FootGlyph(R.drawable.reciter_glyph, stringResource(R.string.reciter), on = false) { open = true }
    Popover(open, onClose = { open = false }, width = PopoverWidth, scrolls = true) {
      ReciterChoices(voices, chosen, close = { open = false }) {
        open = false
        choose(it)
      }
    }
  }
}

/**
 * A quiet control at the foot: its glyph in the second ink, or on the first ink while on. What only
 * some have (a track's lyrics) is in the system's orange where it is `available`, until opened.
 */
@Composable
private fun FootGlyph(glyph: Int, label: String, on: Boolean, enabled: Boolean = true, available: Boolean = false, onClick: () -> Unit) {
  val ink =
    when {
      on -> WSTokens.Color.page
      !enabled -> WSTokens.Color.ink3
      available -> WSTokens.Color.warning
      else -> WSTokens.Color.ink2
    }
  val shape = RoundedCornerShape(WSTokens.Radius.control)
  Box(
    Modifier.size(WSTokens.Space.hit)
      .clip(shape)
      .then(if (on) Modifier.background(WSTokens.Color.ink1.color) else Modifier)
      .semantics { selected = on }
      .clickable(enabled = enabled, onClickLabel = label, role = Role.Button, onClick = onClick),
    contentAlignment = Alignment.Center,
  ) {
    Icon(painterResource(glyph), contentDescription = label, Modifier.size(WSTokens.Icon.md), tint = ink.color)
  }
}

/** "m:ss", or "h:mm:ss" past an hour, as the site's `clock`. */
fun clock(seconds: Double): String {
  val total = seconds.toInt()
  val h = total / 3600
  val m = (total % 3600) / 60
  val s = total % 60
  return if (h > 0) "%d:%02d:%02d".format(h, m, s) else "%d:%02d".format(m, s)
}

private const val PAUSED_SCALE = 0.86f

/** How far the blurred picture is enlarged, its blur and the shade over it, as the iOS app's. */
private const val AMBIENT_SCALE = 1.6f
private val AMBIENT_BLUR = WSTokens.Space.xl * 1.75f
private const val AMBIENT_SHADE = 0.32f
