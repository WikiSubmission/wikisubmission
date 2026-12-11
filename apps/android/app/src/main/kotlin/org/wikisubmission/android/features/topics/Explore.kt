package org.wikisubmission.android.features.topics

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.Chip
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.SearchField
import org.wikisubmission.android.design.SectionHeader
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.android.design.ToneTile
import org.wikisubmission.android.design.rowPress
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
              TopicTile(subject.title, SubjectKind.Topic.tone(place), Modifier.weight(1f)) { onTopic(subject.slug) }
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
  ) {
    RoleText(title, WSTokens.Role.heading, tone = WSTokens.Color.accentInk, maxLines = 3)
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
 * Every subject, found by name, as the iOS app's `TopicsView`: the most discussed first, each over
 * the opening of its account, and a chip for each kind after All that narrows the list to it. A
 * tap opens its page.
 */
@Composable
fun TopicsScreen(topics: TopicReads, onBack: () -> Unit, onTopic: (String) -> Unit) {
  var tries by remember { mutableIntStateOf(0) }
  val load by produceState<Load<List<Subject>>>(Load.Waiting, tries) { value = Load.of { topics.subjects() } }
  // Read beside the list, never holding it up.
  val lines by produceState(emptyMap<String, String>()) { value = topics.lines() }
  var query by rememberSaveable { mutableStateOf("") }
  var kind by rememberSaveable { mutableStateOf<SubjectKind?>(null) }
  RoomScaffold(
    bar = {
      StackBar(onBack, title = { RoleText(stringResource(R.string.topics), WSTokens.Role.label, Modifier.semantics { heading() }, maxLines = 1) })
    },
  ) { bars ->
    LoadView(load, retry = { tries++ }, Modifier.fillMaxSize().padding(bars)) { all ->
      val typed = query.trim()
      val ofKind = kind?.let { k -> all.filter { it.kind == k } } ?: all
      val shown = if (typed.isEmpty()) ofKind else ofKind.filter { it.title.contains(typed, ignoreCase = true) }
      val kinds = SubjectKind.entries.filter { k -> all.any { it.kind == k } }
      LazyColumn(Modifier.fillMaxSize(), contentPadding = bars) {
        item(key = "field") {
          SearchField(query, { query = it }, prompt = stringResource(R.string.find_a_topic), onSubmit = {}, modifier = Modifier.padding(horizontal = WSTokens.Space.pageMargin))
        }
        if (kinds.size > 1) {
          item(key = "kinds") {
            Row(
              Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.sm),
              horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
            ) {
              Chip(stringResource(R.string.all), kind == null, { kind = null })
              for (k in kinds) Chip(stringResource(k.title), kind == k, { kind = k })
            }
          }
        }
        if (shown.isEmpty()) {
          item(key = "empty") { EmptyState(stringResource(R.string.no_results_for, typed), Modifier.padding(WSTokens.Space.lg)) }
        }
        items(shown, key = { it.slug }) { subject -> TopicRow(subject, lines[subject.slug]) { onTopic(subject.slug) } }
      }
    }
  }
}

/** A kind's name, as its chip says it. */
val SubjectKind.title: Int
  get() =
    when (this) {
      SubjectKind.Topic -> R.string.topics
      SubjectKind.Theme -> R.string.themes
      SubjectKind.Figure -> R.string.figures
    }
