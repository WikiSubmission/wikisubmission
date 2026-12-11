package org.wikisubmission.android.design

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import org.wikisubmission.android.R
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color
import org.wikisubmission.tokens.style

/**
 * A search field, as the system's stands on iOS: a capsule on the fill, the magnifier at its
 * leading end, the prompt in the third ink while it is empty, and a way to clear it once it is
 * not. The keyboard's own key submits.
 */
@Composable
fun SearchField(
  value: String,
  onValue: (String) -> Unit,
  prompt: String,
  onSubmit: () -> Unit,
  modifier: Modifier = Modifier,
  focus: FocusRequester = FocusRequester(),
) {
  Row(
    modifier.fillMaxWidth()
      .heightIn(min = WSTokens.Space.hit)
      .clip(CircleShape)
      .background(WSTokens.Color.fill.color)
      .padding(start = WSTokens.Space.sm),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Icon(painterResource(R.drawable.search), contentDescription = null, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink3.color)
    Box(Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
      if (value.isEmpty()) RoleText(prompt, WSTokens.Role.body, tone = WSTokens.Color.ink3, maxLines = 1)
      BasicTextField(
        value,
        onValue,
        Modifier.fillMaxWidth().focusRequester(focus),
        singleLine = true,
        textStyle = WSTokens.Role.body.style().copy(color = WSTokens.Color.ink1.color),
        cursorBrush = SolidColor(WSTokens.Color.accent.color),
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
        keyboardActions = KeyboardActions(onSearch = { onSubmit() }),
      )
    }
    if (value.isNotEmpty()) {
      IconButton(onClick = { onValue("") }) {
        Icon(painterResource(R.drawable.close), stringResource(R.string.clear_search), Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink3.color)
      }
    } else {
      Box(Modifier.size(WSTokens.Space.sm))
    }
  }
}
