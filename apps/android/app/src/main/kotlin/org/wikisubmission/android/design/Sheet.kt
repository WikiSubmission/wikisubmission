package org.wikisubmission.android.design

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.BottomSheetDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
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
 * the sheet, so it scrolls within it.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun Sheet(
  onDismiss: () -> Unit,
  detents: Detents = Detents.MediumLarge,
  ground: Color? = null,
  content: @Composable ColumnScope.() -> Unit,
) {
  val state = rememberModalBottomSheetState(skipPartiallyExpanded = detents == Detents.Large)
  // A grouped list's sheet takes the list's ground (`groundOfGroups`), as the iOS app's does.
  ModalBottomSheet(onDismissRequest = onDismiss, sheetState = state, containerColor = ground ?: BottomSheetDefaults.ContainerColor) {
    // Filling the sheet's room makes its first stop half the screen, as Material lays a sheet
    // taller than half; a sheet the height of its content would stop wherever that ended.
    Column(Modifier.fillMaxWidth().fillMaxHeight(), content = content)
  }
}
