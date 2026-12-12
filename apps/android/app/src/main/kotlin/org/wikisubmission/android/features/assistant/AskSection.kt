package org.wikisubmission.android.features.assistant

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.R
import org.wikisubmission.android.app.WikiSubmissionApp
import org.wikisubmission.android.design.Backdrop
import org.wikisubmission.android.design.Bricks
import org.wikisubmission.android.design.Drawing
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.rowPress
import org.wikisubmission.tokens.LocalDarkAppearance
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * SubmissionAI's section on Explore, as the iOS app's `AskSection`: the way in, a card with the
 * sparkle and its name on the drawing, which says what the section is, so no heading stands over
 * it; then the day's questions in one row of outlined chips that drifts, a question pressed
 * waiting in the chat's field for the reader to send or change.
 */
@Composable
fun AskSection(onChat: (String?) -> Unit) {
  val app = LocalContext.current.applicationContext as WikiSubmissionApp
  val questions by app.chatQuestions.questions.collectAsStateWithLifecycle()
  // Dealt once in a new order for this showing of the section.
  val dealt = remember(questions) { questions.shuffled() }
  LaunchedEffect(Unit) { app.chatQuestions.load() }
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    WayCard(stringResource(R.string.ask_submission_ai), Modifier.padding(horizontal = WSTokens.Space.pageMargin)) { onChat(null) }
    if (dealt.isNotEmpty()) {
      val label = stringResource(R.string.questions_to_ask)
      Bricks(dealt, onPick = { onChat(it) }, Modifier.semantics { contentDescription = label }, rows = 1, outlined = true, glyph = R.drawable.sparkle_glyph)
    }
  }
}

/**
 * A way in, as the iOS app's `WayCard`: the sparkle and the name in the heading role on the
 * drawing, compact, a chevron at its end. The ground is the card washed with the accent in light,
 * where the drawing reads strong on it, and the page's black in dark, where its glow does.
 */
@Composable
internal fun WayCard(title: String, modifier: Modifier = Modifier, onClick: () -> Unit) {
  val dark = LocalDarkAppearance.current
  val shape = RoundedCornerShape(WSTokens.Radius.card)
  Box(
    modifier.fillMaxWidth()
      .heightIn(min = WSTokens.Space.hit * 2)
      .clip(shape)
      .background(if (dark) WSTokens.Color.page.color else WSTokens.Color.card.color)
      .then(if (dark) Modifier else Modifier.background(WSTokens.Color.accentWash.color))
      .border(WSTokens.hairline / 2, WSTokens.Color.hairline1.color, shape)
      .rowPress(role = Role.Button, bleeds = false, onClick = onClick),
    contentAlignment = Alignment.CenterStart,
  ) {
    Backdrop(Drawing.Flourish, Modifier.matchParentSize(), prominence = if (dark) 2.5f else 3f, fade = false)
    Row(
      Modifier.padding(horizontal = WSTokens.Space.md),
      horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Icon(painterResource(R.drawable.sparkle_glyph), contentDescription = null, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink1.color)
      RoleText(title, WSTokens.Role.heading, Modifier.weight(1f), maxLines = 1)
      Icon(painterResource(R.drawable.chevron_forward), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
    }
  }
}
