package org.wikisubmission.android.features.search

import androidx.activity.compose.BackHandler
import androidx.compose.runtime.DisposableEffect
import org.wikisubmission.android.design.BarWord
import org.wikisubmission.android.design.LocalFrame
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.android.features.quran.SelectionMark
import org.wikisubmission.android.features.quran.TextSheet
import org.wikisubmission.android.features.quran.VerseCopy
import org.wikisubmission.android.features.quran.VerseSelectionBar
import org.wikisubmission.android.features.topics.ExploreGrid
import org.wikisubmission.android.features.topics.TopicReads
import org.wikisubmission.android.features.history.History
import org.wikisubmission.android.features.history.SearchEntry
import android.os.SystemClock
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import org.wikisubmission.android.features.quran.Marks
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import org.wikisubmission.android.app.WikiSubmissionApp
import org.wikisubmission.android.design.CardShelf
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.PrimaryAction
import org.wikisubmission.android.features.assistant.AIConsent
import org.wikisubmission.android.features.assistant.AIConsentSheet
import org.wikisubmission.android.features.assistant.AssistantClient
import org.wikisubmission.android.features.assistant.LocalPathOpen
import org.wikisubmission.android.features.assistant.LocalSourceOpen
import org.wikisubmission.android.features.assistant.Scope
import org.wikisubmission.android.features.library.Work
import org.wikisubmission.android.features.library.WorkExtras
import org.wikisubmission.android.features.library.WorkShelf
import org.wikisubmission.android.features.quran.Citations
import org.wikisubmission.android.features.topics.Subject
import org.wikisubmission.android.features.topics.SubjectTones
import org.wikisubmission.android.features.topics.TopicTile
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
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.features.assistant.WayCard
import org.wikisubmission.android.features.quran.LocalOpen
import org.wikisubmission.android.app.Route
import org.wikisubmission.android.design.BarGlyph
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

/** One way into what a search found, as the iOS app's `FilterOption`: Best matches, a body of material, or a set of word matches. */
private data class FilterOption(val id: String, val label: String, val count: Int? = null, val opens: Boolean = false)

/**
 * One search's reads, as the iOS app's `SearchHome` holds them: the ranked search, the overview
 * and whether it has settled, the works the words name, whether the word search stands in for the
 * ranked one, whether the results are shown yet, and each body searched whole.
 */
private class SearchRun {
  var ranked by mutableStateOf<Load<List<RankedHit>>?>(null)
  var overview by mutableStateOf<Overview?>(null)
  var overviewSettled by mutableStateOf(true)
  var works by mutableStateOf<List<Work>?>(null)
  var wordsInstead by mutableStateOf(false)
  var revealed by mutableStateOf(false)
  var slow by mutableStateOf(false)
  val whole = mutableStateMapOf<String, Load<List<RankedHit>>>()
}

/** What a search found, as both the list and the filters above it read it (the iOS app's `Results`). */
private class Outcome(
  val hits: List<RankedHit>,
  val works: List<Work>,
  val suras: List<Chapter>,
  val topics: List<Subject>,
  val words: SearchResults?,
  val sets: List<Segment>,
  /** The word search's closest verses, in Best matches where no ranked results stand. */
  val closest: List<Hit>,
  val failed: Boolean,
  val bodies: List<Pair<String, List<RankedHit>>>,
  val nothing: Boolean,
  val options: List<FilterOption>,
  val chosen: String,
)

/**
 * Search, its own room as the iOS app keeps it: the field under the title, and beneath it the
 * recent searches, the subjects and a few to try while it is idle; what the words may mean as
 * they are typed, each a row that takes it. A search runs the Library's ranked search in its scope
 * (Everything or a section) beside SubmissionAI's overview and the works the words name, and in
 * Scripture the word search too; the results show once they are in, after the overview's grace:
 * the overview with its way to a follow-up, then Best matches (works, suras, topics, the top match
 * and each body's best few with the way to all of it), each body searched whole, and each set of
 * word matches, one row of chips in the bar choosing among them, the scope first with its way back
 * to everything. With AI off, or the ranked search out of reach, the word search stands in its
 * place. A verse or a sura named outright opens at once; several references set out as passages.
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
  onCite: (VerseKey) -> Unit,
) {
  val context = LocalContext.current
  val app = context.applicationContext as WikiSubmissionApp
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
  val permission by app.aiConsent.permission.collectAsStateWithLifecycle()
  val aiOn = permission == AIConsent.ALLOWED
  val scopes by app.scopes.all.collectAsStateWithLifecycle()
  LaunchedEffect(Unit) { app.scopes.load() }
  var subjects by remember { mutableStateOf(emptyList<Subject>()) }
  LaunchedEffect(Unit) { subjects = runCatching { topics.subjects() }.getOrDefault(emptyList()) }
  val search = remember(app) { RankedSearch(app.chats.client) }

  var field by rememberSaveable { mutableStateOf("") }
  var searched by rememberSaveable { mutableStateOf<String?>(null) }
  var scope by rememberSaveable { mutableStateOf(Scope.EVERYTHING) }
  var tries by remember { mutableIntStateOf(0) }
  var consenting by rememberSaveable { mutableStateOf(false) }
  // Results chosen among the results, each as it was found, in the order chosen, as the iOS
  // app's Select in Search, since the set each came from may be left for another.
  var selecting by remember { mutableStateOf(false) }
  val chosen = remember { mutableStateListOf<ChosenResult>() }
  var shownText by remember { mutableStateOf<Pair<String, String>?>(null) }
  val endSelecting = {
    selecting = false
    chosen.clear()
  }
  // A new search, or none, ends the choosing.
  LaunchedEffect(searched) { endSelecting() }
  // The tab bar steps aside while choosing, as the reader's does, so the actions stand clear.
  val frame = LocalFrame.current
  DisposableEffect(selecting) {
    frame.hideBars(selecting)
    onDispose { frame.hideBars(false) }
  }
  BackHandler(enabled = selecting) { endSelecting() }
  val everything = scope == Scope.EVERYTHING
  val scripture = scope == RankedHit.SCRIPTURE
  val scopeLabel = scopes.firstOrNull { it.id == scope }?.label ?: scope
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
  // A path on the site: the app's own screen for it, else the site's page.
  fun openPath(path: String) {
    if (path.startsWith("http://") || path.startsWith("https://")) {
      context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(path)))
      return
    }
    Route.of(path)?.let { found -> route?.invoke(found) } ?: context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(site + path)))
  }
  // Where a result leads: a verse in its sura, a document at the block found, a Library work in the app, or a page elsewhere.
  fun openSource(source: AssistantClient.Source) {
    when (source.kind) {
      "verse" -> source.verseKey?.let(onVerse)
      "appendix" -> source.number?.let { openDocument(it, source.block) }
      "introduction" -> openDocument(null, source.block)
      else -> source.url?.let(::openPath)
    }
  }

  fun submit(query: String) {
    val q = query.trim()
    if (q.isEmpty()) return
    focus.clearFocus()
    field = q
    history.recordSearch(q, scope)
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
      is Suggestion.Ask -> { focus.clearFocus(); route?.invoke(Route.Chat(draft = suggestion.query, scope = scope)) }
    }
  }

  val typing = field.isNotBlank() && field.trim() != searched
  val passages = searched?.let { SearchQuery.passages(it) }
  val showsResults = !typing && searched != null && passages == null
  val run = remember { SearchRun() }
  // The word search's sets are shown in Scripture, or in place of the ranked search.
  val wordSearch = scripture || run.wordsInstead

  // The results are read here, above the bar and the list, since the bar holds their chips.
  val load by produceState<Load<SearchResults>>(Load.Waiting, searched, translation, tries, showsResults && wordSearch) {
    value = Load.Waiting
    if (showsResults && wordSearch) value = Load.of { SearchResults.search(quran, searched.orEmpty(), translation, chapters) }
  }

  // Each search: the ranked search in the scope, its overview and the works it names at once,
  // the results shown once all are in and the overview has settled or had its grace.
  LaunchedEffect(searched, scope, aiOn, tries, showsResults) {
    run.ranked = null
    run.overview = null
    run.overviewSettled = true
    run.works = null
    run.wordsInstead = !aiOn
    run.revealed = false
    run.slow = false
    run.whole.clear()
    val q = searched
    if (!showsResults || q == null) return@LaunchedEffect
    val started = SystemClock.elapsedRealtime()
    fun done() =
      (!aiOn || run.ranked != null) && (scripture || run.works != null) && (!(scripture || run.wordsInstead) || load !is Load.Waiting)
    coroutineScope {
      // The works named, outside Scripture, whose works are its verses; a section's drawn from a wider read.
      if (!scripture) launch {
        val found = runCatching { app.library.find(q, if (everything) WORKS_SHOWN else WORKS_READ) }.getOrDefault(emptyList())
        run.works = found.filter { everything || it.sectionSlug == scope }.take(WORKS_SHOWN)
      }
      if (aiOn) {
        run.overviewSettled = false
        launch {
          run.overview = withTimeoutOrNull(GIVE_UP_AFTER) { search.overview(q, scope) }
          run.overviewSettled = true
        }
        launch {
          delay(SLOW_AFTER)
          run.slow = true
        }
        launch {
          val found = withTimeoutOrNull(GIVE_UP_AFTER) { Load.of { search.ranked(q, scope, if (scripture) SCRIPTURE_COUNT else null) } } ?: Load.Failed(connection = true)
          // Out of reach, the ranking by meaning gives way to the Quran's own words, the failure unsaid.
          if (found is Load.Failed && !scripture) run.wordsInstead = true
          run.ranked = found
        }
      }
      launch {
        while (!done()) delay(TICK)
        while (true) {
          val elapsed = SystemClock.elapsedRealtime() - started
          if (elapsed >= STAGED_FOR && (run.overviewSettled || elapsed >= OVERVIEW_GRACE)) break
          delay(TICK)
        }
        run.revealed = true
      }
    }
  }

  var picked by rememberSaveable(searched, scope) { mutableStateOf<String?>(null) }
  var order by rememberSaveable { mutableStateOf(Order.Relevance) }
  val bestLabel = stringResource(R.string.best_matches)
  val appendicesLabel = stringResource(R.string.appendices)
  val elsewhereLabel = stringResource(R.string.elsewhere)
  fun bodyTitle(body: String) =
    when (body) {
      RankedHit.APPENDICES -> appendicesLabel
      RankedHit.ELSEWHERE -> elsewhereLabel
      else -> scopes.firstOrNull { it.id == body }?.label ?: body
    }
  val setLabels = Segment.entries.associateWith { segmentLabel(it) }
  val outcome =
    searched?.takeIf { showsResults }?.let { q ->
      val hits = (run.ranked as? Load.Ready)?.value.orEmpty()
      val words = (load as? Load.Ready)?.value
      val works = run.works.orEmpty()
      val suras = if (scripture || everything) words?.suras ?: Suggestion.named(SearchQuery.words(q).joinToString(" "), chapters) else emptyList()
      // The topics the words name, a few, under Everything, as the site's search names them.
      val named = if (everything) SearchQuery.topicsNamed(subjects, q) else emptyList()
      val sets = if (wordSearch) words?.found.orEmpty().filter { it != Segment.Best } else emptyList()
      // A search that could not be made says so where nothing else stands.
      val failed = sets.isEmpty() && (run.ranked is Load.Failed || (wordSearch && load is Load.Failed))
      val bodies = if (everything) RankedHit.byBody(hits) else emptyList()
      // With AI off, or the ranking out of reach, the word search's closest verses stand in Best
      // matches for the ranked results, so a search answers before a set is chosen.
      val closest = if (hits.isEmpty() && Segment.Verses in sets) words?.verses.orEmpty().sortedByDescending { it.score }.take(CLOSEST_VERSES) else emptyList()
      val nothing = run.revealed && hits.isEmpty() && !failed && works.isEmpty() && suras.isEmpty() && named.isEmpty() && sets.isEmpty()
      val options = buildList {
        if (works.isNotEmpty() || suras.isNotEmpty() || named.isNotEmpty() || hits.isNotEmpty() || closest.isNotEmpty() || failed || sets.isEmpty()) {
          val best = works.size + suras.size + named.size + hits.size + closest.size
          add(FilterOption(BEST, bestLabel, best.takeIf { it > 0 }))
        }
        for ((body, _) in bodies) add(FilterOption(BODY + body, bodyTitle(body), opens = true))
        for (set in sets) add(FilterOption(SET + set.name, setLabels.getValue(set), opens = true))
      }
      val chosen = picked?.takeIf { id -> options.any { it.id == id } } ?: options.firstOrNull()?.id ?: BEST
      Outcome(hits, works, suras, named, words, sets, closest, failed, bodies, nothing, options, chosen)
    }
  // Scripture under Everything is every result in the Quran, so choosing it searches the Quran itself.
  fun choose(id: String) {
    if (everything && id == BODY + RankedHit.SCRIPTURE) scope = RankedHit.SCRIPTURE else picked = id
  }

  // The field belongs to the bar, as the iOS app's searchable field does, and so do the results'
  // chips, as its scope bar does, so they stand on the bar's ground and the list passes under them.
  val opens = org.wikisubmission.android.features.quran.LocalOpen.current
  // Whether the results hold anything to choose, so Select stands in the bar: a passage, a verse,
  // subtitle, footnote or document the words matched, or a ranked result of any kind.
  val matched = outcome?.words
  val hasChoices =
    passages != null || outcome?.closest?.isNotEmpty() == true || outcome?.hits?.isNotEmpty() == true ||
      (matched != null && (matched.verses.isNotEmpty() || matched.subtitles.isNotEmpty() || matched.footnotes.isNotEmpty() || matched.documents.isNotEmpty()))
  val selectable = searched != null && !typing && hasChoices && !selecting
  val bar: @Composable () -> Unit = if (selecting) {
    {
      StackBar(
        endSelecting,
        title = {
          RoleText(
            if (chosen.isEmpty()) stringResource(R.string.select_results) else stringResource(R.string.selected_count, chosen.size),
            WSTokens.Role.label,
            Modifier.semantics { heading() },
            features = TABULAR,
            maxLines = 1,
          )
        },
        actions = { BarWord(stringResource(R.string.done), endSelecting) },
      )
    }
  } else {
    {
    RoomBar(
      stringResource(R.string.search),
      // SubmissionAI and what was read and searched, as the iPhone app's Search bar carries them.
      actions = opens?.let { open ->
        {
          if (selectable) BarGlyph(R.drawable.select_glyph, stringResource(R.string.select)) { selecting = true }
          BarGlyph(R.drawable.sparkle_glyph, stringResource(R.string.submission_ai)) { open(Route.Chat()) }
          BarGlyph(R.drawable.clock_glyph, stringResource(R.string.history)) { open(Route.History()) }
        }
      },
    ) {
      Column {
        SearchField(
          field,
          onValue = {
            field = it
            // An emptied field starts afresh: the search goes, and with it a narrowing to one place.
            if (it.isBlank()) {
              searched = null
              scope = Scope.EVERYTHING
            }
          },
          prompt = stringResource(R.string.search_prompt),
          onSubmit = { submit(field) },
          modifier = Modifier.padding(horizontal = WSTokens.Space.pageMargin),
        )
        // A row of one stands for its count alone; with AI off it also carries the way to the overview.
        val shows = outcome != null && run.revealed && !outcome.nothing &&
          (outcome.options.size > 1 || outcome.options.firstOrNull()?.count != null || !aiOn || !everything)
        if (outcome != null && shows) {
          val ordered = outcome.chosen.startsWith(SET)
          Filters(
            outcome.options,
            outcome.chosen,
            ::choose,
            scopeLabel.takeIf { !everything },
            back = { scope = Scope.EVERYTHING },
            turnOnAI = { consenting = true }.takeIf { !aiOn },
            order = order.takeIf { ordered },
            setOrder = { order = it },
          )
        }
      }
    }
    }
  }
  // The lists take the bar's height as their own padding and scroll beneath it, as Bookmarks'
  // does, rather than being cut off at its edge.
  val choosing =
    Choosing(
      selecting,
      chosen,
      pick = { choice ->
        val at = chosen.indexOfFirst { it.id == choice.id }
        if (at >= 0) chosen.removeAt(at) else chosen.add(choice)
      },
      start = { choice ->
        selecting = true
        chosen.clear()
        chosen.add(choice)
      },
      about = onCite,
      onText = { shownText = it },
    )
  RoomScaffold(bar = bar) { padding ->
    CompositionLocalProvider(LocalBars provides padding, LocalChoosing provides choosing) {
     Box(Modifier.fillMaxSize()) {
      Column(Modifier.fillMaxSize()) {
        when {
          typing -> Suggestions(Suggestion.list(field, chapters).filter { route != null || it !is Suggestion.Ask }, catalog, translation, ::take)
          searched == null ->
            Before(recents, history, ::submit, ask = route?.let { { it(Route.Chat(scope = scope)) } }) { ExploreGrid(topics, onTopic, onAll = onTopics) }
          passages != null -> Passages(passages, quran, translation, catalog, onVerse)
          outcome != null -> {
            val q = searched.orEmpty()
            val status =
              stringResource(
                when {
                  !run.revealed && run.ranked != null && !run.overviewSettled -> R.string.writing_overview
                  run.slow -> R.string.still_searching
                  else -> R.string.searching
                }
              )
            // Footnotes, linked works and citations in the overview open where they point, a verse in its sheet.
            CompositionLocalProvider(LocalSourceOpen provides { source -> source.verseKey?.let(onCite) ?: openSource(source) }, LocalPathOpen provides ::openPath) {
              Citations(onCite) {
                Results(
                  outcome,
                  run,
                  status,
                  q,
                  scope = scopes.firstOrNull { it.id == scope } ?: Scope(scope, scopeLabel, ""),
                  aiOn = aiOn,
                  order = order,
                  translation = translation,
                  bodyTitle = ::bodyTitle,
                  suraName = { catalog.chapter(it)?.title(translation) },
                  choose = ::choose,
                  setScope = { scope = it },
                  retry = { tries++ },
                  searchWhole = { body ->
                    if (everything && body != RankedHit.APPENDICES && body != RankedHit.ELSEWHERE && run.whole[body] == null) {
                      run.whole[body] = Load.Waiting
                      val found = withTimeoutOrNull(GIVE_UP_AFTER) { Load.of { search.ranked(q, body).filter { it.body == body } } }
                      run.whole[body] = found ?: Load.Failed(connection = true)
                    }
                  },
                  open = ::openSource,
                  cite = { source -> source.verseKey?.let(onCite) ?: openSource(source) },
                  followUp = { overview -> route?.invoke(Route.Chat(scope = scope, typing = true, opening = overview.opening(q))) },
                  ask = { route?.invoke(Route.Chat(draft = q, scope = scope)) },
                  turnOnAI = { consenting = true },
                  search = ::submit,
                  onVerse = onVerse,
                  onSura = onSura,
                  onTopic = onTopic,
                  onWork = { route?.invoke(Route.Work(it.slug)) },
                  openDocument = ::openDocument,
                )
              }
            }
          }
        }
      }
      if (selecting) {
        // The verses alone are noted as looked at, and one verse alone is Ask's subject; the
        // words are every result chosen, the book's own first in its order (`ChosenResult.text`).
        val verses = chosen.filter { it.isVerse }.mapNotNull { it.key }
        VerseSelectionBar(
          verses,
          words = { ChosenResult.text(chosen.toList()) },
          onText = { shownText = it },
          onDone = endSelecting,
          Modifier.align(Alignment.BottomCenter),
          count = chosen.size,
          title = if (verses.size == chosen.size) VerseCopy.label(verses) else stringResource(R.string.selected_count, chosen.size),
          question = ChosenResult.question(chosen.toList()),
        )
      }
     }
    }
  }
  shownText?.let { (title, words) -> TextSheet(title, words, onClose = { shownText = null }) }
  if (consenting) AIConsentSheet(onClose = { consenting = false })
}

/**
 * A ranked result with its long press: a verse's own menu, which can choose it, where the card is
 * a verse; else Open, Copy, Share where it lives on the web, and Select. Any kind can be chosen.
 */
@Composable
private fun HeldCard(hit: RankedHit, open: (AssistantClient.Source) -> Unit) {
  val place = hit.places.firstOrNull()
  val key = place?.at?.verseKey
  if (hit.kind == ResultKind.Verse && place != null && key != null) {
    HeldVerse(key, SearchQuery.unmarked(SearchQuery.versePreview(place.text).first), open = { open(place.at) }) { press, chosen ->
      ResultCard(hit, open, press = press, chosen = chosen)
    }
  } else {
    HeldResult(hit.title, place?.text.orEmpty(), hit.url, choice(hit), open = place?.let { { open(it.at) } }) { press, chosen ->
      ResultCard(hit, open, press = press, chosen = chosen)
    }
  }
}

/**
 * What choosing a ranked result takes, as the iOS app's `choice`: a verse or a footnote where it
 * stands in the book, any other passage under its title with its first place's words.
 */
private fun choice(hit: RankedHit): ChosenResult? {
  val place = hit.places.firstOrNull() ?: return null
  return when (hit.kind) {
    ResultKind.Verse -> place.at.verseKey?.let { ChosenResult.verse(it, SearchQuery.unmarked(SearchQuery.versePreview(place.text).first)) }
    ResultKind.Footnote ->
      place.at.verseKey?.let { ChosenResult.footnote(it, SearchQuery.unmarked(SearchQuery.droppingKey(SearchQuery.versePreview(place.text).first))) }
    else -> ChosenResult.passage(hit.id, hit.title, SearchQuery.unmarked(place.text))
  }
}

/** Filter ids: Best matches, a body of the ranked search, a set of the word search. */
private const val BEST = "best"
private const val BODY = "body:"
private const val SET = "set:"

/** How long the overview may hold the results back, how long the search's stages stand at least, when it says it is still searching, and when it gives up. */
private const val OVERVIEW_GRACE = 2800L
private const val STAGED_FOR = 900L
private const val SLOW_AFTER = 3000L
private const val GIVE_UP_AFTER = 15_000L
private const val TICK = 50L

/** How many of everything's results Best matches shows, and how many of each body past the top match. */
private const val BEST_COUNT = 10
private const val BODY_PREVIEW = 2

/** How many of the word search's verses Best matches shows when they stand in for the ranked results. */
private const val CLOSEST_VERSES = 5

/** How many documents a search in Scripture asks for, as the site's results page does. */
private const val SCRIPTURE_COUNT = 10

/** How many works by name Best matches shows, and how many a section's are drawn from. */
private const val WORKS_SHOWN = 6
private const val WORKS_READ = 60

/** A whole section's search answers this many at most. */
private const val WHOLE_BOUND = 30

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
          HeldVerse(verse.key, verse.text, open = { onVerse(verse.key) }) { press, chosen ->
            VerseBody(verse, Modifier.fillMaxWidth().glassSurface().then(press).padding(WSTokens.Space.md), chosen = chosen)
          }
        }
      }
    }
  }
}

/**
 * What a search shows, as the iOS app's `found`: the results' shapes while it runs; nothing found as
 * a state of its own with the ways on; else the overview, a hairline, and the set chosen: Best
 * matches, a body searched whole, or a set of word matches.
 */
@Composable
private fun Results(
  outcome: Outcome,
  run: SearchRun,
  status: String,
  query: String,
  scope: Scope,
  aiOn: Boolean,
  order: Order,
  translation: Translation,
  bodyTitle: (String) -> String,
  suraName: (Int) -> String?,
  choose: (String) -> Unit,
  setScope: (String) -> Unit,
  retry: () -> Unit,
  searchWhole: suspend (String) -> Unit,
  open: (AssistantClient.Source) -> Unit,
  cite: (AssistantClient.Source) -> Unit,
  followUp: (Overview) -> Unit,
  ask: () -> Unit,
  turnOnAI: () -> Unit,
  search: (String) -> Unit,
  onVerse: (VerseKey) -> Unit,
  onSura: (Int) -> Unit,
  onTopic: (String) -> Unit,
  onWork: (Work) -> Unit,
  openDocument: (Int?, Int?) -> Unit,
) {
  val margin = WSTokens.Space.pageMargin
  val inset = Modifier.padding(horizontal = margin)
  val bars = LocalBars.current
  val everything = scope.id == Scope.EVERYTHING
  val chosenBody = outcome.chosen.takeIf { it.startsWith(BODY) }?.removePrefix(BODY)
  val chosenSet = outcome.chosen.takeIf { it.startsWith(SET) }?.removePrefix(SET)?.let { name -> Segment.entries.firstOrNull { it.name == name } }
  // A body's filter chosen searches it whole, once.
  if (chosenBody != null) LaunchedEffect(query, chosenBody) { searchWhole(chosenBody) }
  val list = rememberLazyListState()
  val overview = run.overview
  // A new set lands where the results begin, past the overview, rather than wherever the last was scrolled to.
  val top = if (overview != null) 1 else 0
  LaunchedEffect(outcome.chosen) { if (list.firstVisibleItemIndex > top) list.scrollToItem(top) }
  val card: LazyListScope.(String, List<RankedHit>) -> Unit = { prefix, hits ->
    itemsIndexed(hits, key = { i, _ -> "$prefix$i" }) { _, hit -> Box(inset) { HeldCard(hit, open) } }
  }
  fun LazyListScope.caption(key: String, words: Int) {
    item(key = key) { RoleText(stringResource(words), WSTokens.Role.caption, inset, tone = WSTokens.Color.ink3) }
  }
  // The way on from a body: the Quran to every match of its words in Scripture, the appendices to
  // their search there, and a section not searched whole to the search narrowed to it.
  fun LazyListScope.moreIn(body: String, shownWhole: Boolean) {
    val target = if (body == RankedHit.APPENDICES) RankedHit.SCRIPTURE else body
    if (target == RankedHit.ELSEWHERE || (shownWhole && body != RankedHit.SCRIPTURE)) return
    item(key = "more-$body") {
      val label =
        when (body) {
          RankedHit.SCRIPTURE -> stringResource(R.string.every_result_in_quran)
          RankedHit.APPENDICES -> stringResource(R.string.more_in_appendices)
          else -> stringResource(R.string.more_in, bodyTitle(body))
        }
      Box(inset) { GlassAction(label, R.drawable.arrow_forward, { setScope(target) }, after = true) }
    }
  }
  LazyColumn(
    state = list,
    contentPadding = PaddingValues(top = bars.calculateTopPadding(), bottom = bars.calculateBottomPadding() + WSTokens.Space.xl),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    if (!run.revealed) {
      item(key = "shapes") { Box(inset) { ResultShapes(status) } }
      return@LazyColumn
    }
    if (outcome.nothing) {
      item(key = "ways") { Box(inset) { WaysOn(query, scope, aiOn, everything = { setScope(Scope.EVERYTHING) }, ask = ask, turnOnAI = turnOnAI, search = search) } }
      return@LazyColumn
    }
    if (overview != null) {
      item(key = "overview") { Box(inset.padding(top = WSTokens.Space.sm)) { OverviewBlock(overview, margin, cite) { followUp(overview) } } }
      // The results' top, a hairline parting them from the overview with room on either side.
      item(key = "top") {
        Box(inset.padding(vertical = WSTokens.Space.md).fillMaxWidth().height(WSTokens.hairline).background(WSTokens.Color.hairline1.color))
      }
    }
    when {
      outcome.chosen == BEST -> {
        if (outcome.works.isNotEmpty()) {
          item(key = "works-title") { SectionTitle(stringResource(R.string.works), modifier = inset) }
          // The shelf reaches the screen's edges, its cards on the page's margin, as the Library's.
          item(key = "works") { WorkShelf(outcome.works, WorkExtras(), onWork) }
        }
        if (outcome.suras.isNotEmpty()) {
          item(key = "suras-title") { SectionTitle(stringResource(R.string.suras), modifier = inset) }
          items(outcome.suras, key = { "s${it.number}" }) { Box(inset) { SuraRow(it, onClick = { onSura(it.number) }) } }
        }
        if (outcome.topics.isNotEmpty()) {
          item(key = "topics-title") { SectionTitle(stringResource(R.string.topics), modifier = inset) }
          // As the Quran tab's subjects stand: a row of tiles in each kind's tones.
          item(key = "topics") {
            CardShelf(outcome.topics, wide = false) { subject, modifier ->
              TopicTile(subject.title, SubjectTones.tone(outcome.topics.indexOf(subject)), modifier) { onTopic(subject.slug) }
            }
          }
        }
        val words = outcome.words
        if (outcome.closest.isNotEmpty() && words != null) {
          item(key = "closest-title") { SectionTitle(stringResource(R.string.verses), modifier = inset) }
          items(outcome.closest, key = { "c${it.key}" }) { hit ->
            Box(inset) {
              HeldVerse(hit.key, hit.body, open = { onVerse(hit.key) }) { press, chosen ->
                HitCard(hit, Segment.Verses, words.words, translation, suraName(hit.key.chapter), press = press, chosen = chosen) { onVerse(hit.key) }
              }
            }
          }
          if (words.count(Segment.Verses) > outcome.closest.size) {
            item(key = "closest-all") {
              Box(inset) {
                GlassAction(stringResource(R.string.all_verses, words.count(Segment.Verses)), R.drawable.arrow_forward, { choose(SET + Segment.Verses.name) }, after = true)
              }
            }
          }
        }
        if (outcome.failed) {
          item(key = "failed") {
            Column(inset, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
              RoleText(stringResource(R.string.search_unavailable), WSTokens.Role.subhead, tone = WSTokens.Color.danger, weight = FontWeight.SemiBold)
              GlassAction(stringResource(R.string.try_again), null, retry)
            }
          }
        }
        val hits = outcome.hits
        if (scope.id == RankedHit.SCRIPTURE && hits.isNotEmpty() && translation != Translation.English) caption("english", R.string.english_library)
        if (hits.isNotEmpty() && everything && outcome.bodies.size > 1) {
          val best = hits.maxBy { it.score }
          item(key = "top-title") { SectionTitle(stringResource(R.string.top_match), modifier = inset) }
          card("top", listOf(best))
          for ((body, found) in outcome.bodies) {
            val rest = found.filter { it != best }.take(BODY_PREVIEW)
            if (rest.isEmpty()) continue
            item(key = "title-$body") { SectionTitle(bodyTitle(body), modifier = inset) }
            card("b$body-", rest)
            if (found.size > rest.size + (if (best in found) 1 else 0) || RankedHit.holdsMore(found)) {
              item(key = "all-$body") {
                Box(inset) { GlassAction(stringResource(R.string.all_of, bodyTitle(body)), R.drawable.arrow_forward, { choose(BODY + body) }, after = true) }
              }
            }
          }
        } else if (hits.isNotEmpty()) {
          card("h", if (everything) hits.sortedByDescending { it.score }.take(BEST_COUNT) else RankedHit.inScope(hits))
          if (!everything && hits.size >= WHOLE_BOUND) caption("closest", R.string.closest_30)
        }
      }
      chosenBody != null -> {
        val all = (run.whole[chosenBody] as? Load.Ready)?.value
        // Its few from Best matches until the whole section is in.
        card("w$chosenBody-", all ?: outcome.bodies.firstOrNull { it.first == chosenBody }?.second.orEmpty())
        if (all != null && all.size >= WHOLE_BOUND) caption("closest", R.string.closest_30)
        moreIn(chosenBody, shownWhole = all != null)
      }
      chosenSet != null && outcome.words != null -> {
        val words = outcome.words
        item(key = "title-$chosenSet") { SectionTitle(segmentLabel(chosenSet), words.count(chosenSet), modifier = inset) }
        if (chosenSet == Segment.Documents) {
          val documents = if (order == Order.Verses) words.documents.sortedWith(compareBy({ it.appendix ?: 0 }, { it.block })) else words.documents
          items(documents, key = { "d${it.appendix}-${it.block}" }) { hit ->
            val title = hit.appendix?.let { stringResource(R.string.appendix_titled, it, hit.title) } ?: stringResource(R.string.introduction)
            val body = Marks.plain(SearchQuery.unmarked(hit.body))
            // Copy takes the document's name and the passage's words, as choosing it does.
            val choice = ChosenResult.passage("document ${hit.appendix ?: 0} ${hit.block}", title, body)
            Box(inset) {
              HeldResult(title, body, null, choice, open = { openDocument(hit.appendix, hit.block) }) { press, chosen ->
                DocumentCard(hit, title, words.words, press, chosen)
              }
            }
          }
        } else {
          val hits =
            when (chosenSet) {
              Segment.Subtitles -> words.subtitles
              Segment.Footnotes -> words.footnotes
              else -> words.verses
            }
          items(if (order == Order.Verses) hits.sortedBy { it.key } else hits, key = { "${chosenSet.name}${it.key}" }) { hit ->
            Box(inset) {
              // A subtitle or a footnote is chosen as itself, not as the verse's words; held, it
              // offers the verse's menu, whose Select starts with it.
              val choice =
                when (chosenSet) {
                  Segment.Subtitles -> ChosenResult.subtitle(hit.key, hit.body)
                  Segment.Footnotes -> ChosenResult.footnote(hit.key, hit.body)
                  else -> ChosenResult.verse(hit.key, hit.body)
                }
              HeldVerse(hit.key, hit.body, open = { onVerse(hit.key) }, choice = choice) { press, chosen ->
                HitCard(hit, chosenSet, words.words, translation, suraName(hit.key.chapter), press = press, chosen = chosen) { onVerse(hit.key) }
              }
            }
          }
        }
      }
    }
  }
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

/**
 * The ways into what a search found as one row of chips in the bar under the field, sideways when
 * they run past the screen, as the iOS app's `filters`: the scope a search is narrowed to first,
 * with the way back to everything; Best matches with its count; each body of material and each set
 * of word matches with its magnifier, turned to a check once chosen; with AI off the overview it
 * would write, in the accent; and the order while a set of word matches is chosen.
 */
@Composable
private fun Filters(
  options: List<FilterOption>,
  chosen: String,
  choose: (String) -> Unit,
  scopeLabel: String?,
  back: () -> Unit,
  turnOnAI: (() -> Unit)?,
  order: Order?,
  setOrder: (Order) -> Unit,
) {
  // A new search's row starts at its beginning, not where the last row was slid to.
  val slid = rememberScrollState()
  LaunchedEffect(scopeLabel, options.map { it.id }) { slid.scrollTo(0) }
  Row(
    // Space above only: the bar's own margin closes the row beneath.
    Modifier.fillMaxWidth().horizontalScroll(slid).padding(start = WSTokens.Space.pageMargin, end = WSTokens.Space.pageMargin, top = WSTokens.Space.xs),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    if (scopeLabel != null) {
      val heard = stringResource(R.string.searching_in, scopeLabel)
      Chip(scopeLabel, false, back, Modifier.semantics { contentDescription = heard }, after = R.drawable.close)
    }
    for (option in options) {
      val on = option.id == chosen
      Chip(option.label, on, onClick = { choose(option.id) }, count = option.count, after = if (!option.opens) null else if (on) R.drawable.check else R.drawable.search)
    }
    // The row's one way on rather than a choice among its sets, so the accent leads it.
    if (turnOnAI != null) PrimaryAction(stringResource(R.string.ai_overview), turnOnAI, glyph = R.drawable.sparkle_glyph, small = true)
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
private fun highlighted(text: String, words: List<String>): AnnotatedString {
  val wash = SpanStyle(background = WSTokens.Color.accentHighlight.color)
  return buildAnnotatedString {
    append(text)
    for (range in SearchQuery.ranges(text, words)) addStyle(wash, range.first, range.last + 1)
  }
}

/**
 * A verse, subtitle or footnote the word search found, as the iOS app's `HitRow`: a card with its
 * key, what it is when not the verse, and the chevron that says it opens, then the verse whole or
 * a footnote's window around the words, the words washed. A tap opens the verse in its sura.
 */
@Composable
private fun HitCard(
  hit: Hit,
  segment: Segment,
  words: List<String>,
  translation: Translation,
  sura: String?,
  press: Modifier? = null,
  chosen: Boolean? = null,
  open: () -> Unit,
) {
  val action = stringResource(R.string.open_in_sura, hit.key.toString())
  Column(
    Modifier.fillMaxWidth().glassSurface().then(press ?: Modifier.clickable(onClickLabel = action, role = Role.Button, onClick = open)).padding(WSTokens.Space.md),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalAlignment = Alignment.CenterVertically) {
      VerseHead(
        hit.key.toString(),
        when (segment) {
          Segment.Footnotes -> stringResource(R.string.footnote)
          Segment.Subtitles -> stringResource(R.string.subtitle)
          else -> null
        },
        sura?.let { stringResource(R.string.sura_named, hit.key.chapter, it) },
        Modifier.weight(1f),
      )
      if (chosen != null) SelectionMark(chosen) else Chevron()
    }
    Directed(translation) {
      if (segment == Segment.Footnotes) {
        Text(
          highlighted(SearchQuery.excerpt(hit.body, words), words),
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
 * `DocumentRow`: the document's title and the chevron, then the window around the words. `press`
 * opens it at its block; while results are being chosen, its mark stands for the chevron
 * (`chosen`) and the press chooses it.
 */
@Composable
private fun DocumentCard(hit: DocumentHit, title: String, words: List<String>, press: Modifier, chosen: Boolean?) {
  Column(
    Modifier.fillMaxWidth().glassSurface().then(press).padding(WSTokens.Space.md),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    Row(verticalAlignment = Alignment.CenterVertically) {
      RoleText(
        title,
        WSTokens.Role.label,
        Modifier.weight(1f).semantics { heading() },
      )
      if (chosen != null) SelectionMark(chosen) else Chevron()
    }
    Text(
      highlighted(SearchQuery.excerpt(hit.body, words, before = 12, length = 44), words),
      Modifier.fillMaxWidth(),
      color = WSTokens.Color.ink1.color,
      style = WSTokens.Role.body.style().copy(textAlign = TextAlign.Start),
    )
  }
}

/** How many recent searches stand under the idle field. */
private const val RECENT_SHOWN = 8
