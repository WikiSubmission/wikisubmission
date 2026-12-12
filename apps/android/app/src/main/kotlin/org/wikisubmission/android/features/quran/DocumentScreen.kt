package org.wikisubmission.android.features.quran

import org.wikisubmission.android.app.Route
import org.wikisubmission.android.design.MenuWidth
import org.wikisubmission.android.design.MenuRow
import org.wikisubmission.android.features.history.ReadingVisit
import org.wikisubmission.android.features.history.Reach
import org.wikisubmission.android.features.history.HistoryKind
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.calculateEndPadding
import androidx.compose.foundation.layout.calculateStartPadding
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.getValue
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.Popover
import org.wikisubmission.android.design.PopoverHeight
import org.wikisubmission.android.design.PopoverWidth
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.android.design.floatingGlass
import org.wikisubmission.android.design.rowPress
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * The introduction or an appendix, read as the site sets it (`document-body.tsx`) and the iOS
 * app's `DocumentView`: it opens on its cover as a sura does (`CoverHead`), its title the door to
 * every document and "Appendix 19 · 12 min read" beneath; then headings centered, prose, a display
 * line set apart, lists with their markers and leaders, scripture quoted inset, notes between
 * rules, tables ruled in hairlines, figures at their width, a divider (`DocBlockView`); and at its
 * foot the document before and after. `block` is where a link lands. The bar keeps an appendix,
 * shares the document's page and opens the printed original.
 */
@Composable
fun DocumentScreen(
  key: String,
  block: Int?,
  catalog: Catalog,
  bookmarks: Bookmarks,
  onBack: () -> Unit,
  onDocument: (String) -> Unit,
) {
  val reads = catalog.reads ?: return
  val documents by catalog.documents.collectAsStateWithLifecycle()
  val all = (documents as? Load.Ready)?.value.orEmpty()
  val document = all.firstOrNull { it.key == key }
  val appendix = BookDocument.appendixOf(key)
  var attempt by remember { mutableIntStateOf(0) }
  val blocks by produceState<Load<List<DocBlock>>>(Load.Waiting, key, attempt) {
    value = Load.Waiting
    value = Load.of { reads.blocks(key) }
  }
  val pdf by produceState<String?>(null, key) { value = runCatching { reads.pdf(key) }.getOrNull() }
  val overview by produceState<org.wikisubmission.android.features.search.Overview?>(null, key) { value = runCatching { reads.overview(key) }.getOrNull() }
  LaunchedEffect(Unit) { catalog.loadDocuments() }

  val list = rememberLazyListState()
  // Read as history counts reading, how far by the scroll.
  ReadingVisit(
    if (appendix == null) HistoryKind.Introduction else HistoryKind.Appendix,
    appendix?.toString() ?: "introduction",
    reach = {
      val info = list.layoutInfo
      val total = info.totalItemsCount
      if (blocks !is Load.Ready || total == 0) null
      else if (!list.canScrollForward) Reach(1.0)
      else Reach((list.firstVisibleItemIndex.toDouble() / total).coerceIn(0.0, 1.0))
    },
  )
  val density = LocalDensity.current
  var barFoot by remember { mutableIntStateOf(0) }
  val headHeight = remember { mutableIntStateOf(0) }
  val overCover by remember(list, blocks) {
    derivedStateOf {
      if (blocks !is Load.Ready) return@derivedStateOf false
      val head = list.layoutInfo.visibleItemsInfo.firstOrNull() ?: return@derivedStateOf false
      head.index == 0 && head.offset + headHeight.value > barFoot
    }
  }
  // Landed once: a turn of the screen keeps the reader's own place, not the link's.
  var landed by rememberSaveable(key) { mutableStateOf(false) }
  LaunchedEffect(blocks) {
    val ready = (blocks as? Load.Ready)?.value ?: return@LaunchedEffect
    if (landed) return@LaunchedEffect
    landed = true
    val at = block?.let { b -> ready.indexOfFirst { it.position == b } }?.takeIf { it >= 0 } ?: return@LaunchedEffect
    // The head is the list's first item, so a block stands one after its place, at the bar's foot.
    list.scrollToItem(at + 1, -(barFoot + with(density) { WSTokens.Space.sm.roundToPx() }))
  }

  val name = document?.let { name(it) } ?: appendix?.let { stringResource(R.string.appendix_number, it) } ?: stringResource(R.string.introduction)
  RoomScaffold(
    bar = {
      StackBar(
        onBack,
        title = { RoleText(name, WSTokens.Role.label, Modifier.semantics { heading() }, maxLines = 1) },
        actions = { DocumentActions(key, appendix, document, name, pdf, overview, bookmarks) },
        overCover = overCover,
      )
    },
  ) { bars ->
    barFoot = with(density) { bars.calculateTopPadding().roundToPx() }
    LoadView(blocks, retry = { attempt++ }, Modifier.padding(top = bars.calculateTopPadding())) { text ->
      val direction = LocalLayoutDirection.current
      LazyColumn(
        state = list,
        contentPadding =
          PaddingValues(
            start = bars.calculateStartPadding(direction),
            end = bars.calculateEndPadding(direction),
            bottom = bars.calculateBottomPadding() + WSTokens.Space.xl,
          ),
      ) {
        item(key = "head") {
          Box(Modifier.onSizeChanged { headHeight.intValue = it.height }.padding(bottom = WSTokens.Space.lg + WSTokens.Space.md)) {
            CoverHead(
              visual = key,
              tone = appendix?.let(ChapterTone::tone) ?: WSTokens.Color.tilePlum,
              name = document?.title ?: name,
              subtitle = null,
              facts = facts(appendix, text),
              label = stringResource(R.string.choose_another_document, document?.title ?: name),
            ) { open, close -> DocumentChooser(open, close, key, all, onDocument) }
          }
        }
        itemsIndexed(text, key = { _, b -> b.position }) { index, b ->
          Measure(Modifier.padding(top = room(text, index))) { DocBlockView(b) }
        }
        item(key = "steps") { Measure { DocumentSteps(key, all, onDocument) } }
      }
    }
  }
}

/** The reading measure, centered, within the page's margins. */
@Composable
private fun Measure(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
  Box(Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.pageMargin).then(modifier), contentAlignment = Alignment.TopCenter) {
    Box(Modifier.widthIn(max = WSTokens.Screen.reading).fillMaxWidth()) { content() }
  }
}

/** "Appendix 19" or "Introduction". */
@Composable
fun name(document: BookDocument): String =
  document.appendixNumber?.let { stringResource(R.string.appendix_number, it) } ?: stringResource(R.string.introduction)

/** "Appendix 19 · 12 min read", or the introduction's time alone, at a reader's pace. */
@Composable
private fun facts(appendix: Int?, blocks: List<DocBlock>): String {
  val minutes = maxOf(1, Math.round(blocks.sumOf { it.words() } / WORDS_A_MINUTE).toInt())
  return listOfNotNull(appendix?.let { stringResource(R.string.appendix_number, it) }, stringResource(R.string.minutes_read, minutes)).joinToString(" · ")
}

private const val WORDS_A_MINUTE = 230.0

/**
 * The room above a block, as the site's document rules give it: a section's head stands a
 * section's gap above and close to what it heads, a subhead closer still; a caption sits with the
 * table it names; the rest a step apart.
 */
private fun room(blocks: List<DocBlock>, index: Int) =
  if (index == 0) {
    WSTokens.Space.xs * 0
  } else {
    val shape = blocks[index].shape
    val before = blocks[index - 1].shape
    when {
      before == "heading" -> WSTokens.Space.sm
      before == "subheading" -> WSTokens.Space.xs
      before == "caption" && shape == "table" -> WSTokens.Space.sm
      shape == "heading" -> WSTokens.Space.lg
      else -> WSTokens.Space.md
    }
  }

/**
 * Keep an appendix, share the document's page, and under More, as the iOS app's menu: Overview,
 * which opens the chat on the question it answers with the overview as the answer, and the
 * printed original, each where there is one.
 */
@Composable
private fun DocumentActions(
  key: String,
  appendix: Int?,
  document: BookDocument?,
  name: String,
  pdf: String?,
  overview: org.wikisubmission.android.features.search.Overview?,
  bookmarks: Bookmarks,
) {
  val context = LocalContext.current
  val list by bookmarks.list.collectAsStateWithLifecycle()
  val added = LocalBookmarkAdded.current
  if (appendix != null) {
    val kept = list.any { it.kind == Bookmark.Kind.Appendix && it.ref == appendix.toString() }
    BarGlyph(
      if (kept) R.drawable.bookmark else R.drawable.bookmark_outline,
      stringResource(if (kept) R.string.remove_bookmark else R.string.bookmark_add),
    ) { if (bookmarks.toggle(Bookmark.Kind.Appendix, appendix.toString())) added?.invoke(null) }
  }
  // The address comes from the key, so it is right before the documents have loaded.
  val path = appendix?.let { "quran/appendices/$it" } ?: "quran/introduction"
  val subject = document?.let { stringResource(R.string.document_subject, name, it.title) } ?: name
  BarGlyph(R.drawable.share, stringResource(R.string.share)) {
    val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "${AppConfig.siteUrl.trimEnd('/')}/$path").putExtra(Intent.EXTRA_SUBJECT, subject)
    context.startActivity(Intent.createChooser(send, null))
  }
  val route = LocalOpen.current
  val asked = overview?.takeIf { route != null }
  if (asked != null || pdf != null) {
    var more by remember { mutableStateOf(false) }
    // The question the overview answers, as the site asks it.
    val question =
      when {
        appendix == null -> stringResource(R.string.overview_introduction)
        document?.title != null -> stringResource(R.string.overview_appendix_titled, appendix, document.title)
        else -> stringResource(R.string.overview_appendix, appendix)
      }
    Box {
      BarGlyph(R.drawable.more_horiz, stringResource(R.string.more)) { more = true }
      Popover(more, onClose = { more = false }, width = MenuWidth, trailing = true) {
        if (asked != null && route != null) {
          MenuRow(stringResource(R.string.overview), R.drawable.sparkle_glyph, onClick = {
            more = false
            route(Route.Chat(scope = "everything", typing = true, opening = asked.opening(question)))
          })
        }
        if (pdf != null) {
          MenuRow(stringResource(R.string.open_pdf), R.drawable.document_glyph, onClick = {
            more = false
            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(pdf)))
          })
        }
      }
    }
  }
}

/** Every document, to choose one from where this one's name stands: its number, its title, a check on this one. */
@Composable
private fun DocumentChooser(open: Boolean, close: () -> Unit, current: String, documents: List<BookDocument>, choose: (String) -> Unit) {
  Popover(open, onClose = close, width = PopoverWidth) {
    LazyColumn(Modifier.heightIn(max = PopoverHeight), state = rememberLazyListState(maxOf(0, documents.indexOfFirst { it.key == current } - 4))) {
      itemsIndexed(documents, key = { _, d -> d.key }) { _, document ->
        val here = document.key == current
        Row(
          Modifier.fillMaxWidth()
            .rowPress(bleeds = false) {
              close()
              if (!here) choose(document.key)
            }
            .semantics { selected = here }
            .heightIn(min = WSTokens.Space.hit)
            .padding(horizontal = WSTokens.Space.md),
          horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
          verticalAlignment = Alignment.CenterVertically,
        ) {
          RoleText(document.appendixNumber?.toString().orEmpty(), WSTokens.Role.subhead, Modifier.widthIn(min = WSTokens.Space.lg), tone = WSTokens.Color.ink3, features = TABULAR)
          RoleText(document.title, WSTokens.Role.label, Modifier.weight(1f), maxLines = 1)
          if (here) Icon(painterResource(R.drawable.check), contentDescription = null, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink1.color)
        }
      }
    }
  }
}

/**
 * What follows a document, at its foot, as the iOS app's `DocumentSteps`: the document before and
 * the one after in the book's order, the introduction leading into Appendix 1. Two capsules of one
 * width, "Previous" or "Next" small above the document's name, the chevron on the side it leads;
 * the title is left to the spoken label, since appendix titles run long.
 */
@Composable
private fun DocumentSteps(key: String, documents: List<BookDocument>, open: (String) -> Unit) {
  val index = documents.indexOfFirst { it.key == key }
  if (index < 0) return
  val previous = documents.getOrNull(index - 1)
  val next = documents.getOrNull(index + 1)
  if (previous == null && next == null) return
  Row(Modifier.fillMaxWidth().padding(top = WSTokens.Space.xl), horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    if (previous != null) Step(previous, back = true, Modifier.weight(1f), open) else Spacer(Modifier.weight(1f))
    if (next != null) Step(next, back = false, Modifier.weight(1f), open) else Spacer(Modifier.weight(1f))
  }
}

@Composable
private fun Step(document: BookDocument, back: Boolean, modifier: Modifier, open: (String) -> Unit) {
  val name = name(document)
  val label = stringResource(if (back) R.string.previous_document else R.string.next_document, name, document.title)
  Row(
    modifier.clip(CircleShape)
      .floatingGlass(CircleShape)
      .clickable(role = Role.Button) { open(document.key) }
      .semantics(mergeDescendants = true) { contentDescription = label }
      .heightIn(min = WSTokens.Space.hitLg)
      .padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.xs),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs, if (back) Alignment.Start else Alignment.End),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    if (back) Icon(painterResource(R.drawable.chevron_back), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink1.color)
    Column(horizontalAlignment = if (back) Alignment.Start else Alignment.End) {
      RoleText(stringResource(if (back) R.string.previous else R.string.next), WSTokens.Role.caption, tone = WSTokens.Color.ink3)
      RoleText(name, WSTokens.Role.labelSm, weight = FontWeight.SemiBold, maxLines = 1)
    }
    if (!back) Icon(painterResource(R.drawable.chevron_forward), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink1.color)
  }
}
