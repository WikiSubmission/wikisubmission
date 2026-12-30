package org.wikisubmission.android.features.library

import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.BarSearchField
import org.wikisubmission.android.design.BarSearchGlyph
import org.wikisubmission.android.design.rememberBarSearch
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.CardShelf
import org.wikisubmission.android.design.Chip
import org.wikisubmission.android.design.ChoiceRow
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.PageSection
import org.wikisubmission.android.design.Popover
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.SearchField
import org.wikisubmission.android.design.SectionHeader
import org.wikisubmission.android.design.SectionTitle
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.android.design.ToneTile
import org.wikisubmission.android.design.rowPress
import org.wikisubmission.tokens.WSTokens

/** The catalog once read, so coming back to the Library finds it at once and refreshes behind. */
private object CatalogKept {
  var catalog: LibraryCatalog? = null

  /** Who was signed in when it was read (`LibraryReads.reader`). */
  var reader = 0

  /** The catalog for `reader`: one account's is never shown to the next, or to a guest. */
  fun of(reader: Int): LibraryCatalog? = catalog.takeIf { this.reader == reader }
}

/**
 * The Library, as the iOS app's `LibraryHome` holds it as Apple Books holds its store: the sections
 * as tiles in their tones with how many works each holds, then each section's shelves as rows of
 * works drawn by what they are, the shelf's name the way to the whole of it. Search is a sheet.
 */
@Composable
fun LibraryHome(reads: LibraryReads, onBack: () -> Unit, onSection: (String, String?) -> Unit, onWork: (String) -> Unit) {
  var tries by remember { mutableIntStateOf(0) }
  // Read again as a newer copy of the Library comes down.
  val revision by reads.revision.collectAsStateWithLifecycle()
  val load by produceState<Load<LibraryCatalog>>(CatalogKept.of(reads.reader.value)?.let { Load.Ready(it) } ?: Load.Waiting, tries, revision) {
    val reader = reads.reader.value
    // What stands was another reader's once who is signed in has changed.
    if (CatalogKept.of(reader) == null) value = Load.Waiting
    val fresh = Load.of { reads.catalog() }
    if (fresh is Load.Ready && reads.reader.value == reader) {
      CatalogKept.catalog = fresh.value
      CatalogKept.reader = reader
    }
    if (fresh is Load.Ready || value !is Load.Ready) value = fresh
  }
  var searching by remember { mutableStateOf(false) }
  val list = rememberLazyListState()
  val folded by remember { derivedStateOf { list.firstVisibleItemIndex > 0 } }
  val title = stringResource(R.string.library)
  RoomScaffold(
    bar = {
      StackBar(
        onBack,
        title = { if (folded) RoleText(title, WSTokens.Role.label, maxLines = 1) },
        actions = { BarGlyph(R.drawable.search, stringResource(R.string.lib_search)) { searching = true } },
      )
    },
  ) { bars ->
    LoadView(load, retry = { tries++ }, Modifier.fillMaxSize().padding(bars)) { catalog ->
      val held = catalog.sections.filter { catalog.count(it) > 0 }
      LazyColumn(Modifier.fillMaxSize(), state = list, contentPadding = bars) {
        item(key = "title") {
          RoleText(title, WSTokens.Role.title, Modifier.padding(horizontal = WSTokens.Space.pageMargin).semantics { heading() })
        }
        item(key = "doors") {
          PageSection(band = false) {
            CardShelf(held, wide = false) { section, modifier ->
              val count = catalog.count(section)
              val label = stringResource(R.string.lib_count, section.shelf.title, count)
              ToneTile(
                section.tone,
                modifier.rowPress(bleeds = false) { onSection(section.shelf.slug, null) }.clearAndSetSemantics {
                  contentDescription = label
                  role = Role.Button
                  onClick { onSection(section.shelf.slug, null); true }
                },
              ) {
                RoleText(section.shelf.title, WSTokens.Role.heading, Modifier.align(Alignment.TopStart), tone = WSTokens.Color.accentInk, maxLines = 2)
                RoleText("$count", WSTokens.Role.title, Modifier.align(Alignment.BottomEnd), tone = WSTokens.Color.accentInk, maxLines = 1)
              }
            }
          }
        }
        held.forEachIndexed { index, section ->
          item(key = "s${section.shelf.id}") {
            PageSection(band = index % 2 == 0) { Shelves(section, catalog, onSection, onWork) }
          }
        }
      }
    }
  }
  if (searching) LibrarySearch(reads, onClose = { searching = false }, onWork = { searching = false; onWork(it) })
}

/**
 * A section's shelves as rows: with series, each under its name beneath the section's heading;
 * without, one row under the section's own name, set as a series' name is.
 */
@Composable
private fun Shelves(section: LibrarySection, catalog: LibraryCatalog, onSection: (String, String?) -> Unit, onWork: (String) -> Unit) {
  if (section.series.isEmpty()) {
    Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
      SectionHeader(section.shelf.title, more = { onSection(section.shelf.slug, null) }, role = WSTokens.Role.heading)
      WorkShelf(catalog.rows[section.shelf.id].orEmpty(), catalog.extras) { onWork(it.slug) }
    }
  } else {
    Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
      SectionHeader(section.shelf.title, more = { onSection(section.shelf.slug, null) })
      for (series in section.series.filter { catalog.rows[it.id].orEmpty().isNotEmpty() }) {
        Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
          SectionHeader(series.title, more = { onSection(section.shelf.slug, series.slug) }, role = WSTokens.Role.heading)
          WorkShelf(catalog.rows[series.id].orEmpty(), catalog.extras) { onWork(it.slug) }
        }
      }
    }
  }
}

/**
 * One section, as the iOS app's section page: its series as chips, the shelf's works as rows fifty
 * at a time, found by title or credit, and the order, the kind and the year behind one door.
 */
@Composable
fun LibrarySectionScreen(reads: LibraryReads, slug: String, series: String?, onBack: () -> Unit, onWork: (String) -> Unit) {
  val scope = rememberCoroutineScope()
  var tries by remember { mutableIntStateOf(0) }
  var bare by remember { mutableStateOf(false) }
  val revision by reads.revision.collectAsStateWithLifecycle()
  val load by produceState<Load<LibrarySection?>>(Load.Waiting, slug, tries, revision) {
    value = Load.of {
      val whole = reads.sections(listed = false).firstOrNull { it.shelf.slug == slug } ?: return@of null
      // A series set off the pages, or holding nothing, leaves the choice unless a link named it.
      val counts = runCatching { reads.counts() }.getOrNull()
      val kept = whole.series.filter { s -> s.slug == series || (s.listed && (counts?.let { (it[s.id] ?: 0) > 0 } ?: true)) }
      bare = whole.series.isNotEmpty() && kept.isEmpty()
      LibrarySection(whole.shelf, kept)
    }
  }
  val section = ((load as? Load.Ready)?.value)
  var chosen by rememberSaveable(section) { mutableStateOf(section?.leaves?.firstOrNull { it.slug == series }?.id ?: section?.leaves?.firstOrNull()?.id) }
  val shelf = section?.leaves?.firstOrNull { it.id == chosen }
  var sort by rememberSaveable(chosen) { mutableStateOf<String?>(null) }
  var kind by rememberSaveable(chosen) { mutableStateOf<String?>(null) }
  var year by rememberSaveable(chosen) { mutableStateOf<Int?>(null) }
  val list = rememberLazyListState()
  val search = rememberBarSearch {}
  // What Return last ran, kept with the words so a section come back to shows what they found.
  var asked by rememberSaveable { mutableStateOf("") }
  var works by remember { mutableStateOf<List<Work>>(emptyList()) }
  var page by remember { mutableIntStateOf(1) }
  var more by remember { mutableStateOf(false) }
  var reading by remember { mutableStateOf(false) }
  var facets by remember(chosen) { mutableStateOf<Facets?>(null) }
  var options by remember { mutableStateOf(false) }

  suspend fun read(next: Boolean) {
    val on = shelf ?: return
    if (bare) return
    reading = true
    val at = if (next) page + 1 else 1
    if (facets == null) facets = runCatching { reads.facets(on) }.getOrNull()
    runCatching { reads.entries(on, sort, asked, kind, year, at) }.getOrNull()?.let { (rows, hasMore) ->
      works = if (next) works + rows else rows
      more = hasMore
      page = at
    }
    reading = false
  }
  LaunchedEffect(shelf?.id, sort, kind, year, asked, revision) { read(next = false) }
  val ask = { words: String ->
    if (words != asked) list.requestScrollToItem(0)
    asked = words
  }
  // An emptied field shows the shelf whole again.
  LaunchedEffect(search.query) { if (search.query.isEmpty()) ask("") }

  val folded by remember { derivedStateOf { list.firstVisibleItemIndex > 0 } }
  val findIn = stringResource(R.string.lib_find_in, shelf?.title ?: section?.shelf?.title.orEmpty())
  RoomScaffold(
    bar = {
      StackBar(
        onBack,
        title = { if (folded) RoleText(section?.shelf?.title.orEmpty(), WSTokens.Role.label, maxLines = 1) },
        actions = {
          if (section != null && !bare) {
            Box {
              BarGlyph(if (kind != null || year != null) R.drawable.filter_on_glyph else R.drawable.filter_glyph, stringResource(R.string.lib_options)) { options = true }
              Popover(options, onClose = { options = false }, width = WSTokens.Screen.sidebar * 1.4f, trailing = true, scrolls = true) {
                Column {
                  SectionTitle(stringResource(R.string.lib_order), modifier = Modifier.padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.xs))
                  for ((id, label) in orders(shelf)) ChoiceRow(label, (sort ?: "") == id, onClick = { sort = id.ifEmpty { null }; options = false })
                  facets?.kinds?.takeIf { it.size > 1 }?.let { kinds ->
                    SectionTitle(stringResource(R.string.lib_kind), modifier = Modifier.padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.xs))
                    ChoiceRow(stringResource(R.string.lib_every_kind), kind == null, onClick = { kind = null; options = false })
                    for ((k, n) in kinds) ChoiceRow(stringResource(R.string.lib_facet, kindName(k, plural = true), n), kind == k, onClick = { kind = k; options = false })
                  }
                  facets?.years?.takeIf { it.size > 1 }?.let { years ->
                    SectionTitle(stringResource(R.string.lib_year), modifier = Modifier.padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.xs))
                    ChoiceRow(stringResource(R.string.lib_every_year), year == null, onClick = { year = null; options = false })
                    for ((y, n) in years) ChoiceRow(stringResource(R.string.lib_facet, "$y", n), year == y, onClick = { year = y; options = false })
                  }
                }
              }
            }
            if (!search.open) BarSearchGlyph(search, findIn)
          }
        },
        // Found by title or credit, the catalog's own search; Search finds words inside works.
        below = if (!search.open) null else ({ BarSearchField(search, findIn, onSubmit = { ask(search.query) }) }),
      )
    },
  ) { bars ->
    LoadView(load, retry = { tries++ }, Modifier.fillMaxSize().padding(bars)) { found ->
      if (found == null) {
        EmptyState(stringResource(R.string.lib_no_section), Modifier.padding(WSTokens.Space.lg))
        return@LoadView
      }
      LazyColumn(Modifier.fillMaxSize(), state = list, contentPadding = bars, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
        item(key = "title") { RoleText(found.shelf.title, WSTokens.Role.title, Modifier.padding(horizontal = WSTokens.Space.pageMargin).semantics { heading() }) }
        if (found.series.isNotEmpty()) {
          item(key = "series") {
            // Opens on the chosen series: one named by a link may stand past the edge.
            val row = rememberLazyListState(found.series.indexOfFirst { it.id == chosen }.coerceAtLeast(0))
            LazyRow(state = row, contentPadding = PaddingValues(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.xs), horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
              items(found.series, key = { it.id }) { s -> Chip(s.title, s.id == chosen, { if (chosen != s.id) { chosen = s.id; works = emptyList() } }) }
            }
          }
        }
        items(works, key = { it.id }) { work -> WorkRow(work, onClick = { onWork(work.slug) }) }
        if (more) {
          item(key = "more") {
            Box(Modifier.padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.sm)) {
              GlassAction(stringResource(R.string.lib_more), null, { scope.launch { read(next = true) } }, enabled = !reading)
            }
          }
        } else if (works.isEmpty() && !reading) {
          item(key = "empty") {
            val text = when {
              bare -> R.string.lib_nothing_yet
              asked.isNotEmpty() -> R.string.lib_nothing_matches
              kind != null || year != null -> R.string.lib_nothing_of_kind
              else -> R.string.lib_nothing_on_shelf
            }
            EmptyState(stringResource(text), Modifier.padding(WSTokens.Space.lg))
          }
        }
      }
    }
  }
}

/** The orders, the shelf's own first (an empty id), then the rest, as the site's `SORT_LABELS`. */
@Composable
private fun orders(shelf: LibraryShelf?): List<Pair<String, String>> {
  val own = stringResource(
    when (shelf?.sort ?: "title") {
      "position" -> R.string.lib_by_number
      "date_asc" -> R.string.lib_oldest
      "date_desc" -> R.string.lib_newest
      "custom" -> R.string.lib_shelf_order
      else -> R.string.lib_by_title
    },
  )
  val others = listOf("date_desc" to stringResource(R.string.lib_newest), "date_asc" to stringResource(R.string.lib_oldest), "title" to stringResource(R.string.lib_by_title))
    .filter { it.first != shelf?.sort }
  return listOf("" to own) + others
}

/**
 * The Library searched, as the iOS app's `LibrarySearch`: a sheet whose field takes the keyboard,
 * finding works on every shelf by title or credit, each word typed somewhere in them, grouped by
 * section. A work chosen closes the sheet and opens.
 */
@Composable
fun LibrarySearch(reads: LibraryReads, onClose: () -> Unit, onWork: (String) -> Unit) {
  var query by rememberSaveable { mutableStateOf("") }
  var found by remember { mutableStateOf<Load<List<Work>>?>(null) }
  val focus = remember { FocusRequester() }
  LaunchedEffect(query) {
    if (query.isBlank()) {
      found = null
      return@LaunchedEffect
    }
    // A moment's pause after the last key, so a word being typed is not searched letter by letter.
    delay(SEARCH_PAUSE_MS)
    found = Load.of { reads.find(query) }
  }
  LaunchedEffect(Unit) { runCatching { focus.requestFocus() } }
  Sheet(onDismiss = onClose, detents = Detents.Large) {
    SheetBar(stringResource(R.string.library), leading = { BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose) })
    SearchField(query, { query = it }, stringResource(R.string.lib_title_or_author), onSubmit = {}, Modifier.padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.sm), focus)
    when (val now = found) {
      null -> Unit
      is Load.Failed -> EmptyState(stringResource(R.string.lib_unsearchable), Modifier.padding(WSTokens.Space.lg))
      is Load.Ready -> {
        val groups = now.value.groupBy { it.sectionTitle ?: it.shelfTitle ?: "" }
        if (groups.isEmpty()) EmptyState(stringResource(R.string.lib_no_results, query), Modifier.padding(WSTokens.Space.lg))
        LazyColumn(Modifier.fillMaxWidth()) {
          for ((title, works) in groups) {
            item(key = "h$title") { SectionTitle(title.ifEmpty { stringResource(R.string.library) }, modifier = Modifier.padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.xs)) }
            items(works, key = { it.id }) { work -> WorkRow(work, onClick = { onWork(work.slug) }, about = false) }
          }
        }
      }
      Load.Waiting -> Unit
    }
  }
}

private const val SEARCH_PAUSE_MS = 250L
