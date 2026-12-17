package org.wikisubmission.android.design

import android.app.Activity
import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.features.account.LocalAccount
import org.wikisubmission.android.features.account.Avatar
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.Column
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
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.core.view.WindowCompat
import org.wikisubmission.android.R
import org.wikisubmission.tokens.LocalDarkAppearance
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * The room a screen stands in can open Settings and Search from its bar, as every room's bar
 * does in the iOS app. The frame provides both.
 */
/**
 * What every screen may ask of the frame: Settings, Search, a search run again, the tab bar's
 * room, and the tab bar with what plays stepping aside (`hideBars`), as the iOS app's tab bar does
 * while verses are chosen, so the bar at the foot stands clear.
 */
class Frame(
  val openSettings: () -> Unit,
  val openSearch: () -> Unit,
  val tabBarSpace: Dp,
  val runSearch: (String) -> Unit = {},
  val hideBars: (Boolean) -> Unit = {},
  /** Whether the bell stands: while Notices holds a notice or an edition of What's New. */
  val bellShown: @Composable () -> Boolean = { false },
  /** The bell that opens Notices, its dot while something there is not yet seen. */
  val bell: @Composable () -> Unit = {},
)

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
 * What stands under the title as part of the bar (`below`), as Search's field, takes the bar's
 * ground.
 */
@Composable
fun RoomBar(
  title: String?,
  actions: (@Composable RowScope.() -> Unit)? = null,
  ground: Boolean = true,
  /** Whether the bar carries Notices' bell, as the rooms of every day do (Explore, the Quran, Practices). */
  notices: Boolean = false,
  below: (@Composable () -> Unit)? = null,
) {
  val frame = LocalFrame.current
  val bell = notices && frame.bellShown()
  BarRow(ground = ground, below = below) {
    Box(Modifier.weight(1f)) {
      if (!title.isNullOrEmpty()) {
        RoleText(title, WSTokens.Role.title, Modifier.semantics { heading() }, maxLines = 1)
      }
    }
    if (bell || actions != null) {
      BarGroup {
        if (bell) frame.bell()
        actions?.invoke(this)
      }
    }
    SettingsButton()
  }
}

/**
 * The bar of a screen pushed in a room: Back as a round glass button at the leading end, the
 * screen's name beside it, its own buttons at the trailing end, after a choice of views where it has
 * one (`views`, a `Segmented`, which is its own glass). What stands under the name as part of the bar
 * (`below`), as a search opened from its button, takes the bar's ground. Over a cover (`overCover`), as
 * the iOS app's bar stands over a page's painting, it lays no ground, its glass and the status
 * bar take the dark appearance, and the name waits until the cover's own has passed beneath it.
 */
@Composable
fun StackBar(
  onBack: () -> Unit,
  title: @Composable () -> Unit,
  actions: (@Composable RowScope.() -> Unit)? = null,
  overCover: Boolean = false,
  /** In a sheet, the way out closes it, as Close does on iOS, rather than stepping back. */
  close: Boolean = false,
  views: (@Composable () -> Unit)? = null,
  below: (@Composable () -> Unit)? = null,
) {
  StatusBarsOnDark(overCover)
  CompositionLocalProvider(LocalDarkAppearance provides (overCover || LocalDarkAppearance.current)) {
    BarRow(ground = !overCover, below = below) {
      Box(Modifier.size(WSTokens.Space.hit).clip(CircleShape).floatingGlass(CircleShape)) {
        BarGlyph(if (close) R.drawable.close else R.drawable.chevron_back, stringResource(if (close) R.string.close else R.string.back), onClick = onBack)
      }
      Box(
        Modifier.weight(1f)
          .alpha(if (overCover) 0f else 1f)
          .then(if (overCover) Modifier.clearAndSetSemantics {} else Modifier),
      ) {
        title()
      }
      views?.invoke()
      actions?.let { BarGroup(it) }
    }
  }
}

/**
 * The status bar's icons drawn light while a dark cover stands under them, and given back to the
 * appearance's own when it leaves.
 */
@Composable
private fun StatusBarsOnDark(dark: Boolean) {
  val view = LocalView.current
  val appearanceDark = LocalDarkAppearance.current
  DisposableEffect(view, dark, appearanceDark) {
    val window = (view.context as? Activity)?.window
    val bars = window?.let { WindowCompat.getInsetsController(it, view) }
    bars?.isAppearanceLightStatusBars = !(dark || appearanceDark)
    onDispose { bars?.isAppearanceLightStatusBars = !appearanceDark }
  }
}

/**
 * The bar's row on the page's own ground, which ends in a clean edge: a fade beneath it read as a
 * shadow over the content passing under it.
 */
@Composable
private fun BarRow(ground: Boolean = true, below: (@Composable () -> Unit)? = null, content: @Composable RowScope.() -> Unit) {
  val page = WSTokens.Color.page.color
  // A room opening on a drawing lays its ground only once the page has moved beneath the bar.
  val laid by animateFloatAsState(if (ground) 1f else 0f, tween(WSTokens.Motion.Duration.fast), label = "ground")
  Column(
    Modifier.fillMaxWidth()
      .drawBehind { if (laid > 0f) drawRect(page, alpha = laid) }
      .statusBarsPadding()
      .then(if (below != null) Modifier.padding(bottom = WSTokens.Space.sm) else Modifier),
  ) {
    Row(
      Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.xs),
      horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
      verticalAlignment = Alignment.CenterVertically,
      content = content,
    )
    below?.invoke()
  }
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

/**
 * A glyph in a bar that acts, the size of a hit, in the first ink or the `tint` given it, as the
 * chat's usage gauge in its level's tone; in the third while it cannot act (`enabled`), as a step
 * past the last verse.
 */
@Composable
fun BarGlyph(@DrawableRes glyph: Int, label: String, enabled: Boolean = true, tint: org.wikisubmission.tokens.Tone? = null, onClick: () -> Unit) {
  Box(
    Modifier.size(WSTokens.Space.hit).clip(CircleShape).clickable(enabled = enabled, onClickLabel = label, role = Role.Button, onClick = onClick),
    contentAlignment = Alignment.Center,
  ) {
    val ink = if (!enabled) WSTokens.Color.ink3 else tint ?: WSTokens.Color.ink1
    Icon(painterResource(glyph), contentDescription = label, Modifier.size(WSTokens.Icon.md), tint = ink.color)
  }
}

/**
 * Settings, from the person: their avatar, or the person's glyph on the same round fill when no
 * one is signed in, one size in every room and bare of the bar's glass, so it stands in the same
 * place on each tab and reads as theirs.
 */
@Composable
private fun SettingsButton() {
  val frame = LocalFrame.current
  val label = stringResource(R.string.settings)
  val user by LocalAccount.current.user.collectAsStateWithLifecycle()
  Box(
    Modifier.size(WSTokens.Space.hit)
      .clip(CircleShape)
      .background(WSTokens.Color.fill2.color)
      .clickable(onClickLabel = label, role = Role.Button, onClick = frame.openSettings),
    contentAlignment = Alignment.Center,
  ) {
    if (user != null) {
      Avatar(WSTokens.Space.hit, ringed = false)
    } else {
      Icon(painterResource(R.drawable.person), contentDescription = label, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink1.color)
    }
  }
}

/**
 * A sheet's bar, as the iOS app's inline title: what closes or steps at either end, and the title,
 * with a line beneath it where there is one, at the sheet's middle. Each end is as wide as two
 * glyphs, so the title stands centered whatever either end holds.
 */
@Composable
fun SheetBar(
  title: String,
  subtitle: String? = null,
  leading: @Composable RowScope.() -> Unit = {},
  trailing: @Composable RowScope.() -> Unit = {},
) {
  val side = Modifier.width(WSTokens.Space.hit * 2)
  Row(
    Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.xs),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Row(side, verticalAlignment = Alignment.CenterVertically, content = leading)
    Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
      RoleText(title, WSTokens.Role.label, Modifier.semantics { heading() }, weight = FontWeight.SemiBold, align = TextAlign.Center, maxLines = 1)
      if (!subtitle.isNullOrEmpty()) RoleText(subtitle, WSTokens.Role.caption, tone = WSTokens.Color.ink2, align = TextAlign.Center, maxLines = 1)
    }
    Row(side, horizontalArrangement = Arrangement.End, verticalAlignment = Alignment.CenterVertically, content = trailing)
  }
}

/**
 * A word in a bar that acts, as a sheet's Done: the first ink, semibold, a hit tall; in the third
 * while it cannot act (`enabled`), as Save before anything changed.
 */
@Composable
fun BarWord(label: String, onClick: () -> Unit, enabled: Boolean = true) {
  Box(
    Modifier.height(WSTokens.Space.hit)
      .clip(CircleShape)
      .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
      .padding(horizontal = WSTokens.Space.sm),
    contentAlignment = Alignment.Center,
  ) {
    RoleText(label, WSTokens.Role.label, tone = if (enabled) WSTokens.Color.ink1 else WSTokens.Color.ink3, weight = FontWeight.SemiBold, maxLines = 1)
  }
}
