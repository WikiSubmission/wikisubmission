package org.wikisubmission.android.features.practices

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import org.wikisubmission.android.R
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/** The tip as one of the page's cards (`PrayerWidgetTip` decides when it shows). */
@Composable
internal fun TipCard(pins: Boolean, add: () -> Unit, close: () -> Unit) {
  Column(
    Modifier.fillMaxWidth().glassSurface().padding(WSTokens.Space.md),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      Icon(painterResource(R.drawable.tip_glyph), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
      RoleText(stringResource(R.string.pw_tip).uppercase(), WSTokens.Role.labelSm, Modifier.weight(1f).semantics { heading() }, tone = WSTokens.Color.ink2)
      // Its target is a small hit square; the header stays a label's height, the target overlapping the card's padding.
      Box(
        Modifier.size(WSTokens.Space.hitSm).clip(CircleShape).clickable(onClickLabel = stringResource(R.string.close), role = Role.Button, onClick = close),
        contentAlignment = Alignment.Center,
      ) {
        Icon(painterResource(R.drawable.close), contentDescription = stringResource(R.string.close), Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
      }
    }
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
      Column(Modifier.weight(1f).semantics(mergeDescendants = true) {}) {
        RoleText(stringResource(R.string.pw_tip_title), WSTokens.Role.label, weight = FontWeight.SemiBold)
        RoleText(stringResource(R.string.pw_tip_steps), WSTokens.Role.subhead, tone = WSTokens.Color.ink2)
      }
      Icon(painterResource(R.drawable.widget_glyph), contentDescription = null, Modifier.size(WSTokens.Icon.lg), tint = WSTokens.Color.ink2.color)
    }
    if (pins) GlassAction(stringResource(R.string.pw_add), R.drawable.add_glyph, add)
  }
}
