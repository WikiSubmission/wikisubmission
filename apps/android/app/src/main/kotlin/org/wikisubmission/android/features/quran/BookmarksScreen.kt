package org.wikisubmission.android.features.quran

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
 * opens it on a press (a verse in its sura, landing on it), and its ribbon removes it.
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
  val zone = ZoneId.systemDefault()
  val groups = byWhen(kept, LocalDate.now(zone), zone) { it.at ?: Instant.EPOCH }

  RoomScaffold(
    bar = {
      StackBar(onBack, title = {
        RoleText(stringResource(R.string.bookmarks), WSTokens.Role.label, Modifier.semantics { heading() }, maxLines = 1)
      })
    },
  ) { bars ->
    if (kept.isEmpty()) {
      Box(Modifier.fillMaxSize().padding(bars).padding(WSTokens.Space.pageMargin), contentAlignment = Alignment.TopCenter) {
        EmptyState(stringResource(R.string.bookmarks_empty))
      }
      return@RoomScaffold
    }
    LazyColumn(contentPadding = bars) {
      for ((period, rows) in groups) {
        stickyHeader(key = period.toString()) { PeriodName(period) }
        items(rows, key = { "${it.kind}:${it.ref}" }) { bookmark ->
          BookmarkRow(
            bookmark,
            name = if (bookmark.kind == Bookmark.Kind.Appendix) stringResource(R.string.appendix_number, bookmark.ref.toIntOrNull() ?: 0) else name(bookmark, named, language),
            words = bookmark.verse?.let(texts::get)?.let(Marks::plain),
            zone = zone,
            onOpen = { route(bookmark)?.let(onOpen) },
            onRemove = { bookmarks.remove(bookmark.kind, bookmark.ref) },
          )
        }
      }
    }
  }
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
  val name =
    when (period) {
      When.Today -> stringResource(R.string.when_today)
      When.Yesterday -> stringResource(R.string.when_yesterday)
      When.Week -> stringResource(R.string.when_week)
      When.Month -> stringResource(R.string.when_month)
      is When.MonthOf ->
        Month.of(period.month).getDisplayName(TextStyle.FULL_STANDALONE, Locale.getDefault()) +
          if (period.thisYear) "" else " ${period.year}"
    }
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
  onOpen: () -> Unit,
  onRemove: () -> Unit,
) {
  Row(
    Modifier.fillMaxWidth()
      .rowPress(bleeds = false, onClick = onOpen)
      .padding(start = WSTokens.Space.pageMargin, end = WSTokens.Space.xs)
      .padding(vertical = WSTokens.Space.sm),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      RoleText(name, WSTokens.Role.subhead, tone = WSTokens.Color.ink3, weight = FontWeight.SemiBold, features = TABULAR)
      if (!words.isNullOrBlank()) RoleText(words, WSTokens.Role.body, maxLines = 3)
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
}

/** The day a bookmark was kept, as the reader's region writes a date. */
private val day: DateTimeFormatter = DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM)
