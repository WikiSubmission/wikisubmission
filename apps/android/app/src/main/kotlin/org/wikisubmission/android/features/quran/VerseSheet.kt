package org.wikisubmission.android.features.quran

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AssistChip
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import org.wikisubmission.android.R
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * A verse's sheet, which begins on what to do with it: copy, share and bookmark as a row of chips
 * that wraps, then the verse beneath them as the reader sets it, its words selectable as any text.
 */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun VerseSheet(
  verse: Verse,
  subtitle: String?,
  footnotes: List<String>,
  bookmarks: Bookmarks,
  onClose: () -> Unit,
) {
  val context = LocalContext.current
  val key = verse.key
  val kept by bookmarks.list.collectAsState()
  val bookmarked = kept.any { it.kind == Bookmark.Kind.Verse && it.ref == key.toString() }
  var copied by remember { mutableStateOf(false) }
  val words = copyText(verse, subtitle, footnotes)

  ModalBottomSheet(onDismissRequest = onClose) {
    Column(
      Modifier.fillMaxWidth()
        .verticalScroll(rememberScrollState())
        .padding(horizontal = WSTokens.Space.sheetMargin)
        .padding(bottom = WSTokens.Space.lg),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
    ) {
      FlowRow(
        horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
        verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
      ) {
        ActionChip(if (copied) R.string.copied else R.string.copy, R.drawable.content_copy) {
          context.getSystemService(ClipboardManager::class.java)
            .setPrimaryClip(ClipData.newPlainText(key.toString(), words))
          copied = true
        }
        ActionChip(R.string.share, R.drawable.share) {
          val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, words)
          context.startActivity(Intent.createChooser(send, null))
        }
        ActionChip(
          if (bookmarked) R.string.bookmark_remove else R.string.bookmark_add,
          if (bookmarked) R.drawable.bookmark else R.drawable.bookmark_outline,
        ) {
          bookmarks.toggle(Bookmark.Kind.Verse, key.toString())
        }
      }
      SelectionContainer {
        Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
          VerseBody(verse)
          if (footnotes.isNotEmpty()) Footnotes(key, footnotes)
        }
      }
    }
  }
}

/** An action in a sheet: the system's chip as a capsule, its glyph and words in the ink. */
@Composable
private fun ActionChip(label: Int, icon: Int, onClick: () -> Unit) {
  AssistChip(
    onClick = onClick,
    label = { RoleText(stringResource(label), WSTokens.Role.labelSm) },
    leadingIcon = {
      Icon(painterResource(icon), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink1.color)
    },
    shape = CircleShape,
  )
}
