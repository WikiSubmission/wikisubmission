package org.wikisubmission.android.features.quran

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.calculateEndPadding
import androidx.compose.foundation.layout.calculateStartPadding
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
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
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.tokens.WSTokens

/** A sura in hand for the reader, kept across a turn of the screen. */
class ReaderModel(private val quran: QuranSource, private val chapter: Int) : ViewModel() {
  private val state = MutableStateFlow<Load<SuraText>>(Load.Waiting)
  val sura: StateFlow<Load<SuraText>> = state

  init {
    load()
  }

  fun load() {
    viewModelScope.launch {
      state.value = Load.Waiting
      state.value = Load.of { quran.sura(chapter, Translation.English) }
    }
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
) {
  val model = viewModel { ReaderModel(quran, chapter) }
  val sura by model.sura.collectAsStateWithLifecycle()
  val chapters by catalog.chapters.collectAsStateWithLifecycle()
  // The names arrive apart from the text, so a sura opened from a link reads before it is named.
  LaunchedEffect(Unit) { catalog.load() }
  val all = (chapters as? Load.Ready)?.value.orEmpty()
  val named = all.associateBy { it.number }
  val list = rememberLazyListState()
  // The verse at the top of the page, under the bar: the sura's opening is the list's first item.
  val reached by remember(list, sura) {
    derivedStateOf {
      val verses = (sura as? Load.Ready)?.value?.numbered ?: return@derivedStateOf null
      val top = list.layoutInfo.visibleItemsInfo.firstOrNull { it.offset + it.size > 0 } ?: return@derivedStateOf null
      verses.getOrNull(top.index - 1)?.number
    }
  }
  val keep by rememberUpdatedState {
    if (sura is Load.Ready) recent.add(VerseKey(chapter, reached ?: 1))
  }
  val lifecycle = LocalLifecycleOwner.current.lifecycle
  DisposableEffect(lifecycle) {
    val watch = LifecycleEventObserver { _, event -> if (event == Lifecycle.Event.ON_STOP) keep() }
    lifecycle.addObserver(watch)
    onDispose {
      lifecycle.removeObserver(watch)
      keep()
    }
  }

  RoomScaffold(
    bar = {
      StackBar(
        onBack,
        title = { SuraTitle(chapter, named[chapter], reached, all, recent.all, onSura) },
        actions = { ReaderMenu(chapter, named[chapter], bookmarks) },
      )
    },
  ) { bars ->
    LoadView(sura, retry = model::load) { text ->
      SuraPage(text, verse, bookmarks, list, bars, before = named[chapter - 1], after = named[chapter + 1], onSura = onSura)
    }
  }
}

@Composable
private fun SuraPage(
  text: SuraText,
  land: Int?,
  bookmarks: Bookmarks,
  list: LazyListState,
  bars: PaddingValues,
  before: Chapter?,
  after: Chapter?,
  onSura: (Int) -> Unit,
) {
  val verses = text.numbered
  var picked by rememberSaveable { mutableStateOf<Int?>(null) }
  // Landed once: a turn of the screen keeps the reader's own place, not the link's.
  var landed by rememberSaveable { mutableStateOf(false) }
  LaunchedEffect(land) {
    val index = verses.indexOfFirst { it.number == land }
    // The sura's opening is the list's first item, so a verse stands one after its place.
    if (!landed && index >= 0) list.scrollToItem(index + 1)
    landed = true
  }

  val margin = WSTokens.Space.pageMargin
  val direction = LocalLayoutDirection.current
  LazyColumn(
    state = list,
    contentPadding =
      PaddingValues(
        start = margin + bars.calculateStartPadding(direction),
        end = margin + bars.calculateEndPadding(direction),
        top = bars.calculateTopPadding() + WSTokens.Space.sm,
        bottom = bars.calculateBottomPadding() + WSTokens.Space.lg,
      ),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
  ) {
    item(key = "opening") { Opening(text) }
    items(verses, key = { it.number }) { verse ->
      Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
        text.subtitles[verse.number]?.let { SubtitleLine(it) }
        VerseBody(
          verse,
          Modifier.fillMaxWidth()
            .glassSurface(tint = if (picked == verse.number) WSTokens.Color.accentWash else null)
            .clickable { picked = verse.number }
            .padding(WSTokens.Space.md),
        )
        // A note stands under its verse rather than within it, in line with the verse's number.
        text.footnotes[verse.number]?.let { Footnotes(verse.key, it, Modifier.padding(horizontal = WSTokens.Space.md)) }
      }
    }
    item(key = "foot") { Foot(before, after, onSura) }
  }

  verses.firstOrNull { it.number == picked }?.let { verse ->
    VerseSheet(
      verse,
      subtitle = text.subtitles[verse.number],
      footnotes = text.footnotes[verse.number].orEmpty(),
      bookmarks = bookmarks,
      onClose = { picked = null },
    )
  }
}

/**
 * A sura's head: the subtitle that stands before its first verse, and the Basmalah where the sura
 * opens with one, the one glyph in the system's Arabic over its words.
 */
@Composable
private fun Opening(text: SuraText) {
  Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
    text.subtitles[0]?.let { SubtitleLine(it) }
    text.basmalah?.let { basmalah ->
      RoleText(BASMALAH, WSTokens.Role.title, Modifier.fillMaxWidth(), align = TextAlign.Center)
      RoleText(basmalah.plain, WSTokens.Role.subhead, Modifier.fillMaxWidth(), tone = WSTokens.Color.ink2, align = TextAlign.Center)
    }
  }
}

/** The Basmalah as one glyph, which the Quran face draws the width of the page. */
private const val BASMALAH = "﷽"

/** What follows the content: the sura before at the leading end, the sura after at the trailing. */
@Composable
private fun Foot(before: Chapter?, after: Chapter?, onSura: (Int) -> Unit) {
  Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
    for (chapter in listOf(before, after)) {
      if (chapter == null) {
        Column {}
      } else {
        TextButton(onClick = { onSura(chapter.number) }) {
          RoleText(chapter.title(Translation.English), WSTokens.Role.labelSm, tone = WSTokens.Color.ink2)
        }
      }
    }
  }
}
