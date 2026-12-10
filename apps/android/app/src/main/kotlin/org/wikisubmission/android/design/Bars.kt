package org.wikisubmission.android.design

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.add
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Scaffold
import androidx.compose.material3.ScaffoldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import org.wikisubmission.android.R
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * The room a screen stands in can open Settings and Search from its bar, as every room's bar
 * does in the iOS app. The frame provides both.
 */
class Frame(val openSettings: () -> Unit, val openSearch: () -> Unit, val tabBarSpace: Dp)

val LocalFrame = compositionLocalOf { Frame(openSettings = {}, openSearch = {}, tabBarSpace = WSTokens.Space.hitLg) }

/**
 * A screen in a room: its bar over the content, which passes beneath it, and the room for the
 * floating tab bar at its foot, so the last row scrolls clear of it.
 */
@Composable
fun RoomScaffold(bar: @Composable () -> Unit, content: @Composable (PaddingValues) -> Unit) {
  Scaffold(
    topBar = bar,
    containerColor = WSTokens.Color.page.color,
    contentWindowInsets = ScaffoldDefaults.contentWindowInsets.add(WindowInsets(bottom = LocalFrame.current.tabBarSpace)),
    content = content,
  )
}

/**
 * A room's bar, as the iOS app's rooms set theirs: the room's title large at the leading end and
 * the person's avatar at the trailing end on the same row, which opens Settings, the room's own
 * buttons in one capsule of glass before it. Explore has no title; its opening is its heading.
 */
@Composable
fun RoomBar(title: String?, actions: (@Composable RowScope.() -> Unit)? = null) {
  BarRow {
    Box(Modifier.weight(1f)) {
      if (!title.isNullOrEmpty()) {
        RoleText(title, WSTokens.Role.title, Modifier.semantics { heading() }, maxLines = 1)
      }
    }
    actions?.let { BarGroup(it) }
    SettingsButton()
  }
}

/**
 * The bar of a screen pushed in a room: Back as a round glass button at the leading end, the
 * screen's name beside it, its own buttons at the trailing end.
 */
@Composable
fun StackBar(onBack: () -> Unit, title: @Composable () -> Unit, actions: (@Composable RowScope.() -> Unit)? = null) {
  BarRow {
    Box(Modifier.size(WSTokens.Space.hit).clip(CircleShape).floatingGlass(CircleShape)) {
      BarGlyph(R.drawable.chevron_back, stringResource(R.string.back), onBack)
    }
    Box(Modifier.weight(1f)) { title() }
    actions?.let { BarGroup(it) }
  }
}

/**
 * The bar's row on the page's own ground, fading into the content beneath it over a step of
 * space, as the iOS app's bar lets the scroll's edge soften under it.
 */
@Composable
private fun BarRow(content: @Composable RowScope.() -> Unit) {
  val page = WSTokens.Color.page.color
  val fade = WSTokens.Space.md
  Row(
    Modifier.fillMaxWidth()
      .drawBehind {
        drawRect(page)
        drawRect(
          Brush.verticalGradient(listOf(page, Color.Transparent), startY = size.height, endY = size.height + fade.toPx()),
          topLeft = Offset(0f, size.height),
          size = Size(size.width, fade.toPx()),
        )
      }
      .statusBarsPadding()
      .padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.xs),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
    content = content,
  )
}

/** A bar's buttons together in one capsule of glass, as the system groups them on iOS 26. */
@Composable
private fun RowScope.BarGroup(actions: @Composable RowScope.() -> Unit) {
  Row(
    Modifier.clip(CircleShape).floatingGlass(CircleShape),
    verticalAlignment = Alignment.CenterVertically,
    content = actions,
  )
}

/** A glyph in a bar that acts, the size of a hit, in the first ink. */
@Composable
fun BarGlyph(@DrawableRes glyph: Int, label: String, onClick: () -> Unit) {
  Box(
    Modifier.size(WSTokens.Space.hit).clip(CircleShape).clickable(onClickLabel = label, role = Role.Button, onClick = onClick),
    contentAlignment = Alignment.Center,
  ) {
    Icon(painterResource(glyph), contentDescription = label, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink1.color)
  }
}

/**
 * Settings, from the person: the person's glyph on a round fill while no one is signed in, one
 * size in every room and bare of the bar's glass, so it stands in the same place on each tab.
 */
@Composable
private fun SettingsButton() {
  val frame = LocalFrame.current
  val label = stringResource(R.string.settings)
  Box(
    Modifier.size(WSTokens.Space.hit)
      .clip(CircleShape)
      .background(WSTokens.Color.fill2.color)
      .clickable(onClickLabel = label, role = Role.Button, onClick = frame.openSettings),
    contentAlignment = Alignment.Center,
  ) {
    Icon(painterResource(R.drawable.person), contentDescription = label, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink1.color)
  }
}
