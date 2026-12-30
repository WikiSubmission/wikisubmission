package org.wikisubmission.android.features.topics

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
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
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.Chip
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.ChoiceRow
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.Popover
import org.wikisubmission.android.design.PopoverWidth
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.android.design.rowPress
import org.wikisubmission.android.features.assistant.AiBlocks
import org.wikisubmission.android.features.assistant.AiText
import org.wikisubmission.android.features.assistant.WayCard
import org.wikisubmission.android.features.assistant.aiText
import org.wikisubmission.android.features.library.WorkRow
import org.wikisubmission.android.features.quran.Bookmarks
import org.wikisubmission.android.features.quran.Catalog
import org.wikisubmission.android.features.quran.Citations
import org.wikisubmission.android.features.quran.QuranSource
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.android.features.quran.VerseSheet
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color
import org.wikisubmission.tokens.style
import androidx.lifecycle.compose.collectAsStateWithLifecycle

/**
 * A topic's page, as the site's (`/topics/<slug>`) and the iOS app's `TopicView` set it, one
 * page for a Library topic, a theme and a figure: its title large, its parts as chips under it,
 * each only where it holds something, each with its glyph and how much it holds ("Library 332"),
 * a switch opening the part at its top. The bar's list button opens every topic (`onTopics`). Overview: the topic's account, a verse it
 * cites on a line of its own standing there as its card (a tap opening its sheet), or what the
 * Library teaches where an admin approved an entry, then the way into SubmissionAI (`onAsk`).
 * Library: the statements its works make on it, a card a work under its title, each
 * statement the line that matters with its quotes numbered as notes beneath, each note ending in
 * where it is in the work, the way there, under one line that they are to be verified. Works:
 * every work filed under it, the ones most about it first, each with what it has to do with the
 * topic. Library and Works narrow by kind of work from the bar's menu, All by default. A work opens on the site (`onSite`).
 */
@Composable
fun TopicScreen(
  slug: String,
  topics: TopicReads,
  quran: QuranSource,
  catalog: Catalog,
  bookmarks: Bookmarks,
  onBack: () -> Unit,
  onVerse: (VerseKey) -> Unit,
  onSite: (String) -> Unit,
  onTopics: () -> Unit,
  onAsk: () -> Unit,
) {
  var tries by remember { mutableIntStateOf(0) }
  // Read again as who is signed in changes: a member's page holds what a guest's does not.
  val reader by topics.revision.collectAsStateWithLifecycle()
  val load by produceState<Load<TopicPage?>>(Load.Waiting, slug, tries, reader) { value = Load.of { topics.page(slug) } }
  var part by rememberSaveable { mutableStateOf<TopicPage.Part?>(null) }
  var kind by rememberSaveable { mutableStateOf<String?>(null) }
  var choosing by remember { mutableStateOf(false) }
  var about by remember { mutableStateOf<VerseKey?>(null) }
  val list = rememberLazyListState()
  // The name in the bar once the large title has scrolled away, as iOS's large title folds into it.
  val folded by remember { derivedStateOf { list.firstVisibleItemIndex > 0 } }
  val page = (load as? Load.Ready)?.value
  val shown = part ?: page?.parts?.firstOrNull()
  LaunchedEffect(shown) { kind = null }
  // The suras, which a verse's sheet steps through, and which this page may be the first to ask for.
  LaunchedEffect(Unit) { catalog.load() }

  RoomScaffold(
    bar = {
      StackBar(
        onBack,
        title = { if (folded) RoleText(page?.title.orEmpty(), WSTokens.Role.label, Modifier.semantics { heading() }, maxLines = 1) },
        actions = {
          BarGlyph(R.drawable.list_glyph, stringResource(R.string.all_topics), onClick = onTopics)
          val kinds = when (shown) {
            TopicPage.Part.Library -> page?.statementKinds
            TopicPage.Part.Works -> page?.workKinds
            else -> null
          }.orEmpty()
          if (page != null && kinds.size > 1) {
            Box {
              BarGlyph(if (kind == null) R.drawable.filter_glyph else R.drawable.filter_on_glyph, stringResource(R.string.kind_of_work)) { choosing = true }
              Popover(choosing, onClose = { choosing = false }, width = PopoverWidth, trailing = true) {
                Column {
                  val total = if (shown == TopicPage.Part.Library) page.statements else page.filed.size
                  ChoiceRow(stringResource(R.string.all_count, total), kind == null, onClick = { kind = null; choosing = false })
                  for (k in kinds) {
                    ChoiceRow(stringResource(R.string.kind_count, stringResource(formatTitle(k.format)), k.count), kind == k.format, onClick = { kind = k.format; choosing = false })
                  }
                }
              }
            }
          }
        },
      )
    },
  ) { bars ->
    LoadView(load, retry = { tries++ }, Modifier.fillMaxSize().padding(bars)) { found ->
      if (found == null) {
        EmptyState(stringResource(R.string.no_such_topic), Modifier.padding(WSTokens.Space.lg))
        return@LoadView
      }
      Citations(onVerse = { about = it }) {
        TopicParts(found, shown, kind, bars, list, onPart = { part = it }, onAsk = onAsk, onSite = onSite)
      }
    }
  }
  about?.let { key ->
    VerseSheet(key, held = null, inSura = null, quran, catalog, bookmarks, onRead = { about = null; onVerse(it) }, onClose = { about = null })
  }
}

@Composable
private fun TopicParts(
  page: TopicPage,
  part: TopicPage.Part?,
  kind: String?,
  bars: PaddingValues,
  list: LazyListState,
  onPart: (TopicPage.Part) -> Unit,
  onAsk: () -> Unit,
  onSite: (String) -> Unit,
) {
  val margin = WSTokens.Space.pageMargin
  LazyColumn(Modifier.fillMaxSize(), state = list, contentPadding = bars, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    item(key = "title") {
      RoleText(page.title, WSTokens.Role.title, Modifier.padding(horizontal = margin).semantics { heading() })
    }
    if (page.parts.size > 1) {
      item(key = "parts") {
        Row(
          Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = margin, vertical = WSTokens.Space.xs),
          horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
        ) {
          for (each in page.parts) Chip(label(each), each == part, { onPart(each) }, glyph = glyph(each), count = count(page, each))
        }
      }
    }
    when (part) {
      TopicPage.Part.Overview -> {
        // The entry only where the topic has no account: the account is read from the whole
        // library, the entry from its reviewed statements alone.
        // The account's verses stand in it as cards, as a chat's answer shows them; the entry is
        // set plainly.
        page.account?.let { text ->
          item(key = "account") { AiBlocks(text, Modifier.padding(horizontal = margin, vertical = WSTokens.Space.sm), cards = AiText.Cards.Whole) }
        } ?: page.entry?.let { text ->
          item(key = "account") { AiBlocks(text, Modifier.padding(horizontal = margin, vertical = WSTokens.Space.sm)) }
        }
        // The way to ask further, where the topic's passages once stood.
        item(key = "ask") { WayCard(stringResource(R.string.ask_submission_ai), Modifier.padding(horizontal = margin, vertical = WSTokens.Space.xs), onClick = onAsk) }
      }
      TopicPage.Part.Library -> {
        // Whose words the statements are, once over them all, in the site's words (`AI_CAVEAT`).
        item(key = "caveat") {
          RoleText(aiText(stringResource(R.string.ai_caveat)), WSTokens.Role.caption, Modifier.padding(horizontal = margin), tone = WSTokens.Color.ink2)
        }
        for (work in page.works.filter { kind == null || it.format == kind }) {
          item(key = "w${work.id}") {
            Column(Modifier.padding(horizontal = margin), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
              Column(Modifier.fillMaxWidth().rowPress(bleeds = false) { onSite("/library/work/${work.slug}") }.padding(top = WSTokens.Space.sm)) {
                RoleText(work.title, WSTokens.Role.label, Modifier.semantics { heading() })
                if (work.format == "book" && work.author.isNotEmpty()) RoleText(work.author, WSTokens.Role.subhead, tone = WSTokens.Color.ink3)
              }
              Column(Modifier.fillMaxWidth().glassSurface().padding(horizontal = WSTokens.Space.md)) {
                for ((index, statement) in work.statements.withIndex()) {
                  if (index > 0) Box(Modifier.fillMaxWidth().height(WSTokens.hairline).background(WSTokens.Color.hairline1.color))
                  StatementView(statement, work.slug, onSite)
                }
              }
            }
          }
        }
      }
      TopicPage.Part.Works -> {
        items(page.filed.filter { kind == null || it.format == kind }, key = { it.id }) { work ->
          WorkRow(work.title, work.about, onClick = { onSite("/library/work/${work.slug}") }, Modifier.heightIn(min = WSTokens.Space.hit))
        }
      }
      null -> {}
    }
    item(key = "foot") { Box(Modifier.height(WSTokens.Space.xl)) }
  }
}

/**
 * A statement, as the iOS app's: the line that matters in the lead at the regular weight, its
 * quotes marked after it by number and given beneath as notes, small, each with the verses and
 * appendices it names linked, ending in where it is in the work, the way there.
 */
@Composable
private fun StatementView(statement: TopicPage.Statement, work: String, onSite: (String) -> Unit) {
  val marks = statement.quotes.indices.joinToString(", ") { "${it + 1}" }
  val accent = SpanStyle(color = WSTokens.Color.accent.color)
  val place = placeName()
  Column(Modifier.fillMaxWidth().padding(vertical = WSTokens.Space.md), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    // Held to the statement's last word by a no-break space, so the marks never stand alone.
    RoleText(
      buildAnnotatedString {
        append(statement.statement)
        withStyle(SpanStyle(color = WSTokens.Color.ink3.color, fontSize = WSTokens.Role.caption.style().fontSize, baselineShift = androidx.compose.ui.text.style.BaselineShift.Superscript)) { append(" $marks") }
      },
      WSTokens.Role.lead,
      weight = androidx.compose.ui.text.font.FontWeight.Normal,
    )
    for ((i, quote) in statement.quotes.withIndex()) {
      Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalAlignment = Alignment.Top) {
        RoleText("${i + 1}", WSTokens.Role.caption, tone = WSTokens.Color.ink3, features = TABULAR)
        val line = buildAnnotatedString {
          append(aiText(quote.quoted))
          append("  ")
          withLink(LinkAnnotation.Clickable(quote.location, TextLinkStyles(accent)) { onSite(quote.path(work)) }) { append(place(quote)) }
        }
        RoleText(line, WSTokens.Role.caption, Modifier.weight(1f), tone = WSTokens.Color.ink2)
      }
    }
  }
}

/** Where a quote is, as its note names it: "Page 4", "Part 3", a moment as "33m 51s". */
@Composable
private fun placeName(): (TopicPage.Quote) -> String {
  val context = LocalContext.current
  return { quote ->
    val seconds = quote.seconds
    val page = quote.page
    when {
      seconds != null -> {
        val h = seconds / 3600
        val m = seconds % 3600 / 60
        val s = seconds % 60
        if (h > 0) context.getString(R.string.moment_hours, h, m, s) else context.getString(R.string.moment_minutes, m, s)
      }
      page != null -> context.getString(R.string.page_number, page)
      quote.location.isNotEmpty() -> quote.location
      else -> context.getString(R.string.part_number, quote.part)
    }
  }
}

/** A part's name on its chip. */
@Composable
private fun label(part: TopicPage.Part): String =
  when (part) {
    TopicPage.Part.Overview -> stringResource(R.string.overview)
    TopicPage.Part.Library -> stringResource(R.string.library)
    TopicPage.Part.Works -> stringResource(R.string.works)
  }

/** A part's glyph, as the iOS app's: the overview's sparkle, the Library's, a work's book. */
private fun glyph(part: TopicPage.Part): Int =
  when (part) {
    TopicPage.Part.Overview -> R.drawable.sparkle_glyph
    TopicPage.Part.Library -> R.drawable.library_glyph
    TopicPage.Part.Works -> R.drawable.book_outline
  }

/** How much a part holds, after its name ("Library 332"); none for the overview. */
private fun count(page: TopicPage, part: TopicPage.Part): Int? =
  when (part) {
    TopicPage.Part.Overview -> null
    TopicPage.Part.Library -> page.statements
    TopicPage.Part.Works -> page.filed.size
  }

/** A kind of work as the menu names it. */
private fun formatTitle(format: String): Int =
  when (format) {
    "book" -> R.string.books
    "document" -> R.string.appendices
    "recording" -> R.string.recordings
    "newsletter" -> R.string.newsletters
    "article" -> R.string.articles
    "scripture" -> R.string.scripture
    else -> R.string.elsewhere
  }
