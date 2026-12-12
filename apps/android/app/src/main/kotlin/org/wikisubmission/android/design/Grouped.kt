package org.wikisubmission.android.design

import org.wikisubmission.tokens.style
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Switch
import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import org.wikisubmission.android.R
import org.wikisubmission.tokens.LocalDarkAppearance
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * The ground a grouped list stands on, as the iOS app's `groupedBackground`: the band's tone in
 * the light, the page's in the dark, so the panel's rows stand out from it in both.
 */
val groundOfGroups: Color
  @Composable get() = (if (LocalDarkAppearance.current) WSTokens.Color.page else WSTokens.Color.band).color

/**
 * A section of a grouped list, as the iOS app's inset grouped `Section`: its name above in the
 * third ink, its rows together on the panel's tone with a hairline between them, and a line
 * beneath where there is one. Off a grouped ground, on the page itself, its rows stand `solid`, as
 * the iOS app's `solidSurface`: the card's tone within a hairline rim, which keeps them apart from
 * a page of the same white.
 */
@Composable
fun GroupedSection(header: String? = null, footer: String? = null, solid: Boolean = false, rows: List<@Composable () -> Unit>) {
  Column(Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.md), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
    if (header != null) {
      RoleText(header, WSTokens.Role.subhead, Modifier.padding(horizontal = WSTokens.Space.md).semantics { heading() }, tone = WSTokens.Color.ink3)
    }
    val shape = RoundedCornerShape(WSTokens.Radius.card)
    val rim = if (solid) Modifier.border(WSTokens.hairline / 2, WSTokens.Color.hairline1.color, shape) else Modifier
    Column(Modifier.fillMaxWidth().clip(shape).background((if (solid) WSTokens.Color.card else WSTokens.Color.panel).color).then(rim)) {
      rows.forEachIndexed { index, row ->
        if (index > 0) HorizontalDivider(Modifier.padding(start = WSTokens.Space.md), thickness = WSTokens.hairline, color = WSTokens.Color.hairline1.color)
        row()
      }
    }
    if (footer != null) {
      RoleText(footer, WSTokens.Role.subhead, Modifier.padding(horizontal = WSTokens.Space.md), tone = WSTokens.Color.ink3)
    }
  }
}

/**
 * A row of a grouped list, as the iOS app's `SettingRow`: its glyph in the accent, its name, its
 * value in the third ink, and a chevron, or an arrow where it leaves the app; with no action, the
 * row only says its value. A way out (`tone`) sets its glyph and name in that ink, with no mark,
 * and so does a row that acts in place (`marked` off), as a share does.
 */
@Composable
fun GroupedRow(
  label: String,
  @DrawableRes glyph: Int? = null,
  value: String = "",
  leaves: Boolean = false,
  tone: Tone? = null,
  marked: Boolean = true,
  /** What stands before the chevron in place of a value: Notices' count of what is new. */
  badge: (@Composable () -> Unit)? = null,
  /** What a long press does, as Android keeps a row's other actions: its menu. */
  onLongClick: (() -> Unit)? = null,
  onClick: (() -> Unit)? = null,
) {
  Row(
    Modifier.fillMaxWidth()
      .then(
        when {
          onLongClick != null -> Modifier.combinedClickable(role = Role.Button, onLongClick = onLongClick, onClick = onClick ?: onLongClick)
          onClick != null -> Modifier.clickable(role = Role.Button, onClick = onClick)
          else -> Modifier
        },
      )
      .heightIn(min = WSTokens.Space.hit)
      .padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.xs),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    if (glyph != null) {
      Icon(painterResource(glyph), contentDescription = null, Modifier.size(WSTokens.Icon.md), tint = (tone ?: WSTokens.Color.accent).color)
    }
    // The name takes its own width first and the value the rest, ending at the chevron, so a long
    // value, a community's words, is cut short and the name always shows whole.
    RoleText(label, WSTokens.Role.body, if (value.isEmpty()) Modifier.weight(1f) else Modifier, tone = tone ?: WSTokens.Color.ink1, maxLines = 1)
    if (value.isNotEmpty()) RoleText(value, WSTokens.Role.body, Modifier.weight(1f), tone = WSTokens.Color.ink3, align = TextAlign.End, maxLines = 1)
    badge?.invoke()
    if (onClick != null && tone == null && marked) {
      Box(Modifier.size(WSTokens.Icon.sm), contentAlignment = Alignment.Center) {
        Icon(
          painterResource(if (leaves) R.drawable.leaves_glyph else R.drawable.chevron_forward),
          contentDescription = null,
          Modifier.size(WSTokens.Icon.sm),
          tint = WSTokens.Color.ink3.color,
        )
      }
    }
  }
}

/**
 * One choice of a list in a grouped section, as the iOS app's `ChoiceRows`: its words, a line
 * beneath where there is one, and the accent's check at the end of the chosen one. A press on the
 * chosen one lets it go, so a choice can be undone; the caller decides by `onClick`.
 */
@Composable
fun ChoiceRow(label: String, chosen: Boolean, onClick: () -> Unit, detail: String? = null, enabled: Boolean = true, badge: @Composable () -> Unit = {}) {
  Row(
    Modifier.fillMaxWidth()
      .selectable(selected = chosen, enabled = enabled, role = Role.RadioButton, onClick = onClick)
      .heightIn(min = WSTokens.Space.hit)
      .padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.xs),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Column(Modifier.weight(1f)) {
      Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalAlignment = Alignment.CenterVertically) {
        RoleText(label, WSTokens.Role.label, maxLines = 2)
        badge()
      }
      if (!detail.isNullOrEmpty()) RoleText(detail, WSTokens.Role.caption, tone = WSTokens.Color.ink3, maxLines = 1)
    }
    if (chosen) Icon(painterResource(R.drawable.check), contentDescription = null, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.accent.color)
  }
}

/**
 * A switch in a grouped section, as the iOS app's `Toggle` in a list: its glyph in the accent
 * where it has one, its name, a line beneath where there is one, and the switch at the end in the
 * accent while on. The whole row turns it. A way out (`tone`) sets its name and switch in that ink;
 * a row at rest (`enabled` off) dims and does not turn.
 */
@Composable
fun SwitchRow(
  label: String,
  on: Boolean,
  detail: String? = null,
  @DrawableRes glyph: Int? = null,
  enabled: Boolean = true,
  tone: Tone? = null,
  onToggle: () -> Unit,
) {
  val lead = tone ?: WSTokens.Color.accent
  Row(
    Modifier.fillMaxWidth()
      .toggleable(value = on, enabled = enabled, role = Role.Switch, onValueChange = { onToggle() })
      .heightIn(min = WSTokens.Space.hit)
      .padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.xs)
      .alpha(if (enabled) 1f else WSTokens.Opacity.disabled),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    if (glyph != null) {
      Icon(painterResource(glyph), contentDescription = null, Modifier.size(WSTokens.Icon.md), tint = lead.color)
    }
    Column(Modifier.weight(1f)) {
      RoleText(label, WSTokens.Role.body, tone = tone ?: WSTokens.Color.ink1)
      if (!detail.isNullOrEmpty()) RoleText(detail, WSTokens.Role.caption, tone = WSTokens.Color.ink3)
    }
    Switch(
      checked = on,
      onCheckedChange = null,
      enabled = enabled,
      colors =
        SwitchDefaults.colors(
          checkedTrackColor = lead.color,
          checkedBorderColor = lead.color,
          uncheckedTrackColor = WSTokens.Color.fill.color,
          uncheckedBorderColor = WSTokens.Color.fill.color,
          disabledCheckedTrackColor = lead.color,
          disabledCheckedBorderColor = lead.color,
          disabledUncheckedTrackColor = WSTokens.Color.fill.color,
          disabledUncheckedBorderColor = WSTokens.Color.fill.color,
        ),
    )
  }
}

/**
 * A field as a row of a grouped list, as a `TextField` stands in an iOS `Form`: the words typed in
 * the body role on the row's own ground, its name in the third ink until something is typed. A
 * note runs to several lines (`lines`), growing as it is written; a single line acts on Done.
 */
@Composable
fun FieldRow(
  value: String,
  onValue: (String) -> Unit,
  prompt: String,
  modifier: Modifier = Modifier,
  lines: IntRange = 1..1,
  enabled: Boolean = true,
  onDone: (() -> Unit)? = null,
) {
  val single = lines.last == 1
  BasicTextField(
    value,
    onValue,
    modifier.fillMaxWidth().heightIn(min = WSTokens.Space.hit),
    enabled = enabled,
    singleLine = single,
    minLines = lines.first,
    maxLines = lines.last,
    textStyle = WSTokens.Role.body.style().copy(color = (if (enabled) WSTokens.Color.ink1 else WSTokens.Color.ink3).color),
    cursorBrush = SolidColor(WSTokens.Color.accent.color),
    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = if (single) ImeAction.Done else ImeAction.Default),
    keyboardActions = KeyboardActions(onDone = { onDone?.invoke() }),
    decorationBox = { field ->
      Box(Modifier.padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.sm), contentAlignment = Alignment.CenterStart) {
        if (value.isEmpty()) RoleText(prompt, WSTokens.Role.body, tone = WSTokens.Color.ink3)
        field()
      }
    },
  )
}
