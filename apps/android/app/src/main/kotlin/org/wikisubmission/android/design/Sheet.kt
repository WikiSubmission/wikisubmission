package org.wikisubmission.android.design

import org.wikisubmission.tokens.color
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.LocalDarkAppearance
import org.wikisubmission.android.R
import kotlinx.coroutines.launch
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.draw.clip
import androidx.compose.ui.Alignment
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.clickable
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.BottomSheetDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.ModalBottomSheetProperties
import androidx.compose.material3.SheetValue
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color

/** The heights a sheet stands at, as the iOS app's `presentationDetents`. */
enum class Detents {
  /** Half the screen, pulled up to the whole: a sheet of something to read or study. */
  MediumLarge,

  /** The whole screen at once. */
  Large,
}

/**
 * A sheet, standing at the heights the iOS app gives the same sheet (`Detents`), never at the
 * height of what it holds: a short verse's sheet opens where a long one's does. The content fills
 * the sheet, so it scrolls within it. A sheet with an `ambience` is painted from its top edge, its
 * own handle drawn over the painting, and always dark, as the iOS app's player is, so its inks
 * read white in both appearances.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun Sheet(
  onDismiss: () -> Unit,
  detents: Detents = Detents.MediumLarge,
  ground: Color? = null,
  ambience: (@Composable BoxScope.() -> Unit)? = null,
  /** What acts on the whole of a sheet with an ambience, at its top trailing corner beside the handle. */
  toolbar: (@Composable () -> Unit)? = null,
  /** The handle; none where a choice at the sheet's foot is how it closes. */
  handle: Boolean = true,
  /** Kept up until what it holds closes it: no swipe, tap outside or Back lowers it. */
  held: Boolean = false,
  content: @Composable ColumnScope.() -> Unit,
) {
  val state = rememberModalBottomSheetState(skipPartiallyExpanded = detents == Detents.Large, confirmValueChange = { !held || it != SheetValue.Hidden })
  val scope = rememberCoroutineScope()
  if (ambience == null) {
    // A grouped list's sheet takes the list's ground (`groundOfGroups`), as the iOS app's does.
    ModalBottomSheet(
      onDismissRequest = { if (!held) onDismiss() },
      sheetState = state,
      containerColor = ground ?: BottomSheetDefaults.ContainerColor,
      dragHandle = if (handle) ({ BottomSheetDefaults.DragHandle() }) else null,
      sheetGesturesEnabled = !held,
      properties = ModalBottomSheetProperties(shouldDismissOnBackPress = !held),
    ) {
      // Filling the sheet's room makes its first stop half the screen, as Material lays a sheet
      // taller than half; a sheet the height of its content would stop wherever that ended.
      Column(Modifier.fillMaxWidth().fillMaxHeight(), content = content)
    }
    return
  }
  CompositionLocalProvider(LocalDarkAppearance provides true) {
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = state, containerColor = Color.Black, dragHandle = null) {
      Box(Modifier.fillMaxWidth().fillMaxHeight()) {
        Box(Modifier.matchParentSize(), content = ambience)
        Column(Modifier.fillMaxWidth().fillMaxHeight()) {
          // The handle says the sheet lowers, and lowers it on a tap.
          val close = stringResource(R.string.close)
          Box(Modifier.fillMaxWidth()) {
            Box(
              Modifier.fillMaxWidth()
                .clickable(onClickLabel = close, role = Role.Button) { scope.launch { state.hide() }.invokeOnCompletion { onDismiss() } }
                .padding(top = WSTokens.Space.sm, bottom = WSTokens.Space.xs),
              contentAlignment = Alignment.Center,
            ) {
              Box(Modifier.size(WSTokens.Space.lg + WSTokens.Space.sm, WSTokens.Space.xs * 0.8f).clip(CircleShape).background(WSTokens.Color.ink3.color))
            }
            toolbar?.let { Box(Modifier.align(Alignment.TopEnd).padding(top = WSTokens.Space.sm, end = WSTokens.Space.lg)) { it() } }
          }
          content()
        }
      }
    }
  }
}
