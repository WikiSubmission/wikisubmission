package org.wikisubmission.android.design

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import org.wikisubmission.tokens.WSTokens

/**
 * A section's title in a list, as the iOS app's `SectionTitle`: the label role, the set's count
 * after it in the third ink where it has one, and what else it offers at its trailing end.
 */
@Composable
fun SectionTitle(text: String, count: Int? = null, modifier: Modifier = Modifier, trailing: @Composable () -> Unit = {}) {
  Row(
    modifier.fillMaxWidth().padding(top = WSTokens.Space.sm, bottom = WSTokens.Space.xs).semantics(mergeDescendants = true) { heading() },
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    RoleText(text, WSTokens.Role.label)
    if (count != null) RoleText(count.toString(), WSTokens.Role.label, tone = WSTokens.Color.ink3, features = "tnum")
    Box(Modifier.weight(1f))
    trailing()
  }
}
