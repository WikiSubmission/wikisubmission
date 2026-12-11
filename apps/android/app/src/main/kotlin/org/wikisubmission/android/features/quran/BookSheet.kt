package org.wikisubmission.android.features.quran

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import org.wikisubmission.android.R
import org.wikisubmission.android.app.LocalStore
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.ChoiceRow
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.Popover
import org.wikisubmission.android.design.PopoverWidth
import org.wikisubmission.android.design.SearchField
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.groundOfGroups
import org.wikisubmission.tokens.WSTokens

/** The order the suras stand in, on the Quran's front and in their sheet alike, as the iOS app's `SuraOrder`. */
enum class SuraOrder(val id: String) {
  Standard("standard"),
  Revelation("revelation");

  /** The suras in this order; as revealed, any without an order last, in the book's. */
  fun ordered(chapters: List<Chapter>): List<Chapter> =
    if (this == Standard) chapters else chapters.sortedWith(compareBy({ it.revelationOrder ?: Int.MAX_VALUE }, { it.number }))
}

/** The suras' order, kept on the phone as the iOS app keeps it (`ws.quran.order`). */
class SuraOrdering(private val store: LocalStore) {
  private val state = MutableStateFlow(read())
  val order: StateFlow<SuraOrder> = state

  fun set(order: SuraOrder) {
    store.keep(KEY, JsonPrimitive(order.id))
    state.value = order
  }

  /** The book's, as on a fresh install. */
  fun reset() {
    store.forget(KEY)
    state.value = SuraOrder.Standard
  }

  private fun read(): SuraOrder {
    val id = runCatching { store.record(KEY)?.jsonPrimitive?.contentOrNull }.getOrNull()
    return SuraOrder.entries.firstOrNull { it.id == id } ?: SuraOrder.Standard
  }

  companion object {
    const val KEY = "sura_order"
  }
}

/** One of the book's shelves on the Quran's front that opens whole in a sheet. */
enum class BookShelf { Chapters, Documents }

/**
 * Whether a shelf's row answers what is typed, as the iOS app's `BookSheet.finds`: a number names
 * its sura or appendix alone; words are found in any of its names, case and accents aside.
 */
fun finds(query: String, number: Int?, names: List<String>): Boolean {
  val typed = query.trim()
  if (typed.isEmpty()) return true
  typed.toIntOrNull()?.let { return number == it }
  val folded = fold(typed)
  return names.any { fold(it).contains(folded) }
}

private fun fold(text: String): String =
  java.text.Normalizer.normalize(text, java.text.Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").lowercase()

/**
 * A shelf whole in a sheet, from its heading on the Quran's front, as the iOS app's `BookSheet`:
 * the suras or the documents as rows with their paintings, found by number or name in the field
 * under the title; for the suras, their order at the bar's trailing end. A tap closes the sheet
 * and opens what it names.
 */
@Composable
fun BookSheet(
  shelf: BookShelf,
  catalog: Catalog,
  ordering: SuraOrdering,
  onClose: () -> Unit,
  onSura: (Int) -> Unit,
  onDocument: (String) -> Unit,
) {
  var query by rememberSaveable { mutableStateOf("") }
  val order by ordering.order.collectAsStateWithLifecycle()
  val scope = rememberCoroutineScope()
  LaunchedEffect(shelf) { if (shelf == BookShelf.Chapters) catalog.load() else catalog.loadDocuments() }
  Sheet(onClose, Detents.Large, ground = groundOfGroups) {
    SheetBar(
      stringResource(if (shelf == BookShelf.Chapters) R.string.chapters else R.string.appendices),
      leading = { BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose) },
      trailing = { if (shelf == BookShelf.Chapters) SuraOrderButton(order, ordering::set) },
    )
    SearchField(
      query,
      { query = it },
      prompt = stringResource(if (shelf == BookShelf.Chapters) R.string.number_or_name else R.string.number_or_title),
      onSubmit = {},
      modifier = Modifier.padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.xs),
    )
    when (shelf) {
      BookShelf.Chapters -> {
        val chapters by catalog.chapters.collectAsStateWithLifecycle()
        LoadView(chapters, retry = { scope.launch { catalog.load() } }) { all ->
          val found = order.ordered(all).filter { finds(query, it.number, listOf(it.titleEnglish, it.titleTransliterated) + it.titles.values) }
          Rows(found, query, key = { it.number }) { chapter -> SuraRow(chapter, onClick = { onClose(); onSura(chapter.number) }) }
        }
      }
      BookShelf.Documents -> {
        val documents by catalog.documents.collectAsStateWithLifecycle()
        LoadView(documents, retry = { scope.launch { catalog.loadDocuments() } }) { all ->
          val names = all.associate { it.key to name(it) }
          val found = all.filter { finds(query, it.appendixNumber, listOf(names[it.key].orEmpty(), it.title)) }
          Rows(found, query, key = { it.key }) { document -> DocumentRow(document, onClick = { onClose(); onDocument(document.key) }) }
        }
      }
    }
  }
}

/** The rows on the panel's tone, or that nothing answers the field. */
@Composable
private fun <T> Rows(found: List<T>, query: String, key: (T) -> Any, row: @Composable (T) -> Unit) {
  if (found.isEmpty()) {
    Box(Modifier.fillMaxWidth().padding(WSTokens.Space.lg), contentAlignment = Alignment.TopCenter) {
      EmptyState(stringResource(R.string.no_results_for, query.trim()))
    }
    return
  }
  // At the field's margin, so the numbers line up under it and never meet the sheet's edge.
  LazyColumn(contentPadding = PaddingValues(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.sm)) {
    items(found, key = key) { item -> Column(Modifier.padding(vertical = WSTokens.Space.xs)) { row(item) } }
  }
}

/** The suras' order as a menu: the arrows that say it sorts, then the book's order or as revealed. */
@Composable
fun SuraOrderButton(order: SuraOrder, choose: (SuraOrder) -> Unit, glass: Boolean = false) {
  var open by remember { mutableStateOf(false) }
  val label = stringResource(R.string.sura_order_label, stringResource(if (order == SuraOrder.Standard) R.string.order_standard else R.string.order_revelation))
  Box {
    if (glass) {
      org.wikisubmission.android.design.GlassAction(null, R.drawable.order_glyph, { open = true }, description = label)
    } else {
      BarGlyph(R.drawable.order_glyph, label) { open = true }
    }
    Popover(open, onClose = { open = false }, width = PopoverWidth, trailing = true) {
      Column {
        for (choice in SuraOrder.entries) {
          ChoiceRow(
            stringResource(if (choice == SuraOrder.Standard) R.string.order_standard else R.string.order_revelation),
            choice == order,
            onClick = {
              open = false
              choose(choice)
            },
          )
        }
      }
    }
  }
}
