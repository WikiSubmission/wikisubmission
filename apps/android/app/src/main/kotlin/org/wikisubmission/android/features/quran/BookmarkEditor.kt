package org.wikisubmission.android.features.quran

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.stringResource
import kotlinx.coroutines.delay
import org.wikisubmission.android.R
import org.wikisubmission.android.design.BarWord
import org.wikisubmission.android.design.ChoiceRow
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.FieldRow
import org.wikisubmission.android.design.GroupedSection
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.groundOfGroups
import org.wikisubmission.tokens.WSTokens

/**
 * A bookmark's note and tags, as the iOS app's `BookmarkEditor` and the site's: the note, then
 * every tag in use as a row to file it under or take it from, and a field for a new one, which
 * Done files it under (and Save, if it is still being typed). Save writes both
 * (`Bookmarks.edit`), here and on the account.
 */
@Composable
fun BookmarkEditor(bookmark: Bookmark, known: List<String>, bookmarks: Bookmarks, onClose: () -> Unit) {
  var note by rememberSaveable { mutableStateOf(bookmark.note) }
  var tags by rememberSaveable { mutableStateOf(bookmark.tags) }
  var typed by rememberSaveable { mutableStateOf("") }
  val shown = known + tags.filter { it !in known }
  val full = tags.size >= Bookmark.TAG_LIMIT
  // The tags with the one still being typed, which Save files it under too; one in use by
  // another spelling, as it is spelled.
  val filed = Bookmark.tidy(listOf(typed)).firstOrNull()?.takeIf { !full }?.let { tag ->
    Bookmark.tidy(tags + (shown.firstOrNull { it.equals(tag, ignoreCase = true) } ?: tag))
  } ?: tags
  val changed = Bookmark.tidyNote(note) != bookmark.note || filed != bookmark.tags
  val writing = remember { FocusRequester() }

  Sheet(onDismiss = onClose, detents = Detents.Large, ground = groundOfGroups) {
    SheetBar(
      stringResource(R.string.note_and_tags),
      leading = { BarWord(stringResource(R.string.cancel), onClose) },
      trailing = {
        BarWord(stringResource(R.string.save), {
          bookmarks.edit(bookmark.kind, bookmark.ref, note, filed)
          onClose()
        }, enabled = changed)
      },
    )
    Column(
      Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(vertical = WSTokens.Space.sm),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
    ) {
      val notePrompt = stringResource(R.string.note)
      GroupedSection(header = notePrompt, rows = listOf({
        FieldRow(note, { note = it.take(Bookmark.NOTE_LIMIT) }, notePrompt, Modifier.focusRequester(writing), lines = 3..8)
      }))
      GroupedSection(
        header = stringResource(R.string.tags),
        rows = shown.map { tag ->
          @Composable {
            val on = tag in tags
            ChoiceRow(tag, on, onClick = { tags = if (on) tags - tag else Bookmark.tidy(tags + tag) }, enabled = on || !full)
          }
        } + listOf<@Composable () -> Unit>({
          FieldRow(typed, { typed = it }, stringResource(R.string.new_tag), enabled = !full, onDone = {
            tags = filed
            typed = ""
          })
        }),
      )
    }
  }
  // Opened on a bookmark with no note, writing one is why the sheet is up; once it has risen, the
  // field takes the keyboard.
  LaunchedEffect(Unit) {
    if (bookmark.note.isEmpty()) {
      delay(RISE_MS)
      runCatching { writing.requestFocus() }
    }
  }
}

/** How long the sheet takes to rise, after which a field may take the keyboard. */
private const val RISE_MS = 400L
