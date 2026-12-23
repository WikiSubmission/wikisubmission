package org.wikisubmission.android.features.explore

import android.content.Context
import android.net.Uri
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.calculateEndPadding
import androidx.compose.foundation.layout.calculateStartPadding
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringArrayResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.graphics.Color
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import java.time.LocalTime
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.Backdrop
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.CardShelf
import org.wikisubmission.android.design.Chip
import org.wikisubmission.android.design.DRAWN_GONE
import org.wikisubmission.android.design.Drawing
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.GlobeBackdrop
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.LocalFrame
import org.wikisubmission.android.design.PageSection
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomBar
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.RowShelf
import org.wikisubmission.android.design.SectionHeader
import org.wikisubmission.android.design.SectionLede
import org.wikisubmission.android.design.drawnHead
import org.wikisubmission.android.design.motionReduced
import org.wikisubmission.android.design.risenOf
import org.wikisubmission.android.design.rowPress
import org.wikisubmission.android.features.assistant.AskSection
import org.wikisubmission.android.features.communities.CommunitiesSection
import org.wikisubmission.android.features.communities.CommunityReads
import org.wikisubmission.android.features.communities.rememberCommunities
import org.wikisubmission.android.features.daily.DailyReads
import org.wikisubmission.android.features.history.History
import org.wikisubmission.android.features.history.RecentShelf
import org.wikisubmission.android.features.history.Visit
import org.wikisubmission.android.features.library.LibraryCatalog
import org.wikisubmission.android.features.library.LibraryReads
import org.wikisubmission.android.features.library.LibrarySearch
import org.wikisubmission.android.features.library.WorkShelf
import org.wikisubmission.android.features.quran.BookRow
import org.wikisubmission.android.features.quran.Bookmarks
import org.wikisubmission.android.features.quran.Catalog
import org.wikisubmission.android.features.quran.DayVerses
import org.wikisubmission.android.features.quran.DocumentCard
import org.wikisubmission.android.features.quran.QuranSource
import org.wikisubmission.android.features.quran.QuranToday
import org.wikisubmission.android.features.quran.RecentReads
import org.wikisubmission.android.features.quran.SuraOrderButton
import org.wikisubmission.android.features.quran.SuraOrdering
import org.wikisubmission.android.features.quran.SuraRow
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.android.features.settings.open
import org.wikisubmission.android.features.settings.shareApp
import org.wikisubmission.android.features.settings.supportLetter
import org.wikisubmission.android.features.settings.version
import org.wikisubmission.android.features.settings.writeReview
import org.wikisubmission.android.features.topics.FrontSubjects
import org.wikisubmission.android.features.topics.Subject
import org.wikisubmission.android.features.topics.SubjectWall
import org.wikisubmission.android.features.topics.TopicReads
import org.wikisubmission.tokens.LocalDarkAppearance
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/** What Explore's front opens, each on Explore's own stack but the Quran tab's front. */
class ExploreWays(
  val onSura: (Int) -> Unit,
  val onVerse: (VerseKey) -> Unit,
  val onDocument: (String) -> Unit,
  val onBookmarks: () -> Unit,
  val onDaily: () -> Unit,
  val onVisit: (Visit) -> Unit,
  val onSearch: (String) -> Unit,
  val onHistory: () -> Unit,
  val onTopic: (String) -> Unit,
  val onTopics: () -> Unit,
  val onQuran: () -> Unit,
  val onLibrary: () -> Unit,
  val onShelf: (String, String?) -> Unit,
  val onWork: (String) -> Unit,
  val onCommunities: () -> Unit,
  val onCommunity: (String) -> Unit,
  val onGroup: (String) -> Unit,
  /** SubmissionAI's chat, a question waiting in its field where one was pressed. */
  val onChat: (String?) -> Unit = {},
)

/** Which of the book the Final Testament's row holds, as the iOS app's `BookShelf` there. */
/** The book's chips, each with its glyph, as the iOS app's `BookShelf`. */
private enum class BookChoice(val title: Int, val glyph: Int) {
  Chapters(R.string.chapters, R.drawable.book_outline),
  Documents(R.string.appendices, R.drawable.document_glyph),
  Subjects(R.string.explore, R.drawable.grid_glyph),
}

/**
 * The front of the app, as the iOS app's `ExploreHome`: an opening over the turning meridians that
 * greets whoever is here, the globe quickening while the greeting is typed and settling on its last
 * letter, then its sections, which come in together as the typing begins. It plays once a launch;
 * coming back, the page is simply there. The Final Testament holds the suras, the introduction and
 * the appendices, or the subjects, then the book's row, the day's row and Recent; the foot is the
 * work's own card. Communities, Topics and then the Library follow the book; SubmissionAI, which Explore
 * holds on iOS, waits for its room on Android.
 */
@Composable
fun ExploreHome(
  catalog: Catalog,
  quran: QuranSource,
  days: DayVerses,
  daily: DailyReads,
  bookmarks: Bookmarks,
  recent: RecentReads,
  history: History,
  topics: TopicReads,
  ordering: SuraOrdering,
  library: LibraryReads,
  communities: CommunityReads,
  ways: ExploreWays,
) {
  val frame = LocalFrame.current
  val scope = rememberCoroutineScope()
  val chapters by catalog.chapters.collectAsStateWithLifecycle()
  val places by recent.all.collectAsStateWithLifecycle()
  val list = rememberLazyListState()
  val risen = risenOf(list)
  val scrolled by remember(risen) { derivedStateOf { risen.value > 0f } }
  val showGlobe by remember(risen) { derivedStateOf { risen.value < DRAWN_GONE } }
  val greeting = rememberGreeting()
  val still = motionReduced()
  var typed by remember { mutableIntStateOf(if (ExploreEntrance.entered) greeting.text.length else 0) }
  var typing by remember { mutableStateOf(false) }
  LaunchedEffect(Unit) {
    catalog.load()
    if (ExploreEntrance.entered) return@LaunchedEffect
    // The words come in on the globe's cue, once it has begun to form, so the eye rests on it first.
    if (!still) delay(WORDS_CUE_MS)
    typing = true
    typed = 0
    for ((index, letter) in greeting.text.withIndex()) {
      typed = index + 1
      if (still) continue
      // Quicker than a hand: half the step, and a rest of three after a pause in the line.
      delay(if (letter in ",.?\n") WSTokens.Motion.Duration.type * 3L else WSTokens.Motion.Duration.type / 2L)
    }
    typed = greeting.text.length
    typing = false
    ExploreEntrance.entered = true
  }
  // One read for the book's Explore chip and Topics, made again as a newer Library pack lands.
  var front by remember { mutableStateOf(FrontSubjects.kept) }
  fun keep(next: FrontSubjects) {
    FrontSubjects.kept = next
    front = next
  }
  val revision by library.revision.collectAsStateWithLifecycle()
  LaunchedEffect(revision) { runCatching { topics.subjects() }.getOrNull()?.let { keep(front.read(it)) } }
  RoomScaffold(
    bar = {
      // No title: the greeting is the page's heading.
      RoomBar(null, actions = { BarGlyph(R.drawable.search, stringResource(R.string.search), onClick = frame.openSearch) }, ground = scrolled, notices = true)
    },
  ) { bars ->
    // The globe stays behind as the page scrolls, at half its speed, fading as the opening leaves;
    // taller than the opening, so its fade runs on past the greeting, and reaching up under the bar
    // and the status bar, so it runs off the top of the screen.
    if (showGlobe) {
      GlobeBackdrop(
        Modifier.fillMaxWidth().height(WSTokens.Figure.hero * 2).drawnHead(bars.calculateTopPadding(), WSTokens.Figure.hero * 0.6f) { risen.value },
        prominence = 1.6f,
        pace = if (typing) TYPING_PACE else 1f,
        formed = ExploreEntrance.entered,
      )
    }
    val direction = LocalLayoutDirection.current
    // The sections alternate between the band and the page over those that show, as the site's home does.
    val world = (rememberCommunities(communities, 0) as? Load.Ready)?.value.orEmpty()
    LazyColumn(
      state = list,
      contentPadding =
        PaddingValues(
          start = bars.calculateStartPadding(direction),
          top = bars.calculateTopPadding(),
          end = bars.calculateEndPadding(direction),
          bottom = bars.calculateBottomPadding() + WSTokens.Space.xl,
        ),
    ) {
      item(key = "greeting") { Opening(greeting, typed) }
      item(key = "book") {
        LoadView(chapters, retry = { scope.launch { catalog.load() } }) { all ->
          PageSection(band = false) {
            BookSection(all, catalog, quran, days, daily, bookmarks, places, history, front.explore, ordering, ways)
          }
        }
      }
      // What follows the book waits for it, so a cold launch, where the suras are read from the
      // phone a moment after the page draws, never shows the foot alone under the greeting.
      if (chapters is Load.Waiting) return@LazyColumn
      if (world.isNotEmpty()) {
        item(key = "world") {
          PageSection(band = true) {
            CommunitiesSection(communities, world, ways.onCommunities, ways.onCommunity, ways.onGroup) {
              Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
                SectionHeader(stringResource(R.string.communities), more = ways.onCommunities)
                SectionLede(stringResource(R.string.cm_lede))
              }
            }
          }
        }
      }
      val subjects = front.topics.isNotEmpty()
      if (subjects) {
        item(key = "topics") {
          PageSection(band = world.isEmpty()) { TopicsSection(front, ways, onShuffle = { keep(front.shuffled()) }) }
        }
      }
      val shelved = world.isEmpty() != subjects
      item(key = "library") { LibrarySection(library, ways, band = shelved) }
      item(key = "about") { PageSection(band = !shelved) { AboutSection() } }
    }
  }
}

/** Whether Explore has made its entrance this launch. */
private object ExploreEntrance {
  var entered = false
}

/**
 * The greeting, as the iOS app types it: the statement in the first ink and its turn in the
 * second, up to the letter typed; the opening as tall as the words and a section's gap, and never
 * less than a little room for the globe.
 */
@Composable
private fun Opening(line: GreetingLine, typed: Int) {
  val ink2 = WSTokens.Color.ink2.color
  val shown =
    buildAnnotatedString {
      // Reserve the final line breaks so the shelves stay put while the greeting types.
      append(line.text)
      addStyle(SpanStyle(color = ink2), line.lead.length, length)
      if (typed < length) addStyle(SpanStyle(color = Color.Transparent), typed, length)
    }
  Box(Modifier.fillMaxWidth().heightIn(min = WSTokens.Figure.card * 1.5f).padding(top = WSTokens.Space.sm, bottom = WSTokens.Space.xl).padding(horizontal = WSTokens.Space.pageMargin)) {
    // Read aloud whole from the first letter, so a screen reader never hears it half typed.
    RoleText(shown, WSTokens.Role.title, Modifier.semantics(mergeDescendants = true) { heading() }.clearAndSetSemantics { contentDescription = line.text; heading() }, maxLines = 3)
  }
}

/**
 * The Final Testament: the suras, the appendices or the subjects, chosen by the chips, the suras'
 * order at their end while they show; then the languages, Bookmarks and Random; SubmissionAI's
 * way in with the day's questions; the day's row a little lower; and what was read lately.
 */
@Composable
private fun BookSection(
  all: List<org.wikisubmission.android.features.quran.Chapter>,
  catalog: Catalog,
  quran: QuranSource,
  days: DayVerses,
  daily: DailyReads,
  bookmarks: Bookmarks,
  places: List<VerseKey>,
  history: History,
  subjects: List<Subject>,
  ordering: SuraOrdering,
  ways: ExploreWays,
) {
  var shelf by rememberSaveable { mutableStateOf(BookChoice.Chapters) }
  val order by ordering.order.collectAsStateWithLifecycle()
  val documents by catalog.documents.collectAsStateWithLifecycle()
  val scope = rememberCoroutineScope()
  LaunchedEffect(Unit) { catalog.loadDocuments() }
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    SectionHeader(stringResource(R.string.final_testament), more = ways.onQuran)
    Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
      // The chips scroll sideways where they outgrow the row; the suras' order stands at its
      // trailing end while the row shows them, as the site's home sets it.
      Row(Modifier.fillMaxWidth().padding(end = WSTokens.Space.pageMargin), verticalAlignment = Alignment.CenterVertically) {
        Row(
          Modifier.weight(1f).horizontalScroll(rememberScrollState()).padding(start = WSTokens.Space.pageMargin, end = WSTokens.Space.sm),
          horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
        ) {
          for (choice in BookChoice.entries) Chip(stringResource(choice.title), choice == shelf, { shelf = choice }, glyph = choice.glyph)
        }
        if (shelf == BookChoice.Chapters) SuraOrderButton(order, ordering::set, glass = true)
      }
      when (shelf) {
        BookChoice.Chapters -> RowShelf(order.ordered(all), key = { it.number }) { chapter -> SuraRow(chapter, onClick = { ways.onSura(chapter.number) }, shelf = true) }
        BookChoice.Documents ->
          LoadView(documents, retry = { scope.launch { catalog.loadDocuments() } }) { found ->
            CardShelf(found, wide = true, rows = 2) { document, mod -> DocumentCard(document, onClick = { ways.onDocument(document.key) }, mod) }
          }
        BookChoice.Subjects -> DrawnSubjects(subjects, ways)
      }
      BookRow(all, quran, ways.onBookmarks, ways.onVerse)
      // SubmissionAI within the book's section rather than a section of its own, its card saying what it is.
      Box(Modifier.padding(top = WSTokens.Space.sm)) { AskSection(ways.onChat) }
      Box(Modifier.padding(top = WSTokens.Space.sm)) {
        QuranToday(all, quran, catalog, days, daily, bookmarks, places, ways.onVerse, ways.onDaily, history, ways.onVisit, compact = true)
      }
      Box(Modifier.padding(top = WSTokens.Space.sm)) { RecentShelf(history, catalog, ways.onVisit, ways.onSearch, ways.onHistory) }
    }
  }
}

/**
 * The subjects under the book's Explore chip, as the iOS app's `TopicShelves` there: four dozen of
 * every kind in an order of chance kept for the launch, set as Topics sets its own; then View all,
 * every subject.
 */
@Composable
private fun DrawnSubjects(subjects: List<Subject>, ways: ExploreWays) {
  if (subjects.isEmpty()) return
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
    SubjectWall(subjects, ways.onTopic)
    Box(Modifier.padding(horizontal = WSTokens.Space.pageMargin)) {
      GlassAction(stringResource(R.string.view_all), R.drawable.chevron_forward, ways.onTopics)
    }
  }
}

/**
 * Topics, as the iOS app's Explore sets it: the heading opens the directory, its first four dozen
 * stand beneath, and the shuffle draws from all of it, the new row standing at its start.
 */
@Composable
private fun TopicsSection(front: FrontSubjects, ways: ExploreWays, onShuffle: () -> Unit) {
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
    SectionHeader(stringResource(R.string.topics), more = ways.onTopics) {
      if (front.directory.size > 1) GlassAction(null, R.drawable.shuffle_glyph, onShuffle, description = stringResource(R.string.shuffle))
    }
    key(front.draws) { SubjectWall(front.topics, ways.onTopic) }
  }
}

/**
 * The Library, as the iOS app's Explore sets it on the band: its heading leading to the Library,
 * with its search, and a line on what it holds; then each visible shelf's works in a row of its
 * own, named by the shelf, but scripture's, which the book's row above holds.
 */
@Composable
private fun LibrarySection(library: LibraryReads, ways: ExploreWays, band: Boolean) {
  var shelves by remember { mutableStateOf(LibraryShelves.kept) }
  var searching by remember { mutableStateOf(false) }
  val revision by library.revision.collectAsStateWithLifecycle()
  LaunchedEffect(revision) {
    runCatching { library.catalog() }.getOrNull()?.let {
      LibraryShelves.kept = it
      shelves = it
    }
  }
  val catalog = shelves ?: return
  val rows = catalog.shelves(front = true).filter { it.first.shelf.slug != "scripture" }
  if (rows.isEmpty()) return
  PageSection(band = band) {
    Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
      Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
        SectionHeader(stringResource(R.string.library), more = ways.onLibrary, trailing = {
          GlassAction(null, R.drawable.search, { searching = true }, description = stringResource(R.string.lib_search))
        })
        SectionLede(stringResource(R.string.library_lede))
      }
      for ((section, shelf, works) in rows) {
        Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
          SectionHeader(shelf.title, more = { ways.onShelf(section.shelf.slug, if (shelf.id == section.shelf.id) null else shelf.slug) }, role = WSTokens.Role.heading)
          WorkShelf(works, catalog.extras) { ways.onWork(it.slug) }
        }
      }
    }
  }
  if (searching) LibrarySearch(library, onClose = { searching = false }, onWork = { searching = false; ways.onWork(it) })
}

/** The Library's rows once read, so coming back to Explore finds them as they were. */
private object LibraryShelves {
  var kept: LibraryCatalog? = null
}

/**
 * The foot, as the iOS app's `AboutSection`: the work's own card, a window's light on a wall with
 * the mark and the name at its foot, opening the site; beneath it Donate, Contact, Share and
 * Review (Google Play's page for one) in glass, two to a row; the version last.
 */
@Composable
private fun AboutSection() {
  val context = LocalContext.current
  val dark = LocalDarkAppearance.current
  val shape = RoundedCornerShape(WSTokens.Radius.card)
  val site = AppConfig.siteUrl.trimEnd('/')
  val name = stringResource(R.string.app_name)
  val opens = stringResource(R.string.opens_site)
  Column(
    Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.pageMargin).padding(top = WSTokens.Space.lg, bottom = WSTokens.Space.md),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
    horizontalAlignment = Alignment.CenterHorizontally,
  ) {
    Box(
      Modifier.fillMaxWidth().aspectRatio(ABOUT_ASPECT).clip(shape)
        // The ground a drawing lights: the card washed with the accent in light, the page's black in dark.
        .background((if (dark) WSTokens.Color.page else WSTokens.Color.card).color)
        .then(if (dark) Modifier else Modifier.background(WSTokens.Color.accentWash.color))
        .border(WSTokens.hairline / 2, WSTokens.Color.hairline1.color, shape)
        .rowPress(bleeds = false) { context.open(Uri.parse(site)) }
        .clearAndSetSemantics {
          contentDescription = "$name. $opens"
          role = Role.Button
          onClick { context.open(Uri.parse(site)); true }
        },
      contentAlignment = Alignment.BottomStart,
    ) {
      Backdrop(Drawing.Window, Modifier.matchParentSize(), prominence = if (dark) 2.5f else 3f, fade = false)
      Row(Modifier.padding(WSTokens.Space.md), horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm), verticalAlignment = Alignment.CenterVertically) {
        Image(painterResource(R.drawable.mark), contentDescription = null, Modifier.size(WSTokens.Space.hitSm))
        RoleText(name, WSTokens.Role.heading, maxLines = 1)
      }
    }
    Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
      Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
        GlassAction(stringResource(R.string.donate), R.drawable.donate_glyph, { context.open(Uri.parse("$site/donate")) }, Modifier.weight(1f))
        GlassAction(stringResource(R.string.contact), R.drawable.mail_glyph, { context.open(supportLetter(context)) }, Modifier.weight(1f))
      }
      Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
        GlassAction(stringResource(R.string.share), R.drawable.share, { context.shareApp(site) }, Modifier.weight(1f))
        GlassAction(stringResource(R.string.review), R.drawable.star_glyph, { context.writeReview() }, Modifier.weight(1f))
      }
    }
    RoleText("${stringResource(R.string.version)} $version", WSTokens.Role.caption, Modifier.padding(top = WSTokens.Space.xs), tone = WSTokens.Color.ink3)
  }
}

/** A greeting in two parts: the statement, and its turn, set a tone quieter. */
data class GreetingLine(val lead: String, val rest: String) {
  /** The whole, as it is typed and read aloud. */
  val text: String get() = "$lead $rest"

  companion object {
    /** The pool for an hour, as the iOS app's `Greeting`: the hour's own lines half the time. */
    fun pool(hour: Int, anytime: Boolean): Int =
      when {
        anytime -> R.array.greeting_anytime
        hour in 3 until 7 -> R.array.greeting_dawn
        hour in 7 until 12 -> R.array.greeting_morning
        hour in 12 until 17 -> R.array.greeting_afternoon
        hour in 17 until 21 -> R.array.greeting_evening
        else -> R.array.greeting_night
      }

    /** A line from its resource, the statement and its turn split at the bar. */
    fun of(item: String): GreetingLine = GreetingLine(item.substringBefore('|').trim(), item.substringAfter('|', "").trim())
  }
}

/** A line drawn when Explore first appears and kept for the launch, so it never changes under the eyes. */
@Composable
private fun rememberGreeting(): GreetingLine {
  val pool = stringArrayResource(remember { GreetingLine.pool(LocalTime.now().hour, kotlin.random.Random.nextBoolean()) })
  return remember { GreetingKept.line ?: GreetingLine.of(pool.random()).also { GreetingKept.line = it } }
}

private object GreetingKept {
  var line: GreetingLine? = null
}

/** When the typing begins after the page opens, once the globe has begun to form. */
private const val WORDS_CUE_MS = 300L

/** The globe's pace while the greeting is typed, a multiple of its calm turn: quicker, never a spin. */
private const val TYPING_PACE = 1.4f

/** The foot card's width to its height, as the iOS app's. */
private const val ABOUT_ASPECT = 2.2f
