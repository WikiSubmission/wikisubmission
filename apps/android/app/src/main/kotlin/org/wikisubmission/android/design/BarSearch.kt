package org.wikisubmission.android.design

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.res.stringResource
import org.wikisubmission.android.R
import org.wikisubmission.tokens.WSTokens

/**
 * A list's search behind its bar's own button, as the iOS app's `barSearch`: opened, the field
 * stands in the bar with the keyboard up (`BarSearchField`, the bar's `below`) and stays there as
 * the list scrolls. Closing it, or Back, clears the words.
 */
@Stable
class BarSearch(query: String = "", open: Boolean = false) {
  var query by mutableStateOf(query)
    private set
  var open by mutableStateOf(open)
    private set

  /** Whether the keyboard is still to come up for this opening, never again as the screen is come back to. */
  internal var raises = false

  /** Takes the list to its head. */
  internal var toHead: () -> Unit = {}

  val words: List<String> get() = query.split(Regex("\\s+")).filter { it.isNotEmpty() }

  fun start() {
    raises = true
    open = true
  }

  /**
   * Each change of the words opens the list at its head. A lazy list keeps the item at its top in
   * place, so a search closed stood wherever its last match stands among them all.
   */
  fun find(text: String) {
    if (text.trim() != query.trim()) toHead()
    query = text
  }

  fun close() {
    find("")
    open = false
  }

  companion object {
    val Saver = listSaver<BarSearch, Any>(save = { listOf(it.query, it.open) }, restore = { BarSearch(it[0] as String, it[1] as Boolean) })
  }
}

/** A screen's search, `toHead` taking its list to the top as the words change. */
@Composable
fun rememberBarSearch(toHead: () -> Unit): BarSearch {
  val search = rememberSaveable(saver = BarSearch.Saver) { BarSearch() }
  search.toHead = toHead
  BackHandler(search.open) { search.close() }
  return search
}

/** The field under the bar, with the way to close it beside it. Return lowers the keyboard, and runs a search that waits for it. */
@Composable
fun BarSearchField(search: BarSearch, prompt: String, onSubmit: () -> Unit = {}) {
  val focus = remember { FocusRequester() }
  val keys = LocalSoftwareKeyboardController.current
  LaunchedEffect(Unit) {
    if (search.raises) focus.requestFocus()
    search.raises = false
  }
  Row(
    Modifier.padding(horizontal = WSTokens.Space.pageMargin),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    SearchField(
      search.query,
      search::find,
      prompt = prompt,
      onSubmit = {
        keys?.hide()
        onSubmit()
      },
      modifier = Modifier.weight(1f),
      focus = focus,
    )
    GlassAction(null, R.drawable.close, search::close, description = stringResource(R.string.close_search), large = true)
  }
}

/** The button in the bar that opens its search; the screen leaves it out while the field stands. */
@Composable
fun BarSearchGlyph(search: BarSearch, label: String) = BarGlyph(R.drawable.search, label, onClick = search::start)

/**
 * The field of a list made to be searched, as Bookmarks and History, always in its bar (the bar's
 * `below`) while the list scrolls, as the iOS app's drawer that is always shown. Each change of the
 * words takes the list to its head, as a `BarSearch` does.
 */
@Composable
fun BarField(query: String, onQuery: (String) -> Unit, prompt: String, list: LazyListState) {
  val keys = LocalSoftwareKeyboardController.current
  SearchField(
    query,
    {
      if (it.trim() != query.trim()) list.requestScrollToItem(0)
      onQuery(it)
    },
    prompt = prompt,
    onSubmit = { keys?.hide() },
    modifier = Modifier.padding(horizontal = WSTokens.Space.pageMargin),
  )
}
