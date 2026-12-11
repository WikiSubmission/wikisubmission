package org.wikisubmission.android.app

import org.wikisubmission.android.design.drawnHead
import org.wikisubmission.android.design.GlobeBackdrop
import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import org.wikisubmission.android.R
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.LocalFrame
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomBar
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.floatingGlass
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * The app's rooms, the tab bar's, in the iOS app's order: Explore first and the default, Search
 * last and set apart at the trailing end, as the system's search tab is there. Each keeps its own
 * stack, so a tab returns to where the person left it. Settings is no room: it opens from the
 * person's avatar on every room's bar.
 */
enum class Room(@StringRes val title: Int, @DrawableRes val glyph: Int) {
  Explore(R.string.explore, R.drawable.explore),
  Quran(R.string.quran, R.drawable.book),
  Practices(R.string.practices, R.drawable.favorite),
  Music(R.string.music, R.drawable.music_note),
  Search(R.string.search, R.drawable.search),
}

/** The tab bar's height: a hit and a step, as the iOS 26 bar stands. */
val TabBarHeight: Dp = WSTokens.Space.hitLg + WSTokens.Space.sm

/** What the content leaves clear at its foot for the floating tab bar. */
val TabBarSpace: Dp = TabBarHeight + WSTokens.Space.xs

/**
 * The tab bar as the iOS app's floats on iOS 26: the rooms in one capsule of glass over the
 * content, the chosen one in the accent on a fill, and Search on a round glass of its own at the
 * trailing end. The change of room is felt as a selection.
 */
@Composable
fun TabBar(current: Room, onRoom: (Room) -> Unit, modifier: Modifier = Modifier) {
  val haptics = LocalHapticFeedback.current
  val choose = { room: Room ->
    if (room != current) haptics.performHapticFeedback(HapticFeedbackType.SegmentTick)
    onRoom(room)
  }
  Row(
    modifier.fillMaxWidth()
      .navigationBarsPadding()
      .padding(horizontal = WSTokens.Space.pageMargin)
      .padding(bottom = WSTokens.Space.xs)
      .selectableGroup(),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    Row(
      Modifier.weight(1f).height(TabBarHeight).floatingGlass(CircleShape).padding(WSTokens.Space.xs / 2),
    ) {
      for (room in Room.entries.filter { it != Room.Search }) {
        Tab(room, selected = room == current, Modifier.weight(1f).fillMaxHeight(), onClick = { choose(room) })
      }
    }
    Box(Modifier.size(TabBarHeight).floatingGlass(CircleShape).padding(WSTokens.Space.xs / 2)) {
      Tab(Room.Search, selected = current == Room.Search, Modifier.fillMaxSize(), named = false, onClick = { choose(Room.Search) })
    }
  }
}

/** A tab: its glyph over its name, in the accent on a fill while chosen, in the first ink otherwise. */
@Composable
private fun Tab(room: Room, selected: Boolean, modifier: Modifier, named: Boolean = true, onClick: () -> Unit) {
  val tone = if (selected) WSTokens.Color.accent else WSTokens.Color.ink1
  val title = stringResource(room.title)
  Column(
    modifier.clip(CircleShape)
      .then(if (selected) Modifier.background(WSTokens.Color.fill.color) else Modifier)
      .selectable(selected = selected, role = Role.Tab, onClick = onClick),
    verticalArrangement = Arrangement.Center,
    horizontalAlignment = Alignment.CenterHorizontally,
  ) {
    Icon(
      painterResource(room.glyph),
      contentDescription = if (named) null else title,
      Modifier.size(WSTokens.Icon.lg),
      tint = tone.color,
    )
    if (named) {
      RoleText(title, WSTokens.Role.badge, tone = tone, weight = FontWeight.SemiBold, align = TextAlign.Center, maxLines = 1)
    }
  }
}

/**
 * A room the Android app has no screens for yet: its bar, and one line saying so, on the card the
 * iOS app's empty states stand on. Explore has no title, as in the iOS app.
 */
@Composable
fun UnbuiltRoom(room: Room) {
  val name = stringResource(room.title)
  val frame = LocalFrame.current
  RoomScaffold(
    bar = {
      RoomBar(
        title = if (room == Room.Explore) null else name,
        actions =
          if (room == Room.Explore) {
            { BarGlyph(R.drawable.search, stringResource(R.string.search), onClick = frame.openSearch) }
          } else {
            null
          },
        ground = room != Room.Explore,
      )
    },
  ) { padding ->
    // Explore opens on the meridians, as the iOS app's does, reaching up under the bar and the
    // status bar so the globe runs off the top of the screen.
    if (room == Room.Explore) {
      GlobeBackdrop(Modifier.fillMaxWidth().height(WSTokens.Figure.hero * 2).drawnHead(padding.calculateTopPadding(), WSTokens.Figure.hero * 0.6f) { 0f }, prominence = 1.6f)
    }
    Box(Modifier.fillMaxSize().padding(padding).padding(WSTokens.Space.pageMargin), contentAlignment = Alignment.TopCenter) {
      EmptyState(stringResource(R.string.room_not_built, name))
    }
  }
}
