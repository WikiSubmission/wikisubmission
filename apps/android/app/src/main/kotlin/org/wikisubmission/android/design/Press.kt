package org.wikisubmission.android.design

import androidx.compose.foundation.clickable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import org.wikisubmission.tokens.WSTokens

/**
 * A row that acts, pressed: the system's highlight drawn inside the row's rounded corners, as the
 * site's hover and the iOS app's rows are rounded, never the square a bare `clickable` paints.
 * Every row that opens or chooses something takes it, so none is left square.
 */
fun Modifier.rowPress(onClickLabel: String? = null, role: Role? = Role.Button, onClick: () -> Unit): Modifier =
  this.clip(RoundedCornerShape(WSTokens.Radius.control)).clickable(onClickLabel = onClickLabel, role = role, onClick = onClick)
