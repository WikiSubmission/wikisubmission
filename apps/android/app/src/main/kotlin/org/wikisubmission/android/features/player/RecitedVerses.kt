package org.wikisubmission.android.features.player

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.LayoutDirection
import kotlinx.coroutines.flow.filter
import org.wikisubmission.android.R
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.features.quran.Directed
import org.wikisubmission.android.features.quran.Translation
import org.wikisubmission.tokens.WSTokens

/**
 * One verse as Now Playing follows it: its number, the reader's words, and beneath them the words
 * as they are recited where that is another language (the Arabic, or a translation).
 */
data class RecitedVerse(val number: Int, val body: String, val recited: String?, val recitedArabic: Boolean, val recitedIn: Translation?)

/**
 * A recitation's verses in Now Playing, as the iOS app's `TranscriptView` holds them, the way Music
 * shows a song's lyrics while it is sung: the verse recited in the first ink, the rest held back,
 * the list following the verse with its top a third of the way down; the head and foot fade. A tap
 * recites from that verse. Moving the list by hand stops it following for a few seconds, so a verse
 * further on can be found and tapped.
 */
@Composable
fun RecitedVerses(verses: List<RecitedVerse>, current: Int?, translation: Translation, modifier: Modifier = Modifier, choose: (RecitedVerse) -> Unit) {
  val list = rememberLazyListState()
  var touched by remember { mutableLongStateOf(0L) }
  var following by remember { mutableLongStateOf(0L) }
  // A move the list did not make itself is a hand's.
  LaunchedEffect(list) {
    snapshotFlow { list.isScrollInProgress }.filter { it }.collect {
      if (System.currentTimeMillis() - following > FOLLOW_MS) touched = System.currentTimeMillis()
    }
  }
  LaunchedEffect(current, verses.size) {
    val at = current ?: return@LaunchedEffect
    if (System.currentTimeMillis() - touched < REST_MS) return@LaunchedEffect
    val room = list.layoutInfo.viewportSize.height
    following = System.currentTimeMillis()
    if (room == 0) list.scrollToItem(at) else list.animateScrollToItem(at, -(room * THIRD).toInt())
  }
  LazyColumn(
    modifier.fillMaxWidth().softEnds(),
    state = list,
    contentPadding = PaddingValues(top = WSTokens.Space.md, bottom = WSTokens.Space.xl),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
  ) {
    itemsIndexed(verses, key = { _, verse -> verse.number }) { index, verse ->
      val ink = if (index == current) WSTokens.Color.ink1 else WSTokens.Color.ink3
      val hint = if (verse.number == 0) stringResource(R.string.recites_from_basmalah) else stringResource(R.string.recites_from_verse, verse.number)
      Column(
        Modifier.fillMaxWidth().clickable(onClickLabel = hint, role = Role.Button) {
          touched = 0L
          choose(verse)
        },
        verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
      ) {
        Directed(translation) { RoleText(verse.body, WSTokens.Role.heading, Modifier.fillMaxWidth(), tone = ink) }
        val recited = verse.recited
        if (recited != null) {
          if (verse.recitedArabic) {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
              RoleText(recited, WSTokens.Role.arabic, Modifier.fillMaxWidth(), tone = ink)
            }
          } else {
            Directed(verse.recitedIn ?: translation) { RoleText(recited, WSTokens.Role.lead, Modifier.fillMaxWidth(), tone = ink) }
          }
        }
      }
    }
  }
}

/**
 * What scrolls in the artwork's place in Now Playing (verses, lyrics, the queue), faded where it
 * runs out from under the heading and into the scrubber, so no line is cut, as the iOS app's
 * `softEnds`. It reaches up into the gap under the heading by the room its content leaves at the
 * head, so the first line stands one gap below the heading.
 */
internal fun Modifier.softEnds(): Modifier =
  layout { measurable, constraints ->
    val rise = WSTokens.Space.md.roundToPx()
    val height = constraints.maxHeight
    val placeable = measurable.measure(constraints.copy(minHeight = height + rise, maxHeight = height + rise))
    layout(placeable.width, height) { placeable.place(0, -rise) }
  }.graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen).drawWithContent {
    drawContent()
    drawRect(
      Brush.verticalGradient(0f to Color.Transparent, HEAD to Color.Black, 1f - FOOT to Color.Black, 1f to Color.Transparent),
      blendMode = BlendMode.DstIn,
    )
  }

/** Where a verse's top stands, a third of the way down, and the fades at the head and foot. */
private const val THIRD = 0.3f
private const val HEAD = 0.04f
private const val FOOT = 0.1f

/** How long a hand on the list keeps it from following, and how long the list's own glide lasts. */
private const val REST_MS = 4_000L
private const val FOLLOW_MS = 600L
