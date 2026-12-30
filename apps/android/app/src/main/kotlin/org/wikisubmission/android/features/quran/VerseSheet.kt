package org.wikisubmission.android.features.quran

import org.wikisubmission.android.features.history.ReadingVisit
import org.wikisubmission.android.features.history.LocalVisits
import org.wikisubmission.android.features.history.HistoryKind
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import org.wikisubmission.android.R
import org.wikisubmission.android.app.Route
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.LocalFrame
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.Fold
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.Segmented
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.tokens.WSTokens

/** A verse as the sheet shows it: the verse, the subtitle before it and its footnotes. */
data class HeldVerse(val verse: Verse, val subtitle: String?, val footnotes: List<String>) {
  companion object {
    /** The verse out of a sura's reads, where the sura holds it. */
    fun of(text: SuraText, number: Int): HeldVerse? =
      text.numbered.firstOrNull { it.number == number }?.let { HeldVerse(it, text.subtitles[number], text.footnotes[number].orEmpty()) }
  }
}

/**
 * A verse studied, as the iOS app's `VerseSheet`: the bar names it and the sura and steps along the
 * sura; it opens on what to do with it, then the verse as the reader's card sets it or word by word,
 * whichever was last chosen on this phone, then the verses SubmissionAI found bear on it, each
 * opening a sheet of its own over this one, and its topics. `held` is the sura beneath, whose verses open at once; a verse of
 * another sura is read. `inSura` is that sura, which needs no way back to itself.
 */
@Composable
fun VerseSheet(
  start: VerseKey,
  held: SuraText?,
  inSura: Int?,
  quran: QuranSource,
  catalog: Catalog,
  bookmarks: Bookmarks,
  onRead: (VerseKey) -> Unit,
  onClose: () -> Unit,
) {
  var key by rememberSaveable(stateSaver = KeySaver) { mutableStateOf(start) }
  var tries by remember { mutableIntStateOf(0) }
  var nested by remember { mutableStateOf<VerseKey?>(null) }
  val settings = LocalReaderSettings.current
  val choices by settings.choices.collectAsState()
  val translation = choices.primary
  val chapter = catalog.chapter(key.chapter)
  // A verse's own sheet is opened on purpose: a look at it at once, and a reading while it stands.
  val visits = LocalVisits.current
  LaunchedEffect(key) { visits?.noteVerse(key) }
  ReadingVisit(HistoryKind.Verse, key.toString())

  val missing = stringResource(R.string.no_such_verse, key.toString(), key.chapter, chapter?.verseCount ?: 0)
  val verse by produceState<Load<HeldVerse>>(Load.Waiting, key, tries, translation, choices.besides) {
    value = Load.Waiting
    val here = held?.takeIf { it.numbered.firstOrNull()?.chapter == key.chapter }?.let { HeldVerse.of(it, key.verse) }
    value = here?.let { Load.Ready(it) }
      ?: when (val read = Load.of { HeldVerse.of(quran.verse(key, translation, choices.besides), key.verse) }) {
        // A verse that is not in the book, as a link's 2:999, is said so rather than as a read that failed.
        is Load.Ready -> read.value?.let { Load.Ready(it) } ?: Load.Failed(connection = false, words = missing)
        is Load.Failed -> read
        Load.Waiting -> Load.Waiting
      }
  }
  val study by produceState(VerseStudy.empty, key, translation) {
    value = VerseStudy.empty
    value = VerseStudy.read(quran, key, translation)
  }

  Sheet(onDismiss = onClose) {
    Column(Modifier.fillMaxWidth()) {
      VerseBar(
        title = key.toString(),
        subtitle = chapter?.title(translation).orEmpty(),
        onClose = onClose,
        previous = if (key.verse > 1) ({ key = VerseKey(key.chapter, key.verse - 1) }) else null,
        next = if (key.verse < (chapter?.verseCount ?: key.verse)) ({ key = VerseKey(key.chapter, key.verse + 1) }) else null,
      )
      // A verse a footnote cites opens over this one, as a related verse does.
      Citations(onVerse = { nested = it }) {
      LoadView(verse, retry = { tries++ }) { here ->
        Column(
          Modifier.fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = WSTokens.Space.sheetMargin)
            .padding(top = WSTokens.Space.md, bottom = WSTokens.Space.lg),
          verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
        ) {
          Actions(here, inSura, bookmarks, onRead = { onRead(key) }, onClose = onClose)
          Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
            Segmented(
              listOf(false to stringResource(R.string.verse_word), true to stringResource(R.string.word_by_word)),
              choices.sheetWords,
              choose = { words -> settings.update { it.copy(sheetWords = words) } },
            )
            if (choices.subtitles) here.subtitle?.let { SubtitleLine(it) }
            SelectionContainer {
              Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
                // The bar names the verse, so its text takes the card's whole width.
                VerseBody(
                  here.verse,
                  Modifier.fillMaxWidth().glassSurface().padding(WSTokens.Space.md),
                  words = if (choices.sheetWords) study.words else emptyList(),
                  keyed = false,
                  byWord = choices.sheetWords,
                )
                if (choices.footnotes && here.footnotes.isNotEmpty()) Footnotes(here.verse.key, here.footnotes, Modifier.padding(horizontal = WSTokens.Space.md))
              }
            }
          }
          val related = study.note?.related.orEmpty()
          if (related.isNotEmpty()) {
            Fold(stringResource(R.string.related_verses)) {
              Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
                for (other in related) RelatedVerse(other, study.relatedTexts[other].orEmpty()) { nested = other }
              }
            }
          }
          val topics = study.note?.topics.orEmpty()
          if (topics.isNotEmpty()) {
            // A topic runs its search in Search, as the iOS app's does, so every sheet goes down.
            val frame = LocalFrame.current
            Fold(stringResource(R.string.topics)) {
              FlowRow(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
                for (topic in topics) GlassAction(topic, null, onClick = { onClose(); frame.runSearch(topic) })
              }
            }
          }
        }
      }
      }
    }
  }

  // A related verse's sheet over this one; going to its sura takes every sheet down with it.
  nested?.let { other ->
    VerseSheet(
      other,
      held,
      inSura,
      quran,
      catalog,
      bookmarks,
      onRead = { onClose(); onRead(it) },
      onClose = { nested = null },
    )
  }
  LaunchedEffect(key) { nested = null }
}

/** The sheet's verse kept across a turn of the screen as its key's text. */
private val KeySaver = Saver<VerseKey, String>(save = { it.toString() }, restore = VerseKey::parse)

/**
 * The sheet's bar: Close at the leading end, the verse's key over its sura's name, and the steps to
 * the verses either side within the sura at the trailing end, so a step never leaves the sura the
 * bar names.
 */
@Composable
private fun VerseBar(title: String, subtitle: String, onClose: () -> Unit, previous: (() -> Unit)?, next: (() -> Unit)?) {
  SheetBar(
    title,
    subtitle,
    leading = { BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose) },
    trailing = {
      BarGlyph(R.drawable.chevron_back, stringResource(R.string.previous_verse), enabled = previous != null, onClick = previous ?: {})
      BarGlyph(R.drawable.chevron_forward, stringResource(R.string.next_verse), enabled = next != null, onClick = next ?: {})
    },
  )
}

/**
 * What to do with the verse, as a row that wraps: the way to its sura where that is not beneath,
 * copy, share (the words Copy takes, nothing more), bookmark, recite, the same words as plain text
 * to select from (Text), and ask SubmissionAI.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Actions(here: HeldVerse, inSura: Int?, bookmarks: Bookmarks, onRead: () -> Unit, onClose: () -> Unit) {
  val recitation = LocalRecitation.current
  val voices by recitation.reciters.collectAsState()
  val context = LocalContext.current
  val key = here.verse.key
  val kept by bookmarks.list.collectAsState()
  val added = LocalBookmarkAdded.current
  val bookmarked = kept.any { it.kind == Bookmark.Kind.Verse && it.ref == key.toString() }
  var copied by remember(key) { mutableStateOf(false) }
  var shown by remember(key) { mutableStateOf(false) }
  val words = copyText(here.verse, here.subtitle, here.footnotes)
  if (shown) TextSheet(key.toString(), words, onClose = { shown = false })
  FlowRow(
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    if (inSura != key.chapter) GlassAction(stringResource(R.string.read_in_sura, key.chapter), R.drawable.book, onRead)
    GlassAction(stringResource(if (copied) R.string.copied else R.string.copy), if (copied) R.drawable.check else R.drawable.content_copy, {
      context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText(key.toString(), words))
      copied = true
    })
    GlassAction(stringResource(R.string.share), R.drawable.share, {
      val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, words)
      context.startActivity(Intent.createChooser(send, null))
    })
    GlassAction(
      stringResource(if (bookmarked) R.string.bookmark_remove else R.string.bookmark_add),
      if (bookmarked) R.drawable.bookmark else R.drawable.bookmark_outline,
      { if (bookmarks.toggle(Bookmark.Kind.Verse, key.toString())) added?.invoke(onClose) },
    )
    // Over its own sura the reader is already there and follows the recitation; from anywhere
    // else the sura opens at the verse, as on iOS.
    if (voices.isNotEmpty()) {
      GlassAction(stringResource(R.string.recite), R.drawable.play_glyph, {
        if (inSura == key.chapter) onClose() else onRead()
        recitation.play(key.chapter, key.verse)
      })
    }
    GlassAction(stringResource(R.string.text), R.drawable.text_glyph, { shown = true })
    // The chat about the verse, on the stack the sheet stands over, where there is one.
    val open = LocalOpen.current
    if (open != null) {
      GlassAction(stringResource(R.string.ask), R.drawable.sparkle_glyph, {
        onClose()
        open(Route.Chat(verse = key))
      })
    }
  }
}

/** A related verse as a compact card: its key and the translation alone, opening its own sheet. */
@Composable
private fun RelatedVerse(key: VerseKey, text: String, open: () -> Unit) {
  val label = stringResource(R.string.about_verse, key.toString())
  VerseBody(
    Verse(key.chapter, key.verse, arabic = "", text = text),
    Modifier.fillMaxWidth()
      .glassSurface()
      .clickable(onClickLabel = label, role = Role.Button, onClick = open)
      .padding(WSTokens.Space.md),
    compact = true,
  )
}
