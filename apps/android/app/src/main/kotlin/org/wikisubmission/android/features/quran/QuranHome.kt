package org.wikisubmission.android.features.quran

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.calculateEndPadding
import androidx.compose.foundation.layout.calculateStartPadding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.app.Route
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.Backdrop
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.CardShelf
import org.wikisubmission.android.design.CoverThumb
import org.wikisubmission.android.design.DRAWN_GONE
import org.wikisubmission.android.design.Drawing
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.LocalFrame
import org.wikisubmission.android.design.PageSection
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomBar
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.RowShelf
import org.wikisubmission.android.design.SectionHeader
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.android.design.drawnHead
import org.wikisubmission.android.design.rememberCover
import org.wikisubmission.android.design.risenOf
import org.wikisubmission.android.design.rowPress
import org.wikisubmission.android.features.assistant.AskSection
import org.wikisubmission.android.features.daily.DailyReads
import org.wikisubmission.android.features.history.History
import org.wikisubmission.android.features.history.RecentShelf
import org.wikisubmission.android.features.history.Visit
import org.wikisubmission.android.features.topics.ExploreGrid
import org.wikisubmission.android.features.topics.TopicReads
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * The Quran's front, as the iOS app's `QuranHome` opens: the head (the day's verse, where the
 * reader is, Bookmarks and Random) on the page, then Chapters on the band, every sura a row with
 * its cover, four to a column that swipes; then Appendices on the page, the introduction and the
 * appendices as rows in the same way, in wider columns for their titles; Explore's subjects on the
 * band, and last Ask SubmissionAI. Search stands beside the avatar.
 */
@Composable
fun QuranHome(
  catalog: Catalog,
  quran: QuranSource,
  days: DayVerses,
  daily: DailyReads,
  bookmarks: Bookmarks,
  recent: RecentReads,
  onOpen: (Chapter) -> Unit,
  onVerse: (VerseKey) -> Unit,
  onBookmarks: () -> Unit,
  onDocument: (String) -> Unit,
  ordering: SuraOrdering,
  onDaily: () -> Unit,
  history: History,
  onVisit: (Visit) -> Unit,
  onSearch: (String) -> Unit,
  onHistory: () -> Unit,
  topics: TopicReads,
  onTopic: (String) -> Unit,
  onTopics: () -> Unit,
) {
  val order by ordering.order.collectAsStateWithLifecycle()
  var sheet by rememberSaveable { mutableStateOf<BookShelf?>(null) }
  sheet?.let { shelf ->
    BookSheet(shelf, catalog, ordering, onClose = { sheet = null }, onSura = { n -> list(catalog).firstOrNull { it.number == n }?.let(onOpen) }, onDocument = onDocument)
  }
  val chapters by catalog.chapters.collectAsStateWithLifecycle()
  val places by recent.all.collectAsStateWithLifecycle()
  val scope = rememberCoroutineScope()
  val frame = LocalFrame.current
  val documents by catalog.documents.collectAsStateWithLifecycle()
  LaunchedEffect(Unit) {
    catalog.load()
    catalog.loadDocuments()
  }

  val scroll = rememberLazyListState()
  val risen by risenOf(scroll)
  RoomScaffold(
    bar = {
      RoomBar(
        stringResource(R.string.quran),
        actions = {
          BarGlyph(R.drawable.search, stringResource(R.string.search), onClick = frame.openSearch)
          // What was read and searched, as the iPhone app's bar carries it in the rooms of reading and searching.
          BarGlyph(R.drawable.clock_glyph, stringResource(R.string.history), onClick = onHistory)
        },
        ground = risen > 0f,
        notices = true,
      )
    },
  ) { bars ->
    // The flourish the site's Quran front opens on, reaching up under the title and the status
    // bar, and staying behind at half speed, fading, as the page scrolls.
    if (risen < DRAWN_GONE) {
      Backdrop(
        Drawing.Flourish,
        Modifier.fillMaxWidth().height(WSTokens.Figure.hero * 1.6f).drawnHead(bars.calculateTopPadding(), WSTokens.Figure.hero * 0.9f) { risen },
        prominence = 1.5f,
      )
    }
    LoadView(chapters, retry = { scope.launch { catalog.load() } }) { list ->
      // The sections run to the screen's edges, each row keeping the page's margin inside it.
      val direction = LocalLayoutDirection.current
      val opener = LocalOpen.current
      LazyColumn(
        state = scroll,
        contentPadding =
          PaddingValues(
            start = bars.calculateStartPadding(direction),
            top = bars.calculateTopPadding(),
            end = bars.calculateEndPadding(direction),
            bottom = bars.calculateBottomPadding() + WSTokens.Space.xl,
          ),
      ) {
        item(key = "head") {
          PageSection(band = false) { QuranHead(list, quran, catalog, days, daily, bookmarks, places, onVerse, onBookmarks, onDaily, history, onVisit) }
        }
        // Recent under the suras, in their band, so the rows keep alternating; it draws nothing
        // while History is empty.
        item(key = "chapters") {
          PageSection(band = true) {
            Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
              Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
                SectionHeader(stringResource(R.string.chapters), more = { sheet = BookShelf.Chapters }) {
                  SuraOrderButton(order, ordering::set, glass = true)
                  GlassAction(null, R.drawable.list_glyph, { sheet = BookShelf.Chapters }, description = stringResource(R.string.list))
                }
                // Columns nearly the width, as the iOS app's on a phone: every name reads whole,
                // only the next column's paintings showing at the edge.
                RowShelf(order.ordered(list), key = { it.number }, wide = true) { chapter -> SuraRow(chapter, onClick = { onOpen(chapter) }, shelf = true) }
              }
              RecentShelf(history, catalog, onVisit, onSearch, onHistory)
            }
          }
        }
        item(key = "documents") {
          PageSection(band = false) {
            Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
              SectionHeader(stringResource(R.string.appendices), more = { sheet = BookShelf.Documents }) {
                GlassAction(null, R.drawable.list_glyph, { sheet = BookShelf.Documents }, description = stringResource(R.string.list))
              }
              LoadView(documents, retry = { scope.launch { catalog.loadDocuments() } }) { all ->
                CardShelf(all, wide = false, rows = 2) { document, mod -> DocumentCard(document, onClick = { onDocument(document.key) }, mod) }
              }
            }
          }
        }
        // What the book teaches by subject, in the band, so the rows keep alternating.
        item(key = "explore") {
          PageSection(band = true) { ExploreGrid(topics, onTopic, onAll = onTopics) }
        }
        // The card says what it is: no heading over it. Where nothing opens a chat, there is none.
        opener?.let { open ->
          item(key = "ask") {
            PageSection(band = false) { AskSection { draft -> open(Route.Chat(draft = draft)) } }
          }
        }
      }
    }
  }
}

/**
 * A sura as a row, as the iOS app's `SuraRow` with its thumb: its number in the third ink, its
 * cover, its name, and beneath it the name as it is said, each on one line. On the book's shelves
 * (`shelf`), as the iOS app's `BookShelfRow`: the number on the cover instead of beside it. One element for a screen reader, which says it whole.
 */
@Composable
fun SuraRow(chapter: Chapter, onClick: () -> Unit, modifier: Modifier = Modifier, shelf: Boolean = false) {
  val title = chapter.title(readingIn())
  val label = stringResource(R.string.sura_row, chapter.number, title, chapter.titleTransliterated)
  Row(
    modifier.fillMaxWidth()
      .rowPress(onClick = onClick)
      .clearAndSetSemantics {
        contentDescription = label
        role = Role.Button
        onClick { onClick(); true }
      },
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    if (shelf) {
      CoverThumb("sura-${chapter.number}", number = chapter.number)
    } else {
      RoleText(
        chapter.number.toString(),
        WSTokens.Role.subhead,
        Modifier.widthIn(min = WSTokens.Space.lg),
        tone = WSTokens.Color.ink3,
        features = TABULAR,
      )
      CoverThumb("sura-${chapter.number}")
    }
    Column(Modifier.weight(1f)) {
      RoleText(title, WSTokens.Role.label, maxLines = 1)
      // A sura with no name as it is said shows its verses in its place.
      val under =
        chapter.titleTransliterated.ifBlank { pluralStringResource(R.plurals.verse_count, chapter.verseCount, chapter.verseCount) }
      RoleText(under, WSTokens.Role.subhead, tone = WSTokens.Color.ink3, maxLines = 1)
    }
  }
}

/**
 * The introduction or an appendix as a row, as the iOS app's `BookDocumentRow` with its thumb: its
 * number in the third ink, its cover, its title, and "Appendix 19" beneath. On the book's shelves
 * it is a card (`DocumentCard`). One element for a screen reader.
 */
@Composable
fun DocumentRow(document: BookDocument, onClick: () -> Unit, modifier: Modifier = Modifier) {
  val name = name(document)
  Row(
    modifier.fillMaxWidth()
      .rowPress(onClick = onClick)
      .clearAndSetSemantics {
        contentDescription = "${document.title}, $name"
        role = Role.Button
        onClick { onClick(); true }
      },
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    RoleText(document.appendixNumber?.toString().orEmpty(), WSTokens.Role.subhead, Modifier.widthIn(min = WSTokens.Space.lg), tone = WSTokens.Color.ink3, features = TABULAR)
    CoverThumb(document.key)
    Column(Modifier.weight(1f)) {
      RoleText(document.title, WSTokens.Role.label)
      RoleText(name, WSTokens.Role.subhead, tone = WSTokens.Color.ink3, maxLines = 1)
    }
  }
}

/**
 * The introduction or an appendix as a card on the book's shelf, as the iOS app's `DocumentCard`
 * and the site's `DocumentShelf`: its painting at the video aspect, on a shade at its foot the
 * title in `heading` and the number in `title` in the secondary ink, both in their dark tones so
 * they read on the painting; under it the opening words, three lines at most. One element for a
 * screen reader.
 */
@Composable
fun DocumentCard(document: BookDocument, onClick: () -> Unit, modifier: Modifier = Modifier) {
  val shape = RoundedCornerShape(WSTokens.Radius.card)
  val image = rememberCover(document.key, CARD_PIXELS)
  Column(
    modifier
      .clip(shape)
      .clickable(onClick = onClick)
      .clearAndSetSemantics {
        contentDescription = listOfNotNull(document.title, document.preview).joinToString(", ")
        role = Role.Button
        onClick { onClick(); true }
      },
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    Box(
      Modifier.fillMaxWidth()
        .aspectRatio(WSTokens.Aspect.video)
        .clip(shape)
        .background(WSTokens.Color.fill.color)
        .border(WSTokens.hairline, WSTokens.Color.cardEdge.color, shape),
    ) {
      if (image != null) Image(image, contentDescription = null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
      Row(
        Modifier.align(Alignment.BottomStart)
          .fillMaxWidth()
          // The site's `.artwork-shade`: the painting's foot darkened for the words on it.
          .background(Brush.verticalGradient(0f to Color.Transparent, 0.6f to Color.Black.copy(alpha = 0.58f), 1f to Color.Black.copy(alpha = 0.85f)))
          .padding(start = WSTokens.Space.md, end = WSTokens.Space.md, top = WSTokens.Space.xl, bottom = WSTokens.Space.sm),
        horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
        verticalAlignment = Alignment.Bottom,
      ) {
        RoleText(document.title, WSTokens.Role.heading, Modifier.weight(1f), tone = DARK_INK1, maxLines = 3)
        document.appendixNumber?.let { RoleText(it.toString(), WSTokens.Role.title, tone = DARK_INK2, features = TABULAR, maxLines = 1) }
      }
    }
    document.preview?.takeIf { it.isNotBlank() }?.let { RoleText(it, WSTokens.Role.subhead, tone = WSTokens.Color.ink2, maxLines = 3) }
  }
}

/** The inks a card's words take on its painting, the dark appearance's whatever the screen's. */
private val DARK_INK1 = Tone(WSTokens.Color.ink1.dark, WSTokens.Color.ink1.dark)
private val DARK_INK2 = Tone(WSTokens.Color.ink2.dark, WSTokens.Color.ink2.dark)

/** A card's painting, sharp at the widest a card stands. */
private const val CARD_PIXELS = 900

/** The suras in hand, for a sura chosen in the sheet. */
private fun list(catalog: Catalog): List<Chapter> = (catalog.chapters.value as? Load.Ready)?.value.orEmpty()
