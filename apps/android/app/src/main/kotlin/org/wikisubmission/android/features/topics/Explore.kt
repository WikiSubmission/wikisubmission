package org.wikisubmission.android.features.topics

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.PrimaryAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.RowShelf
import org.wikisubmission.android.design.SearchField
import org.wikisubmission.android.design.SectionHeader
import org.wikisubmission.android.design.Segmented
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.android.design.ToneTile
import org.wikisubmission.android.design.rowPress
import org.wikisubmission.android.features.search.SearchQuery
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * What the book teaches by subject as one grid to wander, as the iOS app's `ExploreGrid` on the
 * Quran tab: under Explore, whose chevron and list button open every subject (`onAll`), with the
 * shuffle that draws again; the topics, themes and figures together, two dozen drawn once a
 * launch and kept, two to a row, each opening its topic's page; Explore all at its foot. Until the
 * subjects come it stands as blank tiles in the quiet fill; it folds away if they never come.
 */
@Composable
fun ExploreGrid(topics: TopicReads, onTopic: (String) -> Unit, onAll: () -> Unit) {
  var tiles by remember { mutableStateOf(ExploreDraw.kept) }
  var all by remember { mutableStateOf(emptyList<Subject>()) }
  var loading by remember { mutableStateOf(tiles.isEmpty()) }
  // Drawn once a launch and kept: drawn afresh each time it showed, coming back from a topic would
  // deal a new grid under the reader, whose place in it was gone.
  LaunchedEffect(Unit) {
    all = runCatching { topics.subjects() }.getOrDefault(emptyList())
    if (ExploreDraw.kept.isEmpty()) ExploreDraw.kept = ExploreDraw.drawn(all)
    tiles = ExploreDraw.kept
    loading = false
  }
  if (!loading && tiles.isEmpty()) return
  val margin = WSTokens.Space.pageMargin
  val gap = WSTokens.Space.sm
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    SectionHeader(stringResource(R.string.explore), more = onAll.takeIf { tiles.isNotEmpty() }) {
      GlassAction(null, R.drawable.shuffle_glyph, {
        if (all.isNotEmpty()) {
          ExploreDraw.kept = ExploreDraw.drawn(all)
          tiles = ExploreDraw.kept
        }
      }, description = stringResource(R.string.shuffle))
      GlassAction(null, R.drawable.list_glyph, onAll, description = stringResource(R.string.list))
    }
    Column(Modifier.padding(horizontal = margin), verticalArrangement = Arrangement.spacedBy(gap)) {
      // Tones by place in the grid, in the topics' turn of six: no two side by side or one above
      // another share one, whatever kinds the draw mixed.
      val cells: List<Subject?> = if (tiles.isEmpty()) List(4) { null } else tiles
      for ((row, pair) in cells.chunked(2).withIndex()) {
        Row(horizontalArrangement = Arrangement.spacedBy(gap)) {
          for ((column, subject) in pair.withIndex()) {
            val place = row * 2 + column
            if (subject == null) {
              Box(Modifier.weight(1f).aspectRatio(WSTokens.Aspect.tile).clip(RoundedCornerShape(WSTokens.Radius.card)).background(WSTokens.Color.fill.color))
            } else {
              TopicTile(subject.title, SubjectTones.tone(place), Modifier.weight(1f)) { onTopic(subject.slug) }
            }
          }
          if (pair.size == 1) Spacer(Modifier.weight(1f))
        }
      }
    }
    Box(Modifier.padding(start = margin, top = WSTokens.Space.xs)) {
      GlassAction(stringResource(R.string.explore_all), R.drawable.grid_glyph, onAll)
    }
  }
}

/**
 * Subjects as small tiles in three rows that swipe as one, as the iOS app's `SubjectWall`: in order
 * along the first row, then the second and the third, each opening its topic's page. The tone is the tile's
 * place, one step along a row and two down a column, so no two neighbors share one.
 */
@Composable
fun SubjectWall(subjects: List<Subject>, onTopic: (String) -> Unit) {
  val placed = remember(subjects) { SubjectRows.placed(subjects) }
  RowShelf(placed, key = { it.subject.slug }, rows = SubjectRows.rows(subjects.size), tiles = true) { (subject, column, row) ->
    TopicTile(subject.title, SubjectTones.tone(column + 2 * row)) { onTopic(subject.slug) }
  }
}

/** A subject as a tile, as the iOS app's `TopicTile`: its name on its tone, a tap opening its page. */
@Composable
fun TopicTile(title: String, tone: org.wikisubmission.tokens.Tone, modifier: Modifier = Modifier, onClick: () -> Unit) {
  ToneTile(
    tone,
    modifier.rowPress(bleeds = false, onClick = onClick).clearAndSetSemantics {
      contentDescription = title
      role = Role.Button
      onClick { onClick(); true }
    },
    // Three lines stand a hair taller than a small tile's padding leaves, so the foot gives a little.
    foot = WSTokens.Space.xs,
  ) {
    RoleText(title, WSTokens.Role.heading, tone = WSTokens.Color.accentInk, maxLines = 3, hyphenate = true)
  }
}

/**
 * A subject as a row, as the iOS app's `TopicRow`: its name, the opening of its account beneath in
 * two lines where the list has it, and how many statements the Library makes on it in the third
 * ink, with the chevron that says it opens.
 */
@Composable
fun TopicRow(subject: Subject, line: String?, onClick: () -> Unit) {
  val statements = stringResource(R.string.topic_statements, subject.title, subject.positions)
  Row(
    Modifier.fillMaxWidth().heightIn(min = WSTokens.Space.hit).rowPress(onClick = onClick)
      .padding(horizontal = WSTokens.Space.pageMargin, vertical = if (line.isNullOrEmpty()) WSTokens.Space.xs else WSTokens.Space.sm)
      .semantics(mergeDescendants = true) { if (subject.positions > 0) contentDescription = statements },
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Column(Modifier.weight(1f)) {
      RoleText(subject.title, WSTokens.Role.body)
      if (!line.isNullOrEmpty()) RoleText(line, WSTokens.Role.subhead, tone = WSTokens.Color.ink2, maxLines = 2)
    }
    if (subject.positions > 0) RoleText(subject.positions.toString(), WSTokens.Role.subhead, tone = WSTokens.Color.ink3, features = TABULAR)
    Icon(painterResource(R.drawable.chevron_forward), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
  }
}

/**
 * Every subject, as the iOS app's `TopicsView` and the site's directory: the most discussed first,
 * every kind together, as the tiles Explore draws or, from the bar's picker, as rows, each over the
 * opening of its account. The bar's search finds one by name in a field that stands in the bar, so
 * it stays as the list scrolls; words that name none are offered to SubmissionAI, set in the chat's
 * field for the reader to send. A tap opens a subject's page.
 */
@Composable
fun TopicsScreen(topics: TopicReads, layouts: TopicLayouts, onBack: () -> Unit, onTopic: (String) -> Unit, onAsk: (String) -> Unit) {
  var tries by remember { mutableIntStateOf(0) }
  val load by produceState<Load<List<Subject>>>(Load.Waiting, tries) { value = Load.of { topics.subjects() } }
  // Read beside the list, never holding it up.
  val lines by produceState(emptyMap<String, String>()) { value = topics.lines() }
  val layout by layouts.layout.collectAsStateWithLifecycle()
  var query by rememberSaveable { mutableStateOf("") }
  var searching by rememberSaveable { mutableStateOf(false) }
  val keys = LocalSoftwareKeyboardController.current
  val tiles = rememberLazyGridState()
  val rows = rememberLazyListState()
  // Each change of the words opens the set at its head. A lazy list keeps the item at its top in
  // place, so a search closed stood wherever its last match stands among them all.
  val find = { words: String ->
    if (words.trim() != query.trim()) {
      tiles.requestScrollToItem(0)
      rows.requestScrollToItem(0)
    }
    query = words
  }
  val close = {
    find("")
    searching = false
  }
  BackHandler(searching, close)
  RoomScaffold(
    bar = {
      StackBar(
        onBack,
        title = { RoleText(stringResource(R.string.topics), WSTokens.Role.label, Modifier.semantics { heading() }, maxLines = 1) },
        views = {
          val names = mapOf(TopicLayout.Grid to stringResource(R.string.grid), TopicLayout.List to stringResource(R.string.list))
          Segmented(
            TopicLayout.entries.map { it to names.getValue(it) },
            layout,
            layouts::set,
            glyph = { if (it == TopicLayout.Grid) R.drawable.grid_glyph else R.drawable.list_glyph },
          )
        },
        actions = if (searching) null else ({ BarGlyph(R.drawable.search, stringResource(R.string.find_a_topic)) { searching = true } }),
        below = if (!searching) null else ({ TopicSearch(query, find, onSubmit = { keys?.hide() }, onClose = close) }),
      )
    },
  ) { bars ->
    LoadView(load, retry = { tries++ }, Modifier.fillMaxSize().padding(bars)) { all ->
      val typed = query.trim()
      val shown = if (typed.isEmpty()) all else all.filter { it.title.contains(typed, ignoreCase = true) }
      val margin = WSTokens.Space.pageMargin
      if (shown.isEmpty() && typed.isNotEmpty()) {
        EmptyState(stringResource(R.string.no_topic_matches), Modifier.padding(bars).padding(horizontal = margin, vertical = WSTokens.Space.md)) {
          PrimaryAction(stringResource(R.string.ask_submission_ai), { onAsk(SearchQuery.askTopic(typed)) }, glyph = R.drawable.sparkle_glyph, small = true)
        }
      } else if (layout == TopicLayout.Grid) {
        val gap = WSTokens.Space.sm
        LazyVerticalGrid(
          GridCells.Fixed(2),
          Modifier.fillMaxSize(),
          state = tiles,
          contentPadding = PaddingValues(
            start = margin,
            end = margin,
            top = bars.calculateTopPadding() + WSTokens.Space.xs,
            bottom = bars.calculateBottomPadding() + WSTokens.Space.md,
          ),
          horizontalArrangement = Arrangement.spacedBy(gap),
          verticalArrangement = Arrangement.spacedBy(gap),
        ) {
          itemsIndexed(shown, key = { _, subject -> subject.slug }) { place, subject ->
            TopicTile(subject.title, SubjectTones.tone(place)) { onTopic(subject.slug) }
          }
        }
      } else {
        LazyColumn(Modifier.fillMaxSize(), state = rows, contentPadding = bars) {
          items(shown, key = { it.slug }) { subject -> TopicRow(subject, lines[subject.slug]) { onTopic(subject.slug) } }
        }
      }
    }
  }
}

/** The directory's field under its bar, its keyboard up as it opens, with the way to close it beside it. */
@Composable
private fun TopicSearch(query: String, onQuery: (String) -> Unit, onSubmit: () -> Unit, onClose: () -> Unit) {
  val focus = remember { FocusRequester() }
  // The keyboard comes up as the field opens, never again for words kept as a topic is come back from.
  LaunchedEffect(Unit) { if (query.isEmpty()) focus.requestFocus() }
  Row(
    Modifier.padding(horizontal = WSTokens.Space.pageMargin),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    SearchField(query, onQuery, prompt = stringResource(R.string.find_a_topic), onSubmit = onSubmit, modifier = Modifier.weight(1f), focus = focus)
    GlassAction(null, R.drawable.close, onClose, description = stringResource(R.string.close_search), large = true)
  }
}
