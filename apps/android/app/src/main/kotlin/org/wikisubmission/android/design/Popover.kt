package org.wikisubmission.android.design

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupProperties
import org.wikisubmission.tokens.WSTokens

/** The most of the screen's height a menu takes before it scrolls. */
private const val MENU_SHARE = 0.72f

/** A menu's width, as the system's own menus stand on iOS. */
val MenuWidth: Dp = 250.dp // tokens-allow: the system menu's width, as the iOS app's menus take it

/** A list's popover, a menu's width and some ten rows, as the iOS app's `ChoiceList` stands. */
val PopoverWidth: Dp = 300.dp // tokens-allow: the iOS app's popover of choices
val PopoverHeight: Dp = 420.dp // tokens-allow: some ten rows, as the iOS app's popover holds

/**
 * What opens where it was asked for, over the page, as a popover or a menu opens on iOS: glass
 * with the sheet's corners, beneath the thing that opened it, at its leading or trailing edge.
 * A tap outside or Back closes it. Shown only while `open`; the caller places it inside the
 * thing it opens from, `below` its height. Opened from the foot of the screen it stands `above`
 * the thing instead, as the system's menus open upward there.
 */
@Composable
fun Popover(
  open: Boolean,
  onClose: () -> Unit,
  width: Dp,
  trailing: Boolean = false,
  below: Dp = WSTokens.Space.hit,
  scrolls: Boolean = false,
  above: Boolean = false,
  content: @Composable () -> Unit,
) {
  if (!open) return
  val shape = RoundedCornerShape(WSTokens.Radius.sheet)
  // The glass's lift needs room in the popup's own window, or the window cuts it off.
  val room = WSTokens.Space.md
  val rise = if (above) room - WSTokens.Space.xs - below else below - room + WSTokens.Space.xs
  val shift = with(LocalDensity.current) { IntOffset((if (trailing) room else -room).roundToPx(), rise.roundToPx()) }
  Popup(
    alignment =
      when {
        above && trailing -> Alignment.BottomEnd
        above -> Alignment.BottomStart
        trailing -> Alignment.TopEnd
        else -> Alignment.TopStart
      },
    offset = shift,
    onDismissRequest = onClose,
    properties = PopupProperties(focusable = true),
  ) {
    Box(Modifier.padding(room)) {
      Box(Modifier.width(width).floatingGlass(shape).clip(shape)) {
        // A menu taller than the room below its button scrolls within it, as the system's do.
        if (scrolls) {
          val room = (LocalConfiguration.current.screenHeightDp * MENU_SHARE).dp
          Column(Modifier.heightIn(max = room).verticalScroll(rememberScrollState())) { content() }
        } else {
          // Rows stand one under another however the menu gives them.
          Column { content() }
        }
      }
    }
  }
}
