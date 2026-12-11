package org.wikisubmission.android.features.quran

import org.wikisubmission.android.design.SearchField
import org.wikisubmission.android.design.PopoverWidth
import org.wikisubmission.android.design.Popover
import org.wikisubmission.android.design.MenuSection
import org.wikisubmission.android.design.MenuRow
import org.wikisubmission.android.design.MenuChoice
import org.wikisubmission.android.design.BarGlyph
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.draw.clip
import androidx.compose.runtime.setValue
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableStateOf
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.clickable
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import java.time.Instant
import java.time.LocalDate
import java.time.Month
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.time.format.TextStyle
import java.util.Locale
import org.wikisubmission.android.R
import org.wikisubmission.android.app.Route
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.rowPress
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * Bookmarks: one list, the latest kept first, in sections by when each was kept, each period's
 * name pinned while its rows pass beneath. A row names what it keeps with the day it was kept,
 * its note set off by a rule and its tags as chips; it opens on a press (a verse in its sura,
 * landing on it), its ribbon removes it, and held, it offers its note and tags
 * (`BookmarkEditor`) or Delete, as the iOS app's context menu. The field finds a bookmark by its
 * name, a verse's words, its note or its tags; the bar's filter narrows the list to one kind and,
 * once any bookmark is filed under a tag, to one tag, as the iOS app's `BookmarksView`.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun BookmarksScreen(
  bookmarks: Bookmarks,
  quran: QuranSource,
  catalog: Catalog,
  onBack: () -> Unit,
  onOpen: (Route) -> Unit,
) {
  val kept by bookmarks.list.collectAsStateWithLifecycle()
  val chapters by catalog.chapters.collectAsStateWithLifecycle()
  val named = (chapters as? Load.Ready)?.value.orEmpty().associateBy { it.number }
  LaunchedEffect(Unit) { catalog.load() }
  // The verses' words in one read. One that fails leaves the rows named by their keys alone.
  val keys = kept.mapNotNull { it.verse }
  val language = readingIn()
  val texts by produceState(emptyMap<VerseKey, String>(), keys, language) {
    runCatching { quran.texts(keys.filterNot(value::containsKey), language) }
      .onSuccess { value = value + it }
  }
  var query by rememberSaveable { mutableStateOf("") }
  var kind by rememberSaveable { mutableStateOf<Bookmark.Kind?>(null) }
  var tag by rememberSaveable { mutableStateOf<String?>(null) }
  var filtering by remember { mutableStateOf(false) }
  var editing by remember { mutableStateOf<Bookmark?>(null) }
  val tags = Bookmark.tags(kept)
  val appendixName = stringResource(R.string.appendix_number, 0).substringBefore('0')
  val title = { bookmark: Bookmark ->
    if (bookmark.kind == Bookmark.Kind.Appendix) appendixName + bookmark.ref else name(bookmark, named, language)
  }
  val filter = BookmarkFilter(kept, kind, tag)
  val shown = filter.shown(query) { listOf(title(it), it.verse?.let(texts::get)?.let(Marks::plain).orEmpty()) }
  val zone = ZoneId.systemDefault()
  val groups = byWhen(shown, LocalDate.now(zone), zone) { it.at ?: Instant.EPOCH }

  RoomScaffold(
    bar = {
      StackBar(
        onBack,
        title = { RoleText(stringResource(R.string.bookmarks), WSTokens.Role.label, Modifier.semantics { heading() }, maxLines = 1) },
        actions = {
          if (kept.isNotEmpty()) {
            Box {
              BarGlyph(if (filter.kind == null && filter.tag == null) R.drawable.filter_glyph else R.drawable.filter_on_glyph, stringResource(R.string.filter)) { filtering = true }
              Popover(filtering, onClose = { filtering = false }, width = PopoverWidth, trailing = true, scrolls = true) {
                Column {
                  MenuSection(stringResource(R.string.show)) {
                    MenuChoice(stringResource(R.string.all), null, filter.kind == null, { kind = null; filtering = false })
                    for ((k, words) in KINDS) {
                      if (filter.tagged.any { it.kind == k }) MenuChoice(stringResource(words), null, filter.kind == k, { kind = k; filtering = false })
                    }
                  }
                  if (tags.isNotEmpty()) {
                    MenuSection(stringResource(R.string.tag)) {
                      MenuChoice(stringResource(R.string.all_tags), null, filter.tag == null, { tag = null; filtering = false })
                      for ((t, _) in tags) MenuChoice(t, null, filter.tag == t, { tag = t; filtering = false })
                    }
                  }
                }
              }
            }
          }
        },
      )
    },
  ) { bars ->
    if (kept.isEmpty()) {
      Box(Modifier.fillMaxSize().padding(bars).padding(WSTokens.Space.pageMargin), contentAlignment = Alignment.TopCenter) {
        EmptyState(stringResource(R.string.bookmarks_empty))
      }
      return@RoomScaffold
    }
    LazyColumn(contentPadding = bars) {
      item(key = "find") {
        SearchField(query, { query = it }, stringResource(R.string.find_bookmarks), onSubmit = {}, Modifier.padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.xs))
      }
      if (shown.isEmpty()) {
        item(key = "none") {
          EmptyState(if (query.isBlank()) stringResource(R.string.bookmarks_none_here) else stringResource(R.string.no_results_for, query.trim()), Modifier.padding(WSTokens.Space.pageMargin))
        }
      }
      for ((period, rows) in groups) {
        stickyHeader(key = period.toString()) { PeriodName(period) }
        items(rows, key = { "${it.kind}:${it.ref}" }) { bookmark ->
          BookmarkRow(
            bookmark,
            name = title(bookmark),
            words = bookmark.verse?.let(texts::get)?.let(Marks::plain),
            zone = zone,
            chosen = filter.tag,
            onOpen = { route(bookmark)?.let(onOpen) },
            onEdit = { editing = bookmark },
            onRemove = { bookmarks.remove(bookmark.kind, bookmark.ref) },
          )
        }
      }
    }
  }
  editing?.let { bookmark ->
    BookmarkEditor(bookmark, tags.map { it.first }, bookmarks, onClose = { editing = null })
  }
}

/** The kinds the filter offers, in the iOS app's order and words. */
private val KINDS = listOf(
  Bookmark.Kind.Verse to R.string.verses,
  Bookmark.Kind.Chapter to R.string.suras,
  Bookmark.Kind.Appendix to R.string.appendices,
  Bookmark.Kind.Work to R.string.library,
)

/**
 * What the list shows, as the iOS app's `BookmarksView` decides it: the tag chosen while a
 * bookmark still holds it, else every tag; the kind chosen while the tag leaves some of it, else
 * every kind; then those holding every word typed (a leading "#" let go) somewhere in what the
 * row shows, its note or its tags, ignoring case and marks.
 */
class BookmarkFilter(private val all: List<Bookmark>, kind: Bookmark.Kind?, tag: String?) {
  val tag: String? = tag?.takeIf { t -> all.any { t in it.tags } }
  val tagged: List<Bookmark> = this.tag?.let { t -> all.filter { t in it.tags } } ?: all
  val kind: Bookmark.Kind? = kind?.takeIf { k -> tagged.any { it.kind == k } }

  fun shown(query: String, fields: (Bookmark) -> List<String>): List<Bookmark> {
    val words = query.split(Regex("\\s+")).map { fold(it.trim('#')) }.filter { it.isNotEmpty() }
    return tagged.filter { kind == null || it.kind == kind }.filter { bookmark ->
      if (words.isEmpty()) return@filter true
      val text = (fields(bookmark) + bookmark.note + bookmark.tags).map(::fold)
      words.all { word -> text.any { word in it } }
    }
  }

  private fun fold(text: String): String =
    java.text.Normalizer.normalize(text, java.text.Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").lowercase()
}

/** Where a bookmark opens: a verse in its sura, landing on it, and a sura at its head. */
private fun route(bookmark: Bookmark): Route? =
  when (bookmark.kind) {
    Bookmark.Kind.Verse -> bookmark.verse?.let { Route.Sura(it.chapter, it.verse) }
    Bookmark.Kind.Chapter -> bookmark.ref.toIntOrNull()?.let { Route.Sura(it) }
    Bookmark.Kind.Appendix -> bookmark.ref.toIntOrNull()?.let { Route.Document(it) }
    Bookmark.Kind.Work -> null
  }

/** What a bookmark names: a verse by its key, a sura by its name, anything else by its reference. */
private fun name(bookmark: Bookmark, named: Map<Int, Chapter>, language: Translation): String =
  when (bookmark.kind) {
    Bookmark.Kind.Chapter -> bookmark.ref.toIntOrNull()?.let(named::get)?.title(language) ?: bookmark.ref
    else -> bookmark.ref
  }

@Composable
private fun PeriodName(period: When) {
  val name = period.title()
  RoleText(
    name,
    WSTokens.Role.labelSm,
    Modifier.fillMaxWidth()
      .background(WSTokens.Color.page.color)
      .padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.xs)
      .semantics { heading() },
    tone = WSTokens.Color.ink2,
  )
}

@Composable
private fun BookmarkRow(
  bookmark: Bookmark,
  name: String,
  words: String?,
  zone: ZoneId,
  chosen: String?,
  onOpen: () -> Unit,
  onEdit: () -> Unit,
  onRemove: () -> Unit,
) {
  var asking by remember { mutableStateOf(false) }
  val annotated = bookmark.note.isNotEmpty() || bookmark.tags.isNotEmpty()
  Box {
  Row(
    Modifier.fillMaxWidth()
      .rowPress(bleeds = false, onLongClick = { asking = true }, onClick = onOpen)
      .padding(start = WSTokens.Space.pageMargin, end = WSTokens.Space.xs)
      .padding(vertical = WSTokens.Space.sm),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      RoleText(name, WSTokens.Role.subhead, tone = WSTokens.Color.ink3, weight = FontWeight.SemiBold, features = TABULAR)
      if (!words.isNullOrBlank()) RoleText(words, WSTokens.Role.body, maxLines = 3)
      if (bookmark.note.isNotEmpty()) {
        // The reader's own words, set off by a rule as a quotation is, in the first ink: they are
        // what the reader came back for, more than the verse they already know.
        Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
          Box(Modifier.fillMaxHeight().width(WSTokens.hairline * QUOTE_RULE).clip(CircleShape).background(WSTokens.Color.ink3.color))
          RoleText(bookmark.note, WSTokens.Role.subhead, maxLines = 6)
        }
      }
      if (bookmark.tags.isNotEmpty()) {
        FlowRow(
          Modifier.clearAndSetSemantics { contentDescription = bookmark.tags.joinToString(", ") },
          horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
          verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
        ) {
          for (tag in bookmark.tags) {
            val on = tag == chosen
            RoleText(
              tag,
              WSTokens.Role.caption,
              Modifier.clip(CircleShape).background((if (on) WSTokens.Color.accent else WSTokens.Color.inset).color)
                .padding(horizontal = WSTokens.Space.sm, vertical = WSTokens.hairline * QUOTE_RULE),
              tone = if (on) WSTokens.Color.accentInk else WSTokens.Color.ink1,
              weight = FontWeight.Medium,
            )
          }
        }
      }
      bookmark.at?.let {
        RoleText(day.format(it.atZone(zone)), WSTokens.Role.caption, tone = WSTokens.Color.ink3)
      }
    }
    IconButton(onClick = onRemove) {
      Icon(
        painterResource(R.drawable.bookmark),
        contentDescription = stringResource(R.string.bookmark_remove),
        tint = WSTokens.Color.ink1.color,
      )
    }
  }
  Popover(asking, onClose = { asking = false }, width = PopoverWidth, below = WSTokens.Space.xl) {
    Column {
      MenuRow(stringResource(if (annotated) R.string.edit_note_and_tags else R.string.add_note_or_tags), R.drawable.edit_glyph, {
        asking = false
        onEdit()
      })
      MenuRow(stringResource(R.string.delete), R.drawable.trash_glyph, {
        asking = false
        onRemove()
      })
    }
  }
  }
}

/** The day a bookmark was kept, as the reader's region writes a date. */
private val day: DateTimeFormatter = DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM)

/** The note's rule and a tag's inset above and below, in hairlines, as the iOS app's three points. */
private const val QUOTE_RULE = 3
