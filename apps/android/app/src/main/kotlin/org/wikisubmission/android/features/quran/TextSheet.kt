package org.wikisubmission.android.features.quran

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import org.wikisubmission.android.R
import org.wikisubmission.android.design.BarWord
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.tokens.WSTokens

/**
 * Words held as plain text, as the iOS app's text sheet: the verses chosen, named in the bar, to
 * read and to select a part of, as the system's own text selection does.
 */
@Composable
fun TextSheet(title: String, text: String, onClose: () -> Unit) {
  Sheet(onDismiss = onClose, detents = Detents.Large) {
    SheetBar(title, trailing = { BarWord(stringResource(R.string.done), onClose) })
    SelectionContainer(Modifier.fillMaxWidth().verticalScroll(rememberScrollState())) {
      RoleText(text, WSTokens.Role.body, Modifier.padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.md))
    }
  }
}
