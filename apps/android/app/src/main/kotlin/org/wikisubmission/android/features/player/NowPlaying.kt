package org.wikisubmission.android.features.player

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
import androidx.compose.runtime.getValue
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
import org.wikisubmission.android.design.MenuWidth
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
 * app's does; closed, they stay closed while the sheet stands.
 */
@Composable
fun NowPlaying(catalog: Catalog, onReader: (VerseKey) -> Unit, onClose: () -> Unit) {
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
  Sheet(onDismiss = onClose, detents = Detents.Large) {
    Column(
      Modifier.fillMaxWidth().fillMaxHeight().padding(horizontal = WSTokens.Space.sheetMargin),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
    ) {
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
      } else {
        Artwork(item, WSTokens.Figure.hero, Modifier.align(Alignment.CenterHorizontally).scale(rest))
        Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 2)) {
          RoleText(item.title, WSTokens.Role.heading, weight = FontWeight.SemiBold, maxLines = 1)
          RoleText(sura, WSTokens.Role.body, tone = WSTokens.Color.ink2, maxLines = 1)
        }
      }
      Scrubber(clock.first, clock.second, player::seek)
      Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
        Glyph(R.drawable.previous_glyph, stringResource(R.string.verse_before), WSTokens.Space.hitLg, player::back, mark = WSTokens.Space.lg)
        PlayPause(now.playing, now.loading, WSTokens.Space.hitLg, player::toggle, glyph = WSTokens.Space.xl)
        Glyph(R.drawable.next_glyph, stringResource(R.string.verse_after), WSTokens.Space.hitLg, player::forward, mark = WSTokens.Space.lg)
      }
      if (key != null) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
          // The sura's verses take the place a song's lyrics take, lit verse by verse.
          FootGlyph(R.drawable.quote_glyph, stringResource(R.string.verses), on = open) { showing = !open }
          ReciterButton(choices.reciter) { voice ->
            settings.update { it.copy(reciter = voice.id).showingLanguageOf(voice) }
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
      Spacer(Modifier.size(WSTokens.Space.md))
    }
  }
}

/**
 * The position as the iOS app's `Scrubber` draws it: a slim track that thickens under the finger,
 * the part played in the second ink (the first while held); a drag shows where it will land, and
 * lands when let go. The times either side beneath.
 */
@Composable
private fun Scrubber(elapsed: Double, duration: Double, seek: (Double) -> Unit) {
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
    Popover(open, onClose = { open = false }, width = MenuWidth, scrolls = true) {
      ReciterChoices(voices, chosen) {
        open = false
        choose(it)
      }
    }
  }
}

/** A quiet control at the foot: its glyph in the second ink, or on the first ink while on. */
@Composable
private fun FootGlyph(glyph: Int, label: String, on: Boolean, onClick: () -> Unit) {
  val shape = RoundedCornerShape(WSTokens.Radius.control)
  Box(
    Modifier.size(WSTokens.Space.hit)
      .clip(shape)
      .then(if (on) Modifier.background(WSTokens.Color.ink1.color) else Modifier)
      .semantics { selected = on }
      .clickable(onClickLabel = label, role = Role.Button, onClick = onClick),
    contentAlignment = Alignment.Center,
  ) {
    Icon(painterResource(glyph), contentDescription = label, Modifier.size(WSTokens.Icon.md), tint = (if (on) WSTokens.Color.page else WSTokens.Color.ink2).color)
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
