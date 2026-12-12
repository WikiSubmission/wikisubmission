package org.wikisubmission.android.features.search

import org.wikisubmission.android.features.topics.ExploreGrid
import org.wikisubmission.android.features.topics.TopicReads
import org.wikisubmission.android.features.history.History
import org.wikisubmission.android.features.history.SearchEntry
import android.content.Intent
import android.net.Uri
import androidx.annotation.DrawableRes
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.clickable
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.TextUnitType
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.features.assistant.WayCard
import org.wikisubmission.android.features.quran.LocalOpen
import org.wikisubmission.android.app.Route
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.SectionTitle
import org.wikisubmission.android.design.Chip
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.MenuChoice
import org.wikisubmission.android.design.Popover
import org.wikisubmission.android.design.PopoverWidth
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomBar
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.SearchField
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.android.design.rowPress
import org.wikisubmission.android.features.quran.Catalog
import org.wikisubmission.android.features.quran.Chapter
import org.wikisubmission.android.features.quran.Directed
import org.wikisubmission.android.features.quran.LocalReaderSettings
import org.wikisubmission.android.features.quran.QuranSource
import org.wikisubmission.android.features.quran.SuraRow
import org.wikisubmission.android.features.quran.Translation
import org.wikisubmission.android.features.quran.Verse
import org.wikisubmission.android.features.quran.VerseBody
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color
import org.wikisubmission.tokens.style

/** How a set of word matches is ordered: the closest first, or as they stand in the Quran. */
private enum class Order { Relevance, Verses }

/**
 * Search, its own room as the iOS app keeps it, over the Quran: the field under the title, and
 * beneath it the recent searches and a few to try while it is idle; what the words may mean as
 * they are typed, each a row that takes it; once a search is made, the sets it found as one row
 * of chips (Best matches, the suras it names; Verses, Subtitles, Footnotes, Appendices), the
 * order at its trailing end, and the chosen set as cards. A verse or a sura named outright opens
 * at once; several references set out as passages. SubmissionAI is asked from the card first on
 * the idle page and from a row as words are typed. The library's ranked search and its overview
 * are not on Android yet.
 */
@Composable
fun SearchScreen(
  quran: QuranSource,
  catalog: Catalog,
  history: History,
  ask: String?,
  onAsked: () -> Unit,
  onVerse: (VerseKey) -> Unit,
  onSura: (Int) -> Unit,
  topics: TopicReads,
  onTopic: (String) -> Unit,
  onTopics: () -> Unit,
) {
  val context = LocalContext.current
  val focus = LocalFocusManager.current
  val choices by LocalReaderSettings.current.choices.collectAsStateWithLifecycle()
  val translation = choices.primary
  val chapters = (catalog.chapters.collectAsStateWithLifecycle().value as? Load.Ready)?.value.orEmpty()
  // The suras' names, which a query names a sura by, read here when Search opens first.
  LaunchedEffect(catalog) { catalog.load() }
  val runs by history.searches.collectAsStateWithLifecycle()
  val paused by history.paused.collectAsStateWithLifecycle()
  // The latest searches, each once, as they stand under the idle field; none while paused.
  val recents = if (paused) emptyList() else runs.distinctBy { it.query.lowercase() }.take(RECENT_SHOWN)

  var field by rememberSaveable { mutableStateOf("") }
  var searched by rememberSaveable { mutableStateOf<String?>(null) }
  var tries by remember { mutableIntStateOf(0) }
  val site = AppConfig.siteUrl.trimEnd('/')
  val route = LocalOpen.current
  // A document opens on Search's own stack, landing on the passage a hit found.
  fun openDocument(appendix: Int?, block: Int? = null) {
    focus.clearFocus()
    route?.invoke(Route.Document(appendix, block)) ?: run {
      val path = (appendix?.let { "quran/appendices/$it" } ?: "quran/introduction") + (block?.let { "?block=$it" } ?: "")
      context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("$site/$path")))
    }
  }

  fun submit(query: String) {
    val q = query.trim()
    if (q.isEmpty()) return
    focus.clearFocus()
    field = q
    history.recordSearch(q)
    when (val outright = SearchQuery.destination(q)) {
      is Suggestion.Verse -> onVerse(outright.key)
      is Suggestion.Sura -> onSura(outright.number)
      is Suggestion.Appendix -> openDocument(outright.number)
      else -> searched = q
    }
  }

  // A search asked from Recent or History runs as though typed here.
  LaunchedEffect(ask) {
    ask?.let {
      submit(it)
      onAsked()
    }
  }

  fun take(suggestion: Suggestion) {
    when (suggestion) {
      is Suggestion.Verse -> { focus.clearFocus(); onVerse(suggestion.key) }
      is Suggestion.Sura -> { focus.clearFocus(); onSura(suggestion.number) }
      is Suggestion.Passage -> submit(suggestion.ref.label)
      is Suggestion.Appendix -> openDocument(suggestion.number)
      Suggestion.Introduction -> openDocument(null)
      is Suggestion.Search -> submit(suggestion.query)
      is Suggestion.Word -> submit("\"${suggestion.word}\"")
      // The chat, as its own screen, the question in its field for the reader to send.
      is Suggestion.Ask -> { focus.clearFocus(); route?.invoke(Route.Chat(draft = suggestion.query)) }
    }
  }

  val typing = field.isNotBlank() && field.trim() != searched
  val passages = searched?.let { SearchQuery.passages(it) }

  // The results are read here, above the bar and the list, since the bar holds their chips.
  val showsResults = !typing && searched != null && passages == null
  val load by produceState<Load<SearchResults>>(Load.Waiting, searched, translation, tries, showsResults) {
    value = Load.Waiting
    if (showsResults) value = Load.of { SearchResults.search(quran, searched.orEmpty(), translation, chapters) }
  }
  val results = (load as? Load.Ready)?.value?.takeIf { showsResults && !it.isEmpty }
  var picked by rememberSaveable(searched) { mutableStateOf<Segment?>(null) }
  var order by rememberSaveable { mutableStateOf(Order.Relevance) }
  val chosen = results?.let { found -> picked?.takeIf { it in found.found } ?: found.found.first() }

  // The field belongs to the bar, as the iOS app's searchable field does, and so do the results'
  // chips, as its scope bar does, so they stand on the bar's ground and the list passes under them.
  val bar: @Composable () -> Unit = {
    RoomBar(stringResource(R.string.search)) {
      Column {
        SearchField(
          field,
          onValue = {
            field = it
            if (it.isBlank()) searched = null
          },
          prompt = stringResource(R.string.search_prompt),
          onSubmit = { submit(field) },
          modifier = Modifier.padding(horizontal = WSTokens.Space.pageMargin),
        )
        // One set alone needs no row to choose it.
        if (results != null && chosen != null && (results.found.size > 1 || chosen != Segment.Best)) {
          Filters(results.found, chosen, { picked = it }, order.takeIf { chosen != Segment.Best }, { order = it })
        }
      }
    }
  }
  // The lists take the bar's height as their own padding and scroll beneath it, as Bookmarks'
  // does, rather than being cut off at its edge.
  RoomScaffold(bar = bar) { padding ->
    CompositionLocalProvider(LocalBars provides padding) {
      Column(Modifier.fillMaxSize()) {
        when {
          typing -> Suggestions(Suggestion.list(field, chapters).filter { route != null || it !is Suggestion.Ask }, catalog, translation, ::take)
          searched == null ->
            Before(recents, history, ::submit, ask = route?.let { { it(Route.Chat()) } }) { ExploreGrid(topics, onTopic, onAll = onTopics) }
          passages != null -> Passages(passages, quran, translation, catalog, onVerse)
          else ->
            LoadView(load, retry = { tries++ }, Modifier.padding(padding).padding(horizontal = WSTokens.Space.pageMargin)) { found ->
              Found(found, chosen ?: Segment.Best, order, searched.orEmpty(), translation, onVerse, onSura, ::openDocument)
            }
        }
      }
    }
  }
}

/** The bar's room above and the tab bar's below, which the lists keep inside their own padding. */
private val LocalBars = compositionLocalOf { PaddingValues() }

/** The list's room: the bar's above, a page's margin on each side and the tab bar's below; a section's title brings its own space. */
private val listPadding: PaddingValues
  @Composable
  get() {
    val bars = LocalBars.current
    return PaddingValues(
      start = WSTokens.Space.pageMargin,
      end = WSTokens.Space.pageMargin,
      top = bars.calculateTopPadding(),
      bottom = bars.calculateBottomPadding() + WSTokens.Space.xl,
    )
  }

/**
 * Under the idle field, as the iOS app's `BeforeSearch`: the searches made lately, each with its
 * way out; then what the book teaches by subject (`explore`, the Quran tab's grid, running to the
 * screen's edges as it does there); then a few to try.
 */
@Composable
private fun Before(recents: List<SearchEntry>, history: History, run: (String) -> Unit, ask: (() -> Unit)?, explore: @Composable () -> Unit) {
  val margin = WSTokens.Space.pageMargin
  // The grid keeps its own margins, so the list's are each row's.
  val padding = listPadding
  val inset = Modifier.padding(horizontal = margin)
  LazyColumn(contentPadding = PaddingValues(top = padding.calculateTopPadding(), bottom = padding.calculateBottomPadding())) {
    // The way to ask rather than search, first, for someone who came to talk, as on iOS.
    if (ask != null) {
      item(key = "ask") { WayCard(stringResource(R.string.ask_submission_ai), inset.padding(vertical = WSTokens.Space.xs), onClick = ask) }
    }
    if (recents.isNotEmpty()) {
      item(key = "recent") {
        SectionTitle(stringResource(R.string.recent), modifier = inset) {
          RoleText(
            stringResource(R.string.clear),
            WSTokens.Role.labelSm,
            Modifier.clickable(role = Role.Button) { history.forget(History.Part.Searches) }.padding(WSTokens.Space.xs),
            tone = WSTokens.Color.accent,
          )
        }
      }
      items(recents, key = { "r${it.id}" }) { entry ->
        Box(inset) {
          Line(R.drawable.recent_glyph, entry.query, null, onClick = { run(entry.query) }) {
            IconButton(onClick = { history.forget(entry) }) {
              Icon(painterResource(R.drawable.close), stringResource(R.string.remove_recent, entry.query), Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
            }
          }
        }
      }
    }
    // A section's room between each, as the iOS app's search home keeps it.
    item(key = "explore") { Box(Modifier.padding(vertical = WSTokens.Space.lg)) { explore() } }
    item(key = "try") { SectionTitle(stringResource(R.string.try_examples), modifier = inset) }
    items(SearchQuery.examples, key = { "t$it" }) { q -> Box(inset) { Line(R.drawable.search, q, null, onClick = { run(q) }) } }
  }
}

/** What the words typed may mean, each a row that takes it, what Enter takes first. */
@Composable
private fun Suggestions(list: List<Suggestion>, catalog: Catalog, translation: Translation, take: (Suggestion) -> Unit) {
  LazyColumn(contentPadding = listPadding) {
    items(list, key = { it.toString() }) { s ->
      val (glyph, title, meta) = describe(s, catalog, translation)
      Line(glyph, title, meta, onClick = { take(s) })
    }
  }
}

/** A suggestion's glyph, what it is, and where, as the iOS app's `SuggestionRow` says them. */
@Composable
private fun describe(s: Suggestion, catalog: Catalog, translation: Translation): Triple<Int, String, String?> =
  when (s) {
    is Suggestion.Verse ->
      Triple(R.drawable.verse_glyph, stringResource(R.string.verse_named, s.key.toString()), catalog.chapter(s.key.chapter)?.title(translation))
    is Suggestion.Passage ->
      Triple(R.drawable.verse_glyph, stringResource(R.string.verses_named, s.ref.label), catalog.chapter(s.ref.chapter)?.title(translation))
    is Suggestion.Sura ->
      Triple(
        R.drawable.sura_glyph,
        catalog.chapter(s.number)?.title(translation) ?: stringResource(R.string.sura_number, s.number),
        stringResource(R.string.sura_number, s.number),
      )
    is Suggestion.Appendix -> Triple(R.drawable.document_glyph, stringResource(R.string.appendix_number, s.number), null)
    Suggestion.Introduction -> Triple(R.drawable.document_glyph, stringResource(R.string.introduction), stringResource(R.string.the_final_testament))
    is Suggestion.Search -> Triple(R.drawable.search, s.query, null)
    is Suggestion.Word -> Triple(R.drawable.word_glyph, "\"${s.word}\"", stringResource(R.string.word_alone))
    is Suggestion.Ask -> Triple(R.drawable.sparkle_glyph, stringResource(R.string.ask_submission_ai), s.query)
  }

/** A row of the field's lists: its glyph in the third ink, its name, a line beneath it, and what stands at its end. */
@Composable
private fun Line(@DrawableRes glyph: Int, title: String, meta: String?, onClick: () -> Unit, trailing: @Composable () -> Unit = {}) {
  Row(
    Modifier.fillMaxWidth().rowPress(onClick = onClick).padding(vertical = WSTokens.Space.xs),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Icon(painterResource(glyph), contentDescription = null, Modifier.size(WSTokens.Icon.lg), tint = WSTokens.Color.ink3.color)
    Column(Modifier.weight(1f).padding(vertical = WSTokens.Space.xs)) {
      RoleText(title, WSTokens.Role.label, maxLines = 2)
      if (meta != null) RoleText(meta, WSTokens.Role.subhead, tone = WSTokens.Color.ink3, maxLines = 1)
    }
    trailing()
  }
}

/** Passages named outright, each a section: the sura and the range as its title, which opens the sura there, then its verses. */
@Composable
private fun Passages(refs: List<SearchQuery.Reference>, quran: QuranSource, translation: Translation, catalog: Catalog, onVerse: (VerseKey) -> Unit) {
  var tries by remember { mutableIntStateOf(0) }
  val load by produceState<Load<List<Pair<SearchQuery.Reference, List<Verse>>>>>(Load.Waiting, refs, translation, tries) {
    value = Load.Waiting
    value = Load.of { refs.map { ref -> ref to quran.passage(ref.chapter, ref.first, minOf(ref.last, VerseKey.count(ref.chapter)), translation) } }
  }
  LoadView(load, retry = { tries++ }, Modifier.padding(LocalBars.current).padding(horizontal = WSTokens.Space.pageMargin)) { passages ->
    LazyColumn(contentPadding = listPadding, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
      for ((ref, verses) in passages) {
        item(key = "h${ref.label}") {
          val name = catalog.chapter(ref.chapter)?.title(translation)
          Box(Modifier.rowPress(onClick = { onVerse(VerseKey(ref.chapter, ref.first)) })) {
            SectionTitle(listOfNotNull(name, ref.label).joinToString(", "))
          }
        }
        items(verses, key = { "${ref.label}-${it.number}" }) { verse ->
          VerseBody(verse, Modifier.fillMaxWidth().glassSurface().clickable { onVerse(verse.key) }.padding(WSTokens.Space.md))
        }
      }
    }
  }
}

/**
 * A search's results: the sets it found as one row of chips, the order at its trailing end while
 * a set of matches is chosen, then the chosen set. Nothing found is a state of its own.
 */
@Composable
private fun Found(
  results: SearchResults,
  chosen: Segment,
  order: Order,
  query: String,
  translation: Translation,
  onVerse: (VerseKey) -> Unit,
  onSura: (Int) -> Unit,
  openDocument: (Int?, Int?) -> Unit,
) {
  if (results.isEmpty) {
    Box(Modifier.padding(LocalBars.current)) { EmptyState(stringResource(R.string.found_nothing, query)) }
    return
  }
  Column(Modifier.fillMaxSize()) {
    LazyColumn(contentPadding = listPadding, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
      item(key = "title-$chosen") { SectionTitle(segmentLabel(chosen), results.count(chosen)) }
      when (chosen) {
        Segment.Best -> items(results.suras, key = { "s${it.number}" }) { SuraRow(it, onClick = { onSura(it.number) }) }
        Segment.Documents -> {
          val documents = if (order == Order.Verses) results.documents.sortedWith(compareBy({ it.appendix ?: 0 }, { it.block })) else results.documents
          items(documents, key = { "d${it.appendix}-${it.block}" }) { hit ->
            DocumentCard(hit, results.words) {
              openDocument(hit.appendix, hit.block)
            }
          }
        }
        else -> {
          val hits =
            when (chosen) {
              Segment.Subtitles -> results.subtitles
              Segment.Footnotes -> results.footnotes
              else -> results.verses
            }
          hitItems(if (order == Order.Verses) hits.sortedBy { it.key } else hits, chosen, results.words, translation, onVerse)
        }
      }
    }
  }
}

private fun LazyListScope.hitItems(hits: List<Hit>, segment: Segment, words: List<String>, translation: Translation, onVerse: (VerseKey) -> Unit) {
  items(hits, key = { "${segment.name}${it.key}" }) { hit -> HitCard(hit, segment, words, translation) { onVerse(hit.key) } }
}

@Composable
private fun segmentLabel(segment: Segment): String =
  stringResource(
    when (segment) {
      Segment.Best -> R.string.best_matches
      Segment.Verses -> R.string.verses
      Segment.Subtitles -> R.string.subtitles
      Segment.Footnotes -> R.string.footnotes
      Segment.Documents -> R.string.appendices
    }
  )

/** The sets as one row of chips in the bar under the field, sideways when they run past the screen, the order at its end. */
@Composable
private fun Filters(found: List<Segment>, chosen: Segment, choose: (Segment) -> Unit, order: Order?, setOrder: (Order) -> Unit) {
  Row(
    // Space above only: the bar's own margin closes the row beneath.
    Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(start = WSTokens.Space.pageMargin, end = WSTokens.Space.pageMargin, top = WSTokens.Space.xs),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    for (segment in found) Chip(segmentLabel(segment), segment == chosen, onClick = { choose(segment) })
    if (order != null) {
      var open by remember { mutableStateOf(false) }
      Box {
        Chip(stringResource(if (order == Order.Relevance) R.string.relevance else R.string.verse_order), false, onClick = { open = true }, glyph = R.drawable.order_glyph)
        Popover(open, onClose = { open = false }, width = PopoverWidth) {
          Column(Modifier.padding(vertical = WSTokens.Space.xs)) {
            MenuChoice(stringResource(R.string.relevance), null, order == Order.Relevance, { setOrder(Order.Relevance); open = false })
            MenuChoice(stringResource(R.string.verse_order), null, order == Order.Verses, { setOrder(Order.Verses); open = false })
          }
        }
      }
    }
  }
}

/** The words of a query washed in the accent where they stand, as the site's `Highlight`. */
@Composable
private fun highlighted(text: String, words: List<String>, lead: String? = null): AnnotatedString {
  val wash = SpanStyle(background = WSTokens.Color.accentHighlight.color)
  val accent = SpanStyle(color = WSTokens.Color.accent.color)
  return buildAnnotatedString {
    if (lead != null) withStyle(accent) { append(lead) }
    val start = length
    append(text)
    for (range in SearchQuery.ranges(text, words)) addStyle(wash, start + range.first, start + range.last + 1)
  }
}

/**
 * A verse, subtitle or footnote the word search found, as the iOS app's `HitRow`: a card with its
 * key, what it is when not the verse, and the chevron that says it opens, then the verse whole or
 * a footnote's window around the words, the words washed. A tap opens the verse in its sura.
 */
@Composable
private fun HitCard(hit: Hit, segment: Segment, words: List<String>, translation: Translation, open: () -> Unit) {
  val action = stringResource(R.string.open_in_sura, hit.key.toString())
  Column(
    Modifier.fillMaxWidth().glassSurface().clickable(onClickLabel = action, role = Role.Button, onClick = open).padding(WSTokens.Space.md),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalAlignment = Alignment.CenterVertically) {
      RoleText(hit.key.toString(), WSTokens.Role.label, features = "tnum")
      if (segment != Segment.Verses) {
        RoleText(stringResource(if (segment == Segment.Footnotes) R.string.footnote else R.string.subtitle), WSTokens.Role.subhead, tone = WSTokens.Color.ink3)
      }
      Box(Modifier.weight(1f))
      Chevron()
    }
    Directed(translation) {
      if (segment == Segment.Footnotes) {
        Text(
          highlighted(SearchQuery.excerpt(hit.body, words), words, lead = "*${hit.key} "),
          Modifier.fillMaxWidth(),
          color = WSTokens.Color.ink1.color,
          style = WSTokens.Role.body.style().copy(fontStyle = if (translation.rightToLeft) FontStyle.Normal else FontStyle.Italic),
        )
      } else {
        // A verse whole, as the site sets it; only a footnote is cut to its words' window.
        Text(highlighted(hit.body, words), Modifier.fillMaxWidth(), color = WSTokens.Color.ink1.color, style = WSTokens.Role.verse.style())
      }
    }
  }
}

/**
 * A passage of the introduction or an appendix the word search found, as the iOS app's
 * `DocumentRow`: the document's title in small caps and the chevron, then the window around the
 * words. The documents are not on Android yet, so it opens the site's page at its block.
 */
@Composable
private fun DocumentCard(hit: DocumentHit, words: List<String>, open: () -> Unit) {
  val title = hit.appendix?.let { stringResource(R.string.appendix_titled, it, hit.title) } ?: stringResource(R.string.introduction)
  Column(
    Modifier.fillMaxWidth().glassSurface().clickable(role = Role.Button, onClick = open).padding(WSTokens.Space.md),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    Row(verticalAlignment = Alignment.CenterVertically) {
      RoleText(
        title,
        WSTokens.Role.subhead,
        Modifier.weight(1f).semantics { heading() },
        features = "smcp, c2sc",
        tracking = TextUnit(DOCUMENT_TRACKING, TextUnitType.Em),
      )
      Chevron()
    }
    Text(
      highlighted(SearchQuery.excerpt(hit.body, words, before = 12, length = 44), words),
      Modifier.fillMaxWidth(),
      color = WSTokens.Color.ink1.color,
      style = WSTokens.Role.body.style().copy(textAlign = TextAlign.Start),
    )
  }
}

private const val DOCUMENT_TRACKING = 0.06f

/** The chevron at a result's head, which says the card opens. */
@Composable
private fun Chevron() {
  Icon(painterResource(R.drawable.chevron_forward), contentDescription = null, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink3.color)
}

/** How many recent searches stand under the idle field. */
private const val RECENT_SHOWN = 8
