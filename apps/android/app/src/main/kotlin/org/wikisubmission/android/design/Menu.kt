package org.wikisubmission.android.design

import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import org.wikisubmission.android.R
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * The rows of a menu, as the system's menus set theirs on iOS: a section's name small above its
 * rows, apart from the section before under a hairline; each row its glyph and its name, a choice
 * marked by the check at its trailing end; a row that opens a list of choices names the choice
 * it holds and opens the list in place beneath it.
 */
@Composable
fun MenuSection(title: String?, content: @Composable () -> Unit) {
  Column(Modifier.fillMaxWidth()) {
    Box(Modifier.fillMaxWidth().height(WSTokens.hairline).background(WSTokens.Color.hairline1.color))
    if (title != null) {
      RoleText(
        title,
        WSTokens.Role.caption,
        Modifier.padding(start = WSTokens.Space.md, end = WSTokens.Space.md, top = WSTokens.Space.sm).semantics { heading() },
        tone = WSTokens.Color.ink3,
      )
    }
    content()
  }
}

/**
 * A choice in a menu, on or off: its glyph, its name with its `tag` as a pill beside it where it has
 * one (heard as `heard`), and the check while it is on.
 */
@Composable
fun MenuChoice(
  label: String,
  @DrawableRes glyph: Int?,
  on: Boolean,
  onClick: () -> Unit,
  indent: Boolean = false,
  tag: String? = null,
  heard: String? = null,
  leading: (@Composable () -> Unit)? = null,
) {
  MenuRow(
    label,
    glyph,
    onClick,
    Modifier.semantics { toggleableState = ToggleableState(on) },
    role = Role.Checkbox,
    indent = indent,
    tag = tag,
    heard = heard,
    leading = leading,
  ) {
    if (on) Icon(painterResource(R.drawable.check), contentDescription = null, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.accent.color)
  }
}

/** A row that opens its list of choices in place beneath it, named by the choice it holds. */
@Composable
fun MenuDisclosure(label: String, @DrawableRes glyph: Int?, open: Boolean, onToggle: () -> Unit, content: @Composable () -> Unit) {
  val state = androidx.compose.ui.res.stringResource(if (open) R.string.expanded else R.string.collapsed)
  MenuRow(label, glyph, onToggle, Modifier.semantics { stateDescription = state }) {
    Icon(
      painterResource(R.drawable.chevron_forward),
      contentDescription = null,
      Modifier.size(WSTokens.Icon.md).rotate(if (open) 90f else 0f),
      tint = WSTokens.Color.ink3.color,
    )
  }
  if (open) Column(Modifier.fillMaxWidth()) { content() }
}

/** A menu's row: a hit tall, the glyph (or a picture, as `leading`) at its leading end, the name, and what stands at its trailing end. */
@Composable
fun MenuRow(
  label: String,
  @DrawableRes glyph: Int?,
  onClick: () -> Unit,
  modifier: Modifier = Modifier,
  role: Role = Role.Button,
  indent: Boolean = false,
  tag: String? = null,
  heard: String? = null,
  leading: (@Composable () -> Unit)? = null,
  trailing: @Composable () -> Unit = {},
) {
  Row(
    modifier.fillMaxWidth()
      .padding(horizontal = WSTokens.Space.xs)
      .rowPress(role = role, bleeds = false, onClick = onClick)
      .heightIn(min = WSTokens.Space.hit)
      .padding(start = if (indent) WSTokens.Space.lg else WSTokens.Space.sm, end = WSTokens.Space.sm),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    leading?.invoke()
    if (glyph != null) Icon(painterResource(glyph), contentDescription = null, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink1.color)
    if (tag == null) {
      RoleText(label, WSTokens.Role.body, Modifier.weight(1f))
    } else {
      Row(
        Modifier.weight(1f).clearAndSetSemantics { contentDescription = heard ?: "$label, $tag" },
        horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
        verticalAlignment = Alignment.CenterVertically,
      ) {
        RoleText(label, WSTokens.Role.body, Modifier.weight(1f, fill = false), maxLines = 1)
        TagPill(tag)
      }
    }
    trailing()
  }
}
