package org.wikisubmission.android.features.quran

import org.wikisubmission.android.features.player.PlayState
import kotlin.math.abs
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.semantics.heading
import org.wikisubmission.android.design.LocalFrame
import org.wikisubmission.android.design.BarWord
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.WindowInsets
import androidx.activity.compose.BackHandler
import android.content.Intent
import android.content.ClipboardManager
import android.content.ClipData
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.android.design.floatingGlass
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.draw.clip
import androidx.compose.material3.Icon
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.fillMaxSize
import org.wikisubmission.android.design.GlassAction
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.snapshotFlow
import androidx.compose.animation.scaleOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.fadeIn
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.layout.size
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.foundation.Canvas
import android.graphics.Typeface
import android.graphics.Rect
import android.graphics.Paint
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.contentDescription
import org.wikisubmission.tokens.style
import org.wikisubmission.tokens.color
import androidx.compose.material3.Text
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.TextUnitType
import androidx.compose.ui.unit.TextUnit
import org.wikisubmission.android.features.history.LocalVisits
import org.wikisubmission.android.features.history.ReadingVisit
import org.wikisubmission.android.features.history.Reach
import org.wikisubmission.android.features.history.HistoryKind
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.calculateEndPadding
import androidx.compose.foundation.layout.calculateStartPadding
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.remember
import androidx.compose.foundation.interaction.DragInteraction
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.app.Route
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.tokens.WSTokens

/**
 * A sura in hand for the reader, kept across a turn of the screen, in the languages the settings
 * name; with its words once word by word asks for them.
 */
class ReaderModel(private val quran: QuranSource, private val chapter: Int) : ViewModel() {
  private val state = MutableStateFlow<Load<SuraText>>(Load.Waiting)
  val sura: StateFlow<Load<SuraText>> = state
  private val wordsState = MutableStateFlow<Map<Int, List<Word>>>(emptyMap())
  val words: StateFlow<Map<Int, List<Word>>> = wordsState
  private var reads: Pair<Translation, List<Translation>>? = null
  private var reading: Job? = null

  /**
   * Reads the sura in `primary` and `besides`, unless it is in hand in them already. A sura in
   * hand stays on the page while it is read again in other languages, so the place is kept.
   */
  fun read(primary: Translation, besides: List<Translation>, again: Boolean = false) {
    val wanted = primary to besides
    if (!again && wanted == reads) return
    reads = wanted
    reading?.cancel()
    reading =
      viewModelScope.launch {
        if (state.value !is Load.Ready) state.value = Load.Waiting
        val next = Load.of { quran.sura(chapter, primary, besides) }
        // A failed second read leaves the sura that stands.
        if (next is Load.Ready || state.value !is Load.Ready) state.value = next
      }
  }

  fun retry() {
    reads?.let { (primary, besides) -> read(primary, besides, again = true) }
  }

  /** The sura's words, read once. */
  fun readWords() {
    if (wordsState.value.isNotEmpty()) return
    viewModelScope.launch { runCatching { quran.words(chapter) }.onSuccess { wordsState.value = it } }
  }
}

/**
 * The reader: a sura verse by verse, its Arabic beneath each. The bar names the place, the sura
 * over its name and the verse reached, and opens every sura (`SuraTitle`); its menu keeps and
 * sends the sura (`ReaderMenu`). The content does not repeat the name. A tap on a verse washes
 * it and opens its sheet. `verse` is the one to land on. The place read is kept among the
 * recent reads when the reader leaves it or the app goes to the background, as on iOS.
 */
@Composable
fun ReaderScreen(
  chapter: Int,
  verse: Int?,
  quran: QuranSource,
  catalog: Catalog,
  bookmarks: Bookmarks,
  recent: RecentReads,
  onBack: () -> Unit,
  onSura: (Int) -> Unit,
  onVerse: (VerseKey) -> Unit,
) {
  val model = viewModel { ReaderModel(quran, chapter) }
  val choices by LocalReaderSettings.current.choices.collectAsStateWithLifecycle()
  LaunchedEffect(choices.primary, choices.besides) { model.read(choices.primary, choices.besides) }
  LaunchedEffect(choices.showsWords) { if (choices.showsWords) model.readWords() }
  val sura by model.sura.collectAsStateWithLifecycle()
  val words by model.words.collectAsStateWithLifecycle()
  val chapters by catalog.chapters.collectAsStateWithLifecycle()
  // The names arrive apart from the text, so a sura opened from a link reads before it is named.
  LaunchedEffect(Unit) {
    catalog.load()
    catalog.loadReciters()
  }
  val all = (chapters as? Load.Ready)?.value.orEmpty()
  val named = all.associateBy { it.number }
  val list = rememberLazyListState()
  // The page runs up under the bar, so what is read starts at the bar's foot.
  val density = LocalDensity.current
  var barFoot by remember { mutableIntStateOf(0) }
  val headHeight = remember { mutableIntStateOf(0) }
  // The verse at the top of the page, under the bar: the sura's opening is the list's first item.
  val reached by remember(list, sura) {
    derivedStateOf {
      val verses = (sura as? Load.Ready)?.value?.numbered ?: return@derivedStateOf null
      // A row only its last few points of which show under the bar is read already.
      val slack = with(density) { WSTokens.Space.sm.roundToPx() }
      val top = list.layoutInfo.visibleItemsInfo.firstOrNull { it.offset + it.size > barFoot + slack } ?: return@derivedStateOf null
      when (val key = top.key) {
        is Int -> key
        // A paragraph of the book: the verse as far into it as the bar's foot has come.
        is String -> {
          // The opening and the foot carry names of their own, not a paragraph's verses.
          val (first, last) = paragraphSpan(key) ?: return@derivedStateOf null
          val into = ((barFoot - top.offset).toFloat() / top.size).coerceIn(0f, 1f)
          first + ((last - first) * into).toInt()
        }
        else -> null
      }
    }
  }
  // Whether the cover's head, its name to its facts, still stands below the bar, which stays
  // clear and dark over it and shows its own title only once the head has passed beneath.
  val overCover by remember(list, sura) {
    derivedStateOf {
      if (sura !is Load.Ready) return@derivedStateOf false
      val head = list.layoutInfo.visibleItemsInfo.firstOrNull() ?: return@derivedStateOf false
      head.index == 0 && head.offset + headHeight.value > barFoot
    }
  }
  // A recitation that runs on into the next sura takes the reader with it, as on iOS.
  val reciting by LocalRecitation.current.player.now.collectAsStateWithLifecycle()
  val recitedSura = reciting.current?.verse?.chapter
  LaunchedEffect(recitedSura) { if (recitedSura == chapter + 1) onSura(recitedSura) }
  val keep by rememberUpdatedState {
    if (sura is Load.Ready) recent.add(VerseKey(chapter, reached ?: 1))
  }
  // Read as history counts reading: how far by the verse at the top of the page (the first while
  // the cover stands there, the last once the page can go no further), listened while its recitation plays, and the verse being read a
  // look at it of its own once it holds there.
  ReadingVisit(
    HistoryKind.Chapter,
    "$chapter",
    reach = {
      val count = named[chapter]?.verseCount
      // The cover on top is the sura's start, so a short sura read through began at its first verse.
      val top = if (sura is Load.Ready) reached ?: 1 else null
      val at = if (count != null && sura is Load.Ready && !list.canScrollForward) count else top
      at?.takeIf { it > 0 }?.let { Reach(it.toDouble() / maxOf(1, count ?: it), "$it") }
    },
    listening = { reciting.playing && recitedSura == chapter },
    focus = { reached?.let { "$chapter:$it" } },
  )
  val lifecycle = LocalLifecycleOwner.current.lifecycle
  DisposableEffect(lifecycle) {
    val watch = LifecycleEventObserver { _, event -> if (event == Lifecycle.Event.ON_STOP) keep() }
    lifecycle.addObserver(watch)
    onDispose {
      lifecycle.removeObserver(watch)
      keep()
    }
  }

  // Whether verses are being chosen, and those chosen: a tap chooses rather than opens, and the
  // bar at the foot acts on them together, as the iOS app's Select.
  var selecting by rememberSaveable { mutableStateOf(false) }
  var chosen by rememberSaveable { mutableStateOf(listOf<Int>()) }
  val endSelecting = {
    selecting = false
    chosen = emptyList()
  }
  // The tab bar steps aside while choosing, as Photos' and Mail's do, so the actions stand clear.
  val frame = LocalFrame.current
  DisposableEffect(selecting) {
    frame.hideBars(selecting)
    onDispose { frame.hideBars(false) }
  }
  BackHandler(enabled = selecting) { endSelecting() }

  RoomScaffold(
    bar = {
      if (selecting) {
        StackBar(
          onBack,
          title = {
            RoleText(
              if (chosen.isEmpty()) stringResource(R.string.select_verses) else stringResource(R.string.selected_count, chosen.size),
              WSTokens.Role.label,
              Modifier.semantics { heading() },
              features = TABULAR,
              maxLines = 1,
            )
          },
          actions = { BarWord(stringResource(R.string.done), endSelecting) },
        )
      } else {
        StackBar(
          onBack,
          // In Reading a line holds several verses, so the count would guess: the name stands alone.
          title = { SuraTitle(chapter, named[chapter], reached.takeIf { choices.mode != ReadingMode.Reading }, all, onSura) },
          actions = {
            ListenButton(chapter) { reached }
            ReaderMenu(chapter, named[chapter], bookmarks, onSelect = { selecting = true })
          },
          overCover = overCover,
        )
      }
    },
  ) { bars ->
    barFoot = with(density) { bars.calculateTopPadding().roundToPx() }
    LoadView(sura, retry = model::retry, Modifier.padding(top = bars.calculateTopPadding())) { text ->
      SuraPage(
        text,
        verse,
        words,
        quran,
        catalog,
        bookmarks,
        list,
        bars,
        head = {
          named[chapter]?.let { CoverHead(it, all, onSura, Modifier.onSizeChanged { size -> headHeight.value = size.height }) }
        },
        before = named[chapter - 1],
        after = named[chapter + 1],
        onSura = onSura,
        onVerse = onVerse,
        chosen = chosen.takeIf { selecting }?.toSet(),
        onChoose = { chosen = it.sorted() },
        onEndSelecting = endSelecting,
        onSelect = {
          selecting = true
          chosen = listOf(it)
        },
      )
    }
  }
}

@Composable
private fun SuraPage(
  text: SuraText,
  land: Int?,
  words: Map<Int, List<Word>>,
  quran: QuranSource,
  catalog: Catalog,
  bookmarks: Bookmarks,
  list: LazyListState,
  bars: PaddingValues,
  head: @Composable () -> Unit,
  before: Chapter?,
  after: Chapter?,
  onSura: (Int) -> Unit,
  onVerse: (VerseKey) -> Unit,
  chosen: Set<Int>?,
  onChoose: (Set<Int>) -> Unit,
  onEndSelecting: () -> Unit,
  onSelect: (Int) -> Unit,
) {
  val verses = text.numbered
  var picked by rememberSaveable { mutableStateOf<Int?>(null) }
  // A tap while choosing chooses the verse or lets it go; otherwise it opens its sheet.
  val tap = { number: Int -> if (chosen != null) onChoose(if (number in chosen) chosen - number else chosen + number) else picked = number }
  var shownText by remember { mutableStateOf<Pair<String, String>?>(null) }
  // The verse whose menu is open, held down.
  var held by remember { mutableStateOf<Int?>(null) }
  val choices by LocalReaderSettings.current.choices.collectAsStateWithLifecycle()
  val reading = choices.mode == ReadingMode.Reading
  // What Reading sets beside each paragraph, and whether the two face each other: side by side
  // from the site's wide breakpoint, under each paragraph in a phone's one column.
  val beside = choices.beside
  val facing = beside.isNotEmpty() && with(LocalDensity.current) { LocalWindowInfo.current.containerSize.width.toDp() } >= WSTokens.Breakpoint.lg
  val paragraphs = remember(text, reading, beside.isNotEmpty(), choices.footnotes) {
    if (reading) Paragraph.gather(text, paired = beside.isNotEmpty(), notes = choices.footnotes) else emptyList()
  }
  // A verse of another sura a footnote cites, whose sheet opens over the reader.
  var cited by remember { mutableStateOf<VerseKey?>(null) }
  // Landed once: a turn of the screen keeps the reader's own place, not the link's.
  val visits = LocalVisits.current
  var landed by rememberSaveable(land) { mutableStateOf(false) }
  // The verse just landed on, washed for a moment so the eye finds it, as on iOS.
  var arrived by remember(land) { mutableStateOf<Int?>(null) }
  val top = with(LocalDensity.current) { (bars.calculateTopPadding() + WSTokens.Space.sm).roundToPx() }
  LaunchedEffect(land) {
    if (landed || land == null) return@LaunchedEffect
    // In Reading a verse stands within its paragraph, so the paragraph is landed on.
    val index =
      if (reading) paragraphs.indexOfFirst { p -> p.verses.any { it.number == land } } else verses.indexOfFirst { it.number == land }
    // The sura's opening is the list's first item, so a verse stands one after its place, landed
    // at the bar's foot since the page runs up beneath the bar.
    if (index < 0) return@LaunchedEffect
    list.scrollToItem(index + 1, -top)
    visits?.noteVerse(VerseKey(verses.first().chapter, land))
    landed = true
    arrived = land
    delay(WSTokens.Motion.Duration.pause.toLong())
    arrived = null
  }

  // The verse recited, where it is this sura's (its Basmalah verse 0): washed as it is reached and
  // held under the bar verse after verse, until the page is moved by hand. A recitation begun
  // again takes the page up once more.
  val now by LocalRecitation.current.player.now.collectAsStateWithLifecycle()
  val chapter = verses.firstOrNull()?.chapter
  val live = now.current?.verse?.takeIf { it.chapter == chapter }?.verse
  var follow by remember { mutableStateOf(true) }
  LaunchedEffect(live == null) { if (live == null) follow = true }
  var heard by remember { mutableStateOf<Int?>(null) }
  // A verse's place among the rows, the sura's opening (and its Basmalah) the first.
  val rowOf = remember(paragraphs, verses, reading) {
    { at: Int ->
      when {
        at == 0 -> 0
        reading -> paragraphs.indexOfFirst { p -> p.verses.any { it.number == at } } + 1
        else -> verses.indexOfFirst { it.number == at } + 1
      }
    }
  }
  // Which way the verse recited lies while the page has been taken from it by hand, for the way
  // back (`BackToLive`); null while it is followed or in sight.
  // Read where it changes, not as it stood when these were made.
  val reciting by rememberUpdatedState(live)
  val away by remember(rowOf) {
    derivedStateOf {
      val at = reciting?.takeIf { it > 0 && !follow } ?: return@derivedStateOf null
      val row = rowOf(at)
      val seen = list.layoutInfo.visibleItemsInfo
      when {
        seen.isEmpty() || seen.any { it.index == row } -> null
        row > seen.last().index -> Side.Below
        else -> Side.Above
      }
    }
  }
  // The page moved by hand past a nudge lets the recitation go on without pulling it back, as on
  // iOS: a line or two read on is not a move away, and the page's own glide is never the hand.
  val deliberate = with(LocalDensity.current) { (WSTokens.Space.xl * 2).toPx() }
  val hand = remember(deliberate) { Hand(deliberate) { if (reciting != null) follow = false } }
  LaunchedEffect(list, hand) {
    list.interactionSource.interactions.collect { if (it is DragInteraction.Start) hand.moved = 0f }
  }
  val scope = rememberCoroutineScope()
  val prior = remember { Prior() }
  LaunchedEffect(live) {
    val was = heard
    heard = live
    val before = prior.state
    prior.state = now
    val at = live ?: return@LaunchedEffect
    val row = rowOf(at)
    val index = row - 1
    val shown = list.layoutInfo.visibleItemsInfo.any { it.index == row }
    // Let go, the page stays where the reader took it, verse after verse, the way back offered
    // while the verse is out of sight; a new recitation, or a step to a verse not the next, takes
    // it up again.
    if (!follow) {
      if (runsOn(before, now)) return@LaunchedEffect
      follow = true
    }
    // The first verse of a recitation begun on the screen leaves the page where it is, so Listen
    // never pulls the opening away; a verse in the paragraph already followed leaves it too.
    if (was == null && shown) return@LaunchedEffect
    if (reading && was != null && paragraphs.getOrNull(index)?.verses?.any { it.number == was } == true) return@LaunchedEffect
    list.animateScrollToItem(row, if (index < 0) 0 else -top)
  }

  val margin = WSTokens.Space.pageMargin
  val direction = LocalLayoutDirection.current
  // The cover runs to the screen's edges and up under the bar; what follows keeps the page's margin.
  val inset = Modifier.padding(horizontal = margin)
  Citations(onVerse = { key -> if (key.chapter == verses.firstOrNull()?.chapter) picked = key.verse else cited = key }) {
  Box(Modifier.fillMaxSize()) {
  LazyColumn(
    modifier = Modifier.nestedScroll(hand),
    state = list,
    contentPadding =
      PaddingValues(
        start = bars.calculateStartPadding(direction),
        end = bars.calculateEndPadding(direction),
        bottom = bars.calculateBottomPadding() + WSTokens.Space.lg,
      ),
    verticalArrangement = Arrangement.spacedBy(if (reading) WSTokens.Space.xs else WSTokens.Space.md),
  ) {
    item(key = "opening") {
      Column {
        head()
        Opening(text, inset.padding(top = WSTokens.Space.xl))
      }
    }
    if (reading) {
      // In the original Arabic the verses run on alone: the subtitles and footnotes, which the
      // Arabic does not carry, are left out, as the site's Arabic book leaves them.
      val original = choices.readsOriginal
      // Paragraphs with texts beside them stand apart, each with its own: run on, as the book
      // alone is, one's Arabic met the next one's translation.
      val block = if (beside.isEmpty()) inset else inset.padding(bottom = WSTokens.Space.lg)
      itemsIndexed(paragraphs, key = { _, p -> "p${p.first}-${p.verses.last().number}" }) { index, paragraph ->
        val marked = (chosen ?: setOfNotNull(picked, arrived)) + setOfNotNull(live)
        val opens = index == 0 || paragraph.subtitle != null
        val own = @Composable {
          BookParagraph(
            paragraph,
            choices.primary,
            original,
            // One that opens the sura or a section is flush, as print sets it, and so is every
            // one with texts beside it, which stands without the initial too.
            flush = opens || beside.isNotEmpty(),
            marked = marked,
            onVerse = tap,
            opens = opens,
            drops = !original && beside.isEmpty() && index == 0 && drops(paragraph, choices.primary),
            notes = choices.footnotes,
          )
        }
        val notes = @Composable {
          if (!original && paragraph.footnotes.isNotEmpty()) BookNotes(paragraph.footnotes, choices.primary, Modifier.padding(top = WSTokens.Space.xs))
        }
        Column(block, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
          if (!original && choices.subtitles) paragraph.subtitle?.let { BookHeading(it) }
          if (facing) {
            // The Arabic and its transliteration across from the translation, the notes in the
            // translation's column under it.
            val across = across(beside)
            Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xl)) {
              Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
                own()
                for (pair in beside - across.toSet()) BookPair(paragraph, pair, marked, tap)
                notes()
              }
              Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
                for (pair in across) BookPair(paragraph, pair, marked, tap)
              }
            }
          } else {
            // Room between one language and the next, so the Arabic's marks stand clear of the
            // translation's last line.
            Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
              own()
              for (pair in beside) BookPair(paragraph, pair, marked, tap)
            }
            notes()
          }
        }
      }
    } else items(verses, key = { it.number }) { verse ->
      Column(inset, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
        if (choices.subtitles) text.subtitles[verse.number]?.let { SubtitleLine(it) }
        // Held, the verse offers its menu (`VerseMenu`), as the iOS app's long press; not while choosing.
        Box {
          VerseBody(
            verse,
            Modifier.fillMaxWidth()
              .glassSurface(tint = if ((chosen?.contains(verse.number) ?: (picked == verse.number || arrived == verse.number)) || live == verse.number) WSTokens.Color.accentWash else null)
              .combinedClickable(onLongClick = { if (chosen == null) held = verse.number }) { tap(verse.number) }
              .padding(WSTokens.Space.md),
            words = words[verse.number].orEmpty(),
            chosen = chosen?.contains(verse.number),
          )
          VerseMenu(
            verse.key,
            VerseCopy.text(listOf(verse), text, choices, reading),
            open = held == verse.number,
            onClose = { held = null },
            onText = { shownText = it },
            bookmarks = bookmarks,
            about = { picked = verse.number },
            select = { onSelect(verse.number) },
          )
        }
        // A note stands under its verse rather than within it, in line with the verse's number.
        if (choices.footnotes) text.footnotes[verse.number]?.let { Footnotes(verse.key, it, Modifier.padding(horizontal = WSTokens.Space.md)) }
      }
    }
    item(key = "foot") { Box(inset) { Foot(before, after, onSura) } }
  }
  // The way back to the verse recited, while the page has been taken elsewhere by hand; and the
  // way to it while it is another sura's, which opens the reader there.
  val back = live?.takeIf { away != null && chosen == null }
  val elsewhere = now.current?.verse?.takeIf { chapter != null && it.chapter != chapter && chosen == null }
  AnimatedVisibility(
    back != null || elsewhere != null,
    Modifier.align(Alignment.BottomCenter).padding(bottom = bars.calculateBottomPadding() + WSTokens.Space.sm),
    enter = fadeIn() + scaleIn(initialScale = BACK_SCALE),
    exit = fadeOut() + scaleOut(targetScale = BACK_SCALE),
  ) {
    if (elsewhere != null) {
      val key = elsewhere.toString()
      GlassAction(key, R.drawable.arrow_forward, onClick = { onVerse(elsewhere) }, description = stringResource(R.string.go_to_verse, key))
      return@AnimatedVisibility
    }
    val shown = back ?: heard ?: 1
    val key = "$chapter:$shown"
    GlassAction(
      key,
      if (away == Side.Above) R.drawable.arrow_up_glyph else R.drawable.arrow_down_glyph,
      onClick = {
        follow = true
        scope.launch { list.animateScrollToItem(rowOf(shown), if (shown == 0) 0 else -top) }
      },
      description = stringResource(R.string.back_to_verse, key),
    )
  }
  if (chosen != null) {
    val whole = verses.isNotEmpty() && chosen.size == verses.size
    VerseSelectionBar(
      verses.filter { it.number in chosen }.map { it.key },
      words = { VerseCopy.text(verses.filter { it.number in chosen }, text, choices, reading) },
      onText = { shownText = it },
      onDone = onEndSelecting,
      Modifier.align(Alignment.BottomCenter),
      all = { onChoose(if (whole) emptySet() else verses.map { it.number }.toSet()) },
      whole = whole,
    )
  }
  }
  }
  shownText?.let { (title, words) -> TextSheet(title, words, onClose = { shownText = null }) }
  cited?.let { key ->
    VerseSheet(key, held = null, inSura = verses.firstOrNull()?.chapter, quran, catalog, bookmarks, onRead = onVerse, onClose = { cited = null })
  }

  verses.firstOrNull { it.number == picked }?.let { verse ->
    VerseSheet(
      verse.key,
      held = text,
      inSura = verse.chapter,
      quran = quran,
      catalog = catalog,
      bookmarks = bookmarks,
      onRead = onVerse,
      onClose = { picked = null },
    )
  }
}

/** Which way a row lies from what stands on the screen. */
private enum class Side { Above, Below }

/** How small the way back starts as it comes, as the iOS app's transition. */
private const val BACK_SCALE = 0.8f

/**
 * A sura's head, as the iOS app's `Opening`: where the sura opens with the Basmalah, centered and
 * set apart by space, never numbered, its subtitle, the one glyph in the system's Arabic at the
 * width the iOS app draws it, and its translation beneath as an epigraph, in the book's small
 * voice in small caps with their capitals whole, held in from the sides.
 */
@Composable
private fun Opening(text: SuraText, modifier: Modifier = Modifier) {
  val basmalah = text.basmalah
  if (basmalah == null) {
    Column(modifier.fillMaxWidth()) { text.subtitles[0]?.let { SubtitleLine(it) } }
    return
  }
  Column(
    modifier.fillMaxWidth().padding(bottom = WSTokens.Space.lg),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
    horizontalAlignment = Alignment.CenterHorizontally,
  ) {
    text.subtitles[0]?.let { SubtitleLine(it) }
    // Measured by its ink, so the space about it is the column's alone.
    BasmalahGlyph(Modifier.clearAndSetSemantics {})
    Text(
      basmalah.plain,
      Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.lg),
      color = WSTokens.Color.ink2.color,
      style = bookSmall(caps = true, capitals = true).copy(letterSpacing = TextUnit(EPIGRAPH_TRACKING, TextUnitType.Em), textAlign = TextAlign.Center),
    )
  }
}

/**
 * The Basmalah as one glyph, one flowing line as Apple's system Arabic draws it: Android's system
 * Arabic stacks it, so it is drawn in the Quran face, set to the width Apple's draws it at the
 * title's size. The face keeps tall room above and below every line for its marks, which here
 * stood as a wide gap, so the glyph is measured by its ink and takes only that room.
 */
@Composable
private fun BasmalahGlyph(modifier: Modifier = Modifier) {
  val context = LocalContext.current
  val density = LocalDensity.current
  val ink = WSTokens.Color.ink1.color
  val width = with(density) { WSTokens.Role.title.style().fontSize.toPx() } * BASMALAH_EMS
  val paint =
    remember(context, width) {
      Paint(Paint.ANTI_ALIAS_FLAG).apply {
        typeface = Typeface.createFromAsset(context.assets, "AmiriQuran-Regular.ttf")
        textSize = 100f
        val bounds = Rect().also { getTextBounds(BASMALAH, 0, BASMALAH.length, it) }
        if (bounds.width() > 0) textSize *= width / bounds.width()
      }
    }
  val bounds = remember(paint) { Rect().also { paint.getTextBounds(BASMALAH, 0, BASMALAH.length, it) } }
  Canvas(modifier.size(with(density) { bounds.width().toDp() }, with(density) { bounds.height().toDp() })) {
    paint.color = ink.toArgb()
    drawContext.canvas.nativeCanvas.drawText(BASMALAH, -bounds.left.toFloat(), -bounds.top.toFloat(), paint)
  }
}

/** The Basmalah as one glyph. */
private const val BASMALAH = "\uFDFD"

/** How wide Apple's system Arabic draws the Basmalah, in ems of its size. */
private const val BASMALAH_EMS = 3.6f

/** The epigraph's spacing: six hundredths of its size, as the iOS app's. */
private const val EPIGRAPH_TRACKING = 0.06f

/** What follows the content: the sura before at the leading end, the sura after at the trailing. */
@Composable
private fun Foot(before: Chapter?, after: Chapter?, onSura: (Int) -> Unit) {
  if (before == null && after == null) return
  Row(Modifier.fillMaxWidth().padding(top = WSTokens.Space.lg), horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    for ((chapter, back) in listOf(before to true, after to false)) {
      Box(Modifier.weight(1f), contentAlignment = if (back) Alignment.CenterStart else Alignment.CenterEnd) {
        if (chapter != null) SuraStep(chapter, back) { onSura(chapter.number) }
      }
    }
  }
}

/**
 * A step to the sura before or after, as the iOS app's `SuraSteps`: a quiet glass button at its own
 * end, up to half the row, the chevron on the side it leads, "Sura 78" small above the sura's
 * name, the name whole rather than cut short where it fits.
 */
@Composable
private fun SuraStep(chapter: Chapter, back: Boolean, onClick: () -> Unit) {
  val number = stringResource(R.string.sura_number, chapter.number)
  val title = chapter.title(readingIn())
  val chevron = @Composable {
    Icon(
      painterResource(if (back) R.drawable.chevron_back else R.drawable.chevron_forward),
      contentDescription = null,
      Modifier.size(WSTokens.Icon.sm),
      tint = WSTokens.Color.ink1.color,
    )
  }
  Row(
    Modifier.heightIn(min = WSTokens.Space.hit)
      .clip(CircleShape)
      .floatingGlass(CircleShape)
      .clickable(onClickLabel = "$number, $title", role = Role.Button, onClick = onClick)
      .padding(horizontal = WSTokens.Space.controlXSm, vertical = WSTokens.Space.xs / 2),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    if (back) chevron()
    Column(Modifier.weight(1f, fill = false), horizontalAlignment = if (back) Alignment.Start else Alignment.End) {
      RoleText(number, WSTokens.Role.caption, tone = WSTokens.Color.ink3, features = TABULAR)
      RoleText(title, WSTokens.Role.labelSm, weight = FontWeight.SemiBold, maxLines = 1)
    }
    if (!back) chevron()
  }
}

/** The first and last verse a paragraph's row key ("p25-29") names, or null for another row. */
private fun paragraphSpan(key: String): Pair<Int, Int>? {
  val parts = key.removePrefix("p").split("-")
  if (!key.startsWith("p") || parts.size != 2) return null
  val first = parts[0].toIntOrNull() ?: return null
  val last = parts[1].toIntOrNull() ?: return null
  return first to last
}

/** How far the reader's hand has moved the page since it touched it, letting go past `beyond`. */
private class Hand(private val beyond: Float, private val letGo: () -> Unit) : NestedScrollConnection {
  var moved = 0f

  override fun onPreScroll(available: Offset, source: NestedScrollSource): Offset {
    if (source == NestedScrollSource.UserInput) {
      moved += abs(available.y)
      if (moved > beyond) letGo()
    }
    return Offset.Zero
  }
}

/** What played when the verse before was heard. */
private class Prior {
  var state: PlayState? = null
}

/** Whether the recitation ran on from `old` to `new`, the next item of the same list, rather than beginning anew or stepping elsewhere. */
internal fun runsOn(old: PlayState?, new: PlayState): Boolean =
  old != null && new.index == old.index + 1 && old.queue == new.queue
