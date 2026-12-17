package org.wikisubmission.android.features.library

import org.wikisubmission.android.features.quran.LocalBookmarkAdded
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Environment
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.runtime.CompositionLocalProvider
import java.io.File
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.app.Route
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.Lede
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.Popover
import org.wikisubmission.android.design.Remote
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.android.design.pageHead
import org.wikisubmission.android.design.ChoiceRow
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.android.design.rememberRemoteImage
import org.wikisubmission.android.design.rowPress
import org.wikisubmission.android.features.assistant.aiText
import org.wikisubmission.android.features.history.HistoryKind
import org.wikisubmission.android.features.history.LocalVisits
import org.wikisubmission.android.features.history.Reach
import org.wikisubmission.android.features.history.ReadingVisit
import org.wikisubmission.android.features.history.countsReading
import org.wikisubmission.android.features.player.PlayItem
import org.wikisubmission.android.features.player.Player
import org.wikisubmission.android.features.quran.Bookmark
import org.wikisubmission.android.features.quran.Bookmarks
import org.wikisubmission.android.features.quran.Citations
import org.wikisubmission.android.features.quran.LocalOpen
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/** A work's page as it was read: its row, files, topics, first run of text, contents and record. */
data class Study(
  val work: Work,
  val resources: List<WorkResource>,
  val topics: List<WorkTopic>,
  val reader: ScriptureRef?,
  val text: List<WorkTextPart>,
  val outline: List<WorkOutlineEntry>,
  val poster: String?,
  val details: WorkDetails?,
) {
  val kept: List<WorkResource> get() = resources.filter { it.isKept }
  val hosted: WorkResource? get() = kept.firstOrNull { it.kind == "video" } ?: kept.firstOrNull { it.kind == "audio" }
  val pdf: WorkResource? get() = kept.firstOrNull { it.kind == "pdf" }

  /** Whether the work itself is played or drawn on the page, rather than only led to from it. */
  val shown: Boolean get() = hosted != null || pdf != null

  /** Where the article's parts begin in the page's list: after the head, and the lead and the issue it has. */
  val articleStart: Int get() = 1 + listOf(shown, !details?.articles.isNullOrEmpty()).count { it }

  /** The files offered to download: every one kept, but the PDF read in place where nothing plays. */
  val downloads: List<WorkResource> get() = if (hosted == null) kept.filter { it.id != pdf?.id } else kept
  val links: List<WorkResource> get() = resources.filter { it.link != null }

  /** Only text read from a page of prose is shown: a post's, or an issue's pages where it has no PDF. */
  val prose: Boolean
    get() = when (text.firstOrNull()?.locationKind) {
      "paragraph" -> true
      "page" -> pdf == null
      else -> false
    }

  companion object {
    suspend fun read(reads: LibraryReads, slug: String): Study? = coroutineScope {
      val work = reads.work(slug) ?: return@coroutineScope null
      val resources = async { reads.resources(work.id) }
      val topics = async { runCatching { reads.topics(work.id) }.getOrDefault(emptyList()) }
      val reader = async { runCatching { reads.reader(work.id) }.getOrNull() }
      val text = async { runCatching { reads.text(work.id) }.getOrDefault(emptyList()) }
      val outline = async { runCatching { reads.outline(work.id) }.getOrDefault(emptyList()) }
      val extras = async { if (work.format == "recording") runCatching { reads.extras(listOf(work.id)) }.getOrDefault(WorkExtras()) else WorkExtras() }
      val details = async { runCatching { reads.details(work.id) }.getOrNull() }
      Study(work, resources.await(), topics.await(), reader.await(), text.await(), outline.await(), extras.await().covers[work.id], details.await())
    }
  }
}

/**
 * A work of the Library, by its slug, as the iOS app's `WorkView` and the site's work page lead: the
 * title, its credit and year, its about, and its topics closing the head; then the work itself, a recording played in the app's one
 * player from the moment a citation names, a PDF read in place at the page a citation names and
 * whole from Open the PDF; then the actions; what an issue holds; the text where it was
 * read from a page of prose, or a long work's contents; then what the Library knows of it.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun WorkScreen(
  reads: LibraryReads,
  player: Player,
  bookmarks: Bookmarks,
  slug: String,
  page: Int?,
  at: Int?,
  part: Int?,
  onBack: () -> Unit,
  onVerse: (VerseKey) -> Unit,
  onNowPlaying: () -> Unit,
  onSection: (String, String?) -> Unit,
  onPage: (WorkOutlineEntry) -> Unit,
) {
  val context = LocalContext.current
  val open = LocalOpen.current
  val scope = rememberCoroutineScope()
  var tries by remember { mutableIntStateOf(0) }
  // Read again as a newer copy of the Library comes down, the page standing as it was meanwhile.
  val revision by reads.revision.collectAsStateWithLifecycle()
  val load by produceState<Load<Study?>>(Load.Waiting, slug, tries, revision) {
    val fresh = Load.of { Study.read(reads, slug) }
    if (fresh is Load.Ready || value !is Load.Ready) value = fresh
  }
  val study = (load as? Load.Ready)?.value
  var pdfPage by remember { mutableIntStateOf(page ?: 1) }
  var pdfFile by remember { mutableStateOf<File?>(null) }
  var showsPdf by remember { mutableStateOf(false) }
  var elsewhere by remember { mutableStateOf(false) }
  var parts by remember(study) { mutableStateOf(study?.text.orEmpty()) }
  var textDone by remember(study) { mutableStateOf((study?.text?.size ?: 0) < LibraryReads.RUN) }
  var fetching by remember { mutableStateOf(false) }
  val list = rememberLazyListState()
  val folded by remember { derivedStateOf { list.firstVisibleItemIndex > 0 } }
  val kept by bookmarks.list.collectAsState()
  val bookmarked = kept.any { it.kind == Bookmark.Kind.Work && it.ref == slug }
  val playing by player.now.collectAsState()
  val clock by player.clock.collectAsState()
  val live = study != null && playing.current?.id == "work:${study.work.id}"

  // Read as history counts reading: how far by its recording's moment or its PDF's page.
  ReadingVisit(
    HistoryKind.Work,
    slug,
    reach = {
      val (elapsed, duration) = clock
      when {
        live && duration > 0 -> Reach(elapsed / duration, "t:${elapsed.toInt()}")
        study?.pdf != null -> Reach(null, "page:$pdfPage")
        else -> null
      }
    },
    listening = { live && playing.playing },
  )

  suspend fun loadMore() {
    val s = study ?: return
    val last = parts.lastOrNull() ?: return
    if (textDone || fetching) return
    fetching = true
    val next = runCatching { reads.text(s.work.id, after = last.position) }.getOrNull()
    if (next != null) {
      parts = parts + next
      if (next.size < LibraryReads.RUN) textDone = true
    }
    fetching = false
  }

  // The part a citation names: for a work read by its contents the page holding it, else the text
  // read on until it holds the part, then scrolled to it.
  LaunchedEffect(study) {
    val s = study ?: return@LaunchedEffect
    if (part == null || !s.prose) return@LaunchedEffect
    if (s.outline.isNotEmpty()) {
      (s.outline.lastOrNull { it.position <= part } ?: s.outline.first()).let(onPage)
      return@LaunchedEffect
    }
    while (!textDone && (parts.lastOrNull()?.position ?: Int.MAX_VALUE) < part) {
      val held = parts.size
      loadMore()
      if (parts.size == held) break
    }
    val index = parts.indexOfFirst { it.position >= part }
    if (index >= 0) list.animateScrollToItem(index + s.articleStart)
  }

  fun play(file: WorkResource, s: Study) {
    val moment = at?.toDouble()
    if (live) {
      player.toggle()
      return
    }
    player.play(listOf(PlayItem("work:${s.work.id}", s.work.title, s.work.credited.orEmpty(), file.fileUrl(s.work.title), s.work.shelfTitle, s.poster, video = file.kind == "video")))
    if (moment != null) player.seek(moment)
  }

  val added = LocalBookmarkAdded.current
  RoomScaffold(
    bar = {
      StackBar(
        onBack,
        title = { if (folded) RoleText(study?.work?.title.orEmpty(), WSTokens.Role.label, maxLines = 1) },
        actions = {
          BarGlyph(if (bookmarked) R.drawable.bookmark else R.drawable.bookmark_outline, stringResource(if (bookmarked) R.string.bookmark_remove else R.string.bookmark_add)) {
            if (bookmarks.toggle(Bookmark.Kind.Work, slug)) added?.invoke(null)
          }
          BarGlyph(R.drawable.share, stringResource(R.string.share)) {
            val address = study?.work?.address ?: return@BarGlyph
            context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, address), null))
          }
        },
      )
    },
  ) { bars ->
    LoadView(load, retry = { tries++ }, Modifier.fillMaxSize().padding(bars)) { found ->
      if (found == null) {
        EmptyState(stringResource(R.string.lib_no_work), Modifier.padding(WSTokens.Space.lg))
        return@LoadView
      }
      val work = found.work
      val margin = Modifier.padding(horizontal = WSTokens.Space.pageMargin)
      // The work itself first, then the actions in a row that scrolls.
      val lead: @Composable () -> Unit = {
        Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
          val hosted = found.hosted
          val pdf = found.pdf
          when {
            hosted != null && hosted.kind == "video" -> Box(margin) { VideoLead(found.poster, live) { if (live) onNowPlaying() else { play(hosted, found); onNowPlaying() } } }
            hosted != null -> Box(margin) { RecordingLead(work, live, playing.playing, playing.loading) { play(hosted, found) } }
            pdf != null -> Box(margin) { WorkPdf(pdf.fileUrl(work.title), pdfPage, { pdfPage = it }, { pdfFile = it }) }
          }
          Row(
            Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = WSTokens.Space.pageMargin),
            horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
          ) {
            val reader = found.reader
            when {
              reader != null -> GlassAction(stringResource(R.string.lib_read_reader), R.drawable.book, {
                open?.invoke(if (reader is ScriptureRef.Sura) Route.Sura(reader.chapter) else Route.Document((reader as ScriptureRef.Document).number.takeIf { it > 0 }))
              }, tone = WSTokens.Color.accent)
              found.hosted == null && found.pdf != null ->
                GlassAction(stringResource(R.string.open_pdf), R.drawable.document_glyph, { showsPdf = true }, tone = WSTokens.Color.accent, enabled = pdfFile != null)
              found.hosted == null && found.links.isNotEmpty() -> {
                val first = found.links.first()
                GlassAction(first.linkLabel ?: stringResource(R.string.lib_alternative), R.drawable.open_external_glyph, { context.view(first.link!!) }, tone = WSTokens.Color.accent)
              }
            }
            // A conversation about this one work, the answers drawn from it alone, as the site's.
            if (work.aiAllowed == true && open != null) {
              GlassAction(stringResource(R.string.ask), R.drawable.sparkle_glyph, {
                open(Route.Chat(typing = true, work = work.id, workTitle = work.title))
              })
            }
            for (file in found.downloads) {
              GlassAction(downloadLabel(file, found.downloads), R.drawable.download_glyph, { context.download(file.fileUrl(work.title), work.title) })
            }
            if (found.links.isNotEmpty() && (found.hosted != null || found.pdf != null || found.reader != null)) {
              Box {
                GlassAction(stringResource(R.string.lib_also_at), R.drawable.more_horiz, { elsewhere = true })
                Popover(elsewhere, onClose = { elsewhere = false }, width = WSTokens.Screen.sidebar * 1.4f) {
                  Column {
                    for (link in found.links) {
                      val label = link.linkLabel ?: stringResource(R.string.lib_alternative)
                      ChoiceRow(label, false, onClick = { elsewhere = false; context.view(cited(link.link!!, link.kind, at)) })
                    }
                  }
                }
              }
            }
          }
        }
      }
      Citations(onVerse = onVerse) {
        LazyColumn(
          Modifier.fillMaxSize().countsReading(LocalVisits.current),
          state = list,
          contentPadding = bars,
          // A part of the text a step from the next, as an article's paragraphs; a section of the
          // page the larger step from the one before (`section`).
          verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
        ) {
          item(key = "head") {
            Column(Modifier.pageHead(), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
              WorkHead(work, margin)
              // Where nothing is played or drawn here, its ways in stand under the title, as on the site.
              if (!found.shown) lead()
              // Its topics close the head, each opening its own page: chips say what they are, so
              // they carry no title.
              if (found.topics.isNotEmpty()) {
                val named = stringResource(R.string.lib_topics)
                FlowRow(
                  margin.semantics { contentDescription = named },
                  horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
                  verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
                ) {
                  for (topic in found.topics) GlassAction(topic.title, null, { open?.invoke(Route.Topic(topic.slug)) })
                }
              }
            }
          }
          if (found.shown) item(key = "lead") { lead() }
          found.details?.articles?.takeIf { it.isNotEmpty() }?.let { articles ->
            item(key = "issue") { Section {
              Facts(stringResource(R.string.lib_in_issue), margin) {
                articles.mapIndexed { i, article ->
                  @Composable {
                    ArticleRow(article, opens = found.pdf != null) {
                      pdfPage = article.page
                      if (pdfFile != null) showsPdf = true
                    }
                  }
                }
              }
            } }
          }
          if (found.prose && found.outline.isNotEmpty()) {
            item(key = "contents") { Section { WorkContents(found.outline, margin, onPage) } }
          } else if (found.prose) {
            itemsIndexed(parts, key = { _, p -> p.id }) { index, p ->
              ArticlePart(parts, index, margin)
              if (index == parts.lastIndex && !textDone) LaunchedEffect(parts.size) { loadMore() }
            }
          }
          item(key = "about") { Section { Facts(stringResource(R.string.lib_about), margin) { aboutFacts(found, onSection) } } }
          item(key = "ids") { Section { Facts(stringResource(R.string.lib_identifiers), margin) { identifierFacts(found) } } }
        }
      }
    }
  }
  val file = pdfFile
  if (showsPdf && file != null && study != null) {
    Sheet(onDismiss = { showsPdf = false }, detents = Detents.Large) {
      SheetBar(
        study.work.title,
        leading = { BarGlyph(R.drawable.close, stringResource(R.string.close)) { showsPdf = false } },
        trailing = { BarGlyph(R.drawable.share, stringResource(R.string.share)) { scope.launch { context.shareFile(file, study.work.title) } } },
      )
      Box(Modifier.fillMaxSize().background(WSTokens.Color.band.color)) { PdfView(file, pdfPage, { pdfPage = it }) }
    }
  }
}

/** A section of the page, set the larger step below what comes before it. */
@Composable
private fun Section(content: @Composable () -> Unit) {
  Box(Modifier.padding(top = WSTokens.Space.lg - WSTokens.Space.md)) { content() }
}

/**
 * The title, then one line beneath it (`Lede`), as the site's: an article's byline; any other
 * work's about, or where it has none its credit and year, which About this work gives either way.
 */
@Composable
private fun WorkHead(work: Work, margin: Modifier) {
  val article = work.format == "article"
  val line = if (article) listOf(work.credit(), kindName(work.format), work.date).filter { it.isNotEmpty() }.joinToString(" · ")
  else listOf(work.credit(), work.year.orEmpty()).filter { it.isNotEmpty() }.joinToString(", ")
  val about = if (article) "" else work.description.orEmpty()
  Column(margin, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    RoleText(work.title, WSTokens.Role.title, Modifier.semantics { heading() })
    about.ifEmpty { line }.ifEmpty { null }?.let { Lede(it) }
  }
}

/** A video kept here as its picture at 16:9 with the play glyph; it plays in the app's one player. */
@Composable
private fun VideoLead(poster: String?, live: Boolean, onPlay: () -> Unit) {
  val image by rememberRemoteImage(poster)
  val shape = RoundedCornerShape(WSTokens.Radius.card)
  Box(
    Modifier.fillMaxWidth().aspectRatio(WSTokens.Aspect.video).clip(shape).then(if (poster == null) Modifier.glassSurface() else Modifier.background(WSTokens.Color.card.color))
      .rowPress(bleeds = false, onClick = onPlay),
    contentAlignment = Alignment.Center,
  ) {
    (image as? Remote.Loaded)?.let {
      Image(it.image, contentDescription = null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
      Box(Modifier.fillMaxSize().background(WSTokens.Color.scrim.color))
    }
    PlayDisc(if (live) R.drawable.chevron_up else R.drawable.play_glyph, stringResource(if (live) R.string.lib_open_player else R.string.play), onPlay)
  }
}

/** The play glyph on the accent, as the mini player draws its own. */
@Composable
private fun PlayDisc(glyph: Int, label: String, onClick: () -> Unit) {
  Box(
    Modifier.size(WSTokens.Space.hit).clip(CircleShape).background(WSTokens.Color.tinted.color).rowPress(bleeds = false, onClick = onClick)
      .semantics(mergeDescendants = true) {},
    contentAlignment = Alignment.Center,
  ) {
    Icon(painterResource(glyph), contentDescription = label, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.accentInk.color)
  }
}

/** An audio recording kept here, as a card that plays in the app's one player. */
@Composable
private fun RecordingLead(work: Work, live: Boolean, playing: Boolean, loading: Boolean, onPlay: () -> Unit) {
  Row(Modifier.fillMaxWidth().glassSurface().padding(WSTokens.Space.md), horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md), verticalAlignment = Alignment.CenterVertically) {
    PlayDisc(if (live && playing) R.drawable.pause_glyph else R.drawable.play_glyph, stringResource(if (live && playing) R.string.pause else R.string.play), onPlay)
    Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 3)) {
      RoleText(stringResource(R.string.lib_recording), WSTokens.Role.label)
      val state = when {
        !live -> work.credit()
        loading -> stringResource(R.string.lib_loading)
        playing -> stringResource(R.string.playing)
        else -> stringResource(R.string.lib_paused)
      }
      RoleText(state, WSTokens.Role.subhead, tone = if (live) WSTokens.Color.accent else WSTokens.Color.ink3)
    }
  }
}

/** A line of what the Library knows of a work; `wide` sets the value under the name, selectable. */
private data class Fact(val name: String, val value: String, val wide: Boolean = false, val open: (() -> Unit)? = null)

@Composable
private fun aboutFacts(study: Study, onSection: (String, String?) -> Unit): List<@Composable () -> Unit> {
  val work = study.work
  val details = study.details
  val facts = mutableListOf(Fact(stringResource(R.string.lib_kind_label), kindName(work.format)))
  work.author?.ifEmpty { null }?.let { facts += Fact(stringResource(if (details?.authorsOnly == false) R.string.lib_credits else R.string.lib_author), it) }
  details?.editor?.let { facts += Fact(stringResource(R.string.lib_editor), it) }
  work.publisher?.ifEmpty { null }?.let { facts += Fact(stringResource(R.string.lib_publisher), it) }
  if (work.date.isNotEmpty()) facts += Fact(stringResource(R.string.lib_published), work.date)
  work.shelfTitle?.ifEmpty { null }?.let { shelf ->
    val section = work.sectionSlug
    val series = if (work.shelfSlug == section) null else work.shelfSlug
    facts += Fact(stringResource(R.string.lib_collection), shelf, open = section?.let { { onSection(it, series) } })
  }
  when (details?.authority) {
    "scripture" -> R.string.lib_scripture_standing
    "primary" -> R.string.lib_primary
    "secondary" -> R.string.lib_secondary
    else -> null
  }?.let { facts += Fact(stringResource(R.string.lib_standing), stringResource(it)) }
  for (file in study.kept) {
    val value = listOf(file.mediaName, file.size).filter { it.isNotEmpty() }.joinToString(", ")
    if (value.isEmpty()) continue
    facts += Fact(if (study.kept.size > 1 && file.label.isNotEmpty()) file.label else stringResource(R.string.lib_file), value)
  }
  return facts.map { fact -> @Composable { FactRow(fact) } }
}

@Composable
private fun identifierFacts(study: Study): List<@Composable () -> Unit> {
  val work = study.work
  val facts = mutableListOf(Fact(stringResource(R.string.lib_address), work.address, wide = true), Fact(stringResource(R.string.lib_id), work.id, wide = true))
  for (file in study.kept) {
    val named = study.kept.size > 1 && file.label.isNotEmpty()
    facts += Fact(if (named) stringResource(R.string.lib_named_address, file.label) else stringResource(R.string.lib_file_address), file.fileUrl(work.title), wide = true)
    file.fileHash?.ifEmpty { null }?.let { facts += Fact(if (named) stringResource(R.string.lib_named_sha, file.label) else stringResource(R.string.lib_sha), it, wide = true) }
  }
  return facts.map { fact -> @Composable { FactRow(fact) } }
}

/** Facts under their heading, as rows on a card divided by hairlines. */
@Composable
private fun Facts(title: String, margin: Modifier, rows: @Composable () -> List<@Composable () -> Unit>) {
  Column(margin, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    RoleText(title, WSTokens.Role.label, Modifier.semantics { heading() })
    Column(Modifier.fillMaxWidth().glassSurface()) {
      rows().forEachIndexed { index, row ->
        if (index > 0) HorizontalDivider(Modifier.padding(start = WSTokens.Space.md), thickness = WSTokens.hairline, color = WSTokens.Color.hairline1.color)
        row()
      }
    }
  }
}

@Composable
private fun FactRow(fact: Fact) {
  val row = Modifier.fillMaxWidth().then(fact.open?.let { Modifier.rowPress(bleeds = false, onClick = it) } ?: Modifier)
    .heightIn(min = WSTokens.Space.hit).padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.sm)
  if (fact.wide) {
    Column(row.semantics(mergeDescendants = true) {}, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 3)) {
      RoleText(fact.name, WSTokens.Role.label, weight = FontWeight.Normal)
      SelectionContainer { RoleText(fact.value, WSTokens.Role.subhead, tone = WSTokens.Color.ink3) }
    }
  } else {
    Row(row.semantics(mergeDescendants = true) {}, horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm), verticalAlignment = Alignment.CenterVertically) {
      RoleText(fact.name, WSTokens.Role.label, weight = FontWeight.Normal)
      RoleText(fact.value, WSTokens.Role.subhead, Modifier.weight(1f), tone = WSTokens.Color.ink3, align = TextAlign.End)
      if (fact.open != null) Icon(painterResource(R.drawable.chevron_forward), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
    }
  }
}

/** An article an issue lists: its title with who wrote it, and the page it starts on. */
@Composable
private fun ArticleRow(article: WorkDetails.Article, opens: Boolean, onClick: () -> Unit) {
  Row(
    Modifier.fillMaxWidth().then(if (opens) Modifier.rowPress(bleeds = false, onClick = onClick) else Modifier)
      .heightIn(min = WSTokens.Space.hit).padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.sm).semantics(mergeDescendants = true) {},
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 3)) {
      RoleText(article.title, WSTokens.Role.label, weight = FontWeight.Normal)
      if (article.author.isNotEmpty()) RoleText(article.author, WSTokens.Role.subhead, tone = WSTokens.Color.ink3)
    }
    RoleText(stringResource(R.string.lib_page, article.page), WSTokens.Role.subhead, tone = WSTokens.Color.ink3, features = "tnum")
    if (opens) Icon(painterResource(R.drawable.chevron_forward), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
  }
}

/** A long work's contents, a card a chapter with its pages, each a row that opens that page alone. */
@Composable
fun WorkContents(outline: List<WorkOutlineEntry>, margin: Modifier, onPage: (WorkOutlineEntry) -> Unit) {
  Column(margin, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
    for ((head, pages) in WorkOutlineEntry.chapters(outline)) {
      Column(Modifier.fillMaxWidth().glassSurface()) {
        (listOf(head) + pages).forEachIndexed { index, entry ->
          if (index > 0) HorizontalDivider(Modifier.padding(start = WSTokens.Space.md), thickness = WSTokens.hairline, color = WSTokens.Color.hairline1.color)
          Row(
            Modifier.fillMaxWidth().rowPress(bleeds = false) { onPage(entry) }.heightIn(min = WSTokens.Space.hit).padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.sm),
            verticalAlignment = Alignment.CenterVertically,
          ) {
            RoleText(entry.title, WSTokens.Role.label, Modifier.weight(1f), weight = FontWeight.Normal)
            Icon(painterResource(R.drawable.chevron_forward), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
          }
        }
      }
    }
  }
}

/**
 * A part of a work read from a page of prose, set as the article it was, as the iOS app's
 * `WorkArticle`: headings, paragraphs, quotations set in from a hairline, list items, tables, and
 * Arabic set right to left; every verse or appendix it names a link, and an address it writes out.
 */
@Composable
fun ArticlePart(parts: List<WorkTextPart>, index: Int, margin: Modifier) {
  val part = parts[index]
  Box(margin.fillMaxWidth()) {
    when (part.shape) {
      WorkTextPart.Shape.Heading ->
        RoleText(
          aiText(part.text, addresses = true),
          when {
            part.level <= 2 -> WSTokens.Role.title
            part.level == 3 -> WSTokens.Role.heading
            else -> WSTokens.Role.label
          },
          Modifier.padding(top = if (index == 0) WSTokens.Space.xs else WSTokens.Space.lg).semantics { heading() },
        )
      WorkTextPart.Shape.Continued -> Unit
      WorkTextPart.Shape.Table -> ArticleTable(part)
      WorkTextPart.Shape.Item ->
        Row(Modifier.padding(start = WSTokens.Space.sm), horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
          RoleText(if (part.ordered) "${ordinal(parts, index)}." else "•", WSTokens.Role.lead, tone = WSTokens.Color.ink3, weight = FontWeight.Normal)
          RoleText(aiText(part.text, addresses = true), WSTokens.Role.lead, weight = FontWeight.Normal)
        }
      else ->
        if (part.hasArabic) {
          Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
            for ((text, arabic) in part.stretches) {
              when {
                arabic -> CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) { RoleText(text, WSTokens.Role.arabic, Modifier.fillMaxWidth()) }
                part.shape == WorkTextPart.Shape.Quote -> Quote(text)
                else -> RoleText(aiText(text, addresses = true), WSTokens.Role.lead, weight = FontWeight.Normal)
              }
            }
          }
        } else if (part.shape == WorkTextPart.Shape.Quote) {
          Quote(part.text)
        } else {
          SelectionContainer { RoleText(aiText(part.text, addresses = true), WSTokens.Role.lead, weight = FontWeight.Normal) }
        }
    }
  }
}

/** An extract: the body in the second ink, set in from a hairline. */
@Composable
private fun Quote(text: String) {
  Row {
    Box(Modifier.size(width = WSTokens.hairline, height = WSTokens.Space.hit).background(WSTokens.Color.hairline1.color))
    RoleText(aiText(text, addresses = true), WSTokens.Role.lead, Modifier.padding(start = WSTokens.Space.md), tone = WSTokens.Color.ink2, weight = FontWeight.Normal)
  }
}

/** A table as print rules one: its head in the label face, a hairline between rows, sideways when wide. */
@Composable
private fun ArticleTable(part: WorkTextPart) {
  val rows = part.rows
  val columns = rows.maxOfOrNull { it.size } ?: 0
  Column(Modifier.horizontalScroll(rememberScrollState()).padding(vertical = WSTokens.Space.xs), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
    rows.forEachIndexed { i, row ->
      Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
        for (k in 0 until columns) {
          RoleText(aiText(row.getOrElse(k) { "" }), if (i < part.head) WSTokens.Role.label else WSTokens.Role.subhead, Modifier.widthIn(max = WSTokens.Screen.sidebar))
        }
      }
      if (i < rows.lastIndex) HorizontalDivider(thickness = WSTokens.hairline, color = WSTokens.Color.hairline1.color)
    }
  }
}

/** An item's number in its list, counted from the first item of its run. */
private fun ordinal(parts: List<WorkTextPart>, index: Int): Int {
  var n = 1
  var i = index - 1
  while (i >= 0 && parts[i].shape == WorkTextPart.Shape.Item && parts[i].ordered) {
    n++
    i--
  }
  return n
}

/** What Download says when a work keeps more than one file (`libraryDownload`). */
@Composable
private fun downloadLabel(file: WorkResource, kept: List<WorkResource>): String {
  if (kept.size == 1) return stringResource(R.string.lib_download)
  val twin = kept.any { it.id != file.id && it.kind == file.kind }
  if (twin && file.label.isNotEmpty()) return stringResource(R.string.lib_download_named, file.label)
  return stringResource(
    when (file.kind) {
      "pdf" -> R.string.lib_download_pdf
      "video" -> R.string.lib_download_video
      "audio" -> R.string.lib_download_recording
      "transcript" -> R.string.lib_download_transcript
      "text" -> R.string.lib_download_text
      else -> R.string.lib_download
    },
  )
}

/** A backup's address at the moment a citation names, where YouTube can open there. */
private fun cited(url: String, kind: String, at: Int?): String {
  if (kind != "video" || at == null) return url
  val host = runCatching { Uri.parse(url).host?.lowercase() }.getOrNull() ?: return url
  if (!host.endsWith("youtube.com") && host != "youtu.be") return url
  val uri = Uri.parse(url)
  val builder = uri.buildUpon().clearQuery()
  for (name in uri.queryParameterNames) if (name != "t") for (value in uri.getQueryParameters(name)) builder.appendQueryParameter(name, value)
  return builder.appendQueryParameter("t", "${at}s").build().toString()
}

private fun Context.view(url: String) {
  runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
}

/** A kept file saved to Downloads by the system, which shows its progress in the notification shade. */
private fun Context.download(url: String, title: String) {
  val name = Uri.parse(url).lastPathSegment ?: title
  val request = DownloadManager.Request(Uri.parse(url))
    .setTitle(title)
    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
    .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
  runCatching { (getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(request) }
}

/** The PDF itself handed on, from the cache through the app's file provider. */
private fun Context.shareFile(file: File, title: String) {
  val uri = runCatching { androidx.core.content.FileProvider.getUriForFile(this, "$packageName.files", file) }.getOrNull() ?: return
  val send = Intent(Intent.ACTION_SEND).setType("application/pdf").putExtra(Intent.EXTRA_STREAM, uri).putExtra(Intent.EXTRA_TITLE, title)
    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
  startActivity(Intent.createChooser(send, title))
}

/**
 * One page of a long work, as the iOS app's `WorkPageView`: the page's title with its chapter, then
 * its text alone; the bar's title opens the contents, and the foot steps to the page before and after.
 */
@Composable
fun WorkPageScreen(reads: LibraryReads, slug: String, start: Int, onBack: () -> Unit, onVerse: (VerseKey) -> Unit) {
  var tries by remember { mutableIntStateOf(0) }
  val found by produceState<Load<Pair<Work, List<WorkOutlineEntry>>?>>(Load.Waiting, slug, tries) {
    value = Load.of { reads.work(slug)?.let { it to reads.outline(it.id) } }
  }
  var position by remember { mutableIntStateOf(start) }
  var contents by remember { mutableStateOf(false) }
  val ready = (found as? Load.Ready)?.value
  val outline = ready?.second.orEmpty()
  val index = outline.indexOfFirst { it.position == position }.coerceAtLeast(0)
  val entry = outline.getOrNull(index)
  val after = outline.getOrNull(index + 1)
  val before = outline.getOrNull(index - 1)
  val chapter = if (entry?.depth == 2) outline.take(index).lastOrNull { it.depth == 1 } else null
  val parts by produceState<Load<List<WorkTextPart>>>(Load.Waiting, ready, position, tries) {
    val work = ready?.first ?: return@produceState
    value = Load.Waiting
    value = Load.of { reads.section(work.id, position, after?.position).filter { it.position != position } }
  }
  ReadingVisit(HistoryKind.Work, slug)
  val list = rememberLazyListState()
  LaunchedEffect(position) { list.scrollToItem(0) }
  RoomScaffold(
    bar = {
      StackBar(onBack, title = {
        Row(Modifier.rowPress(bleeds = false) { contents = true }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
          RoleText(entry?.title.orEmpty(), WSTokens.Role.label, Modifier.weight(1f, fill = false), maxLines = 1)
          Icon(painterResource(R.drawable.chevron_down), contentDescription = stringResource(R.string.lib_contents), Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink1.color)
        }
      })
    },
  ) { bars ->
    LoadView(found, retry = { tries++ }, Modifier.fillMaxSize().padding(bars)) { _ ->
      Citations(onVerse = onVerse) {
        LazyColumn(Modifier.fillMaxSize().countsReading(LocalVisits.current), state = list, contentPadding = bars, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
          item(key = "head") {
            Column(Modifier.pageHead().padding(horizontal = WSTokens.Space.pageMargin), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
              RoleText(entry?.title.orEmpty(), WSTokens.Role.title, Modifier.semantics { heading() })
              chapter?.let { Lede(it.title) }
            }
          }
          when (val now = parts) {
            is Load.Ready -> itemsIndexed(now.value, key = { _, p -> p.id }) { i, _ -> ArticlePart(now.value, i, Modifier.padding(horizontal = WSTokens.Space.pageMargin)) }
            is Load.Failed -> item { EmptyState(stringResource(R.string.lib_pdf_failed)) }
            Load.Waiting -> Unit
          }
          item(key = "steps") {
            Row(Modifier.fillMaxWidth().padding(WSTokens.Space.pageMargin), verticalAlignment = Alignment.CenterVertically) {
              GlassAction(null, R.drawable.chevron_back, { before?.let { position = it.position } }, description = stringResource(R.string.previous), enabled = before != null)
              RoleText(stringResource(R.string.lib_page_of, index + 1, outline.size), WSTokens.Role.caption, Modifier.weight(1f), tone = WSTokens.Color.ink2, align = TextAlign.Center)
              GlassAction(null, R.drawable.chevron_forward, { after?.let { position = it.position } }, description = stringResource(R.string.next), enabled = after != null)
            }
          }
        }
      }
    }
  }
  if (contents) {
    Sheet(onDismiss = { contents = false }) {
      SheetBar(stringResource(R.string.lib_contents), trailing = { BarGlyph(R.drawable.close, stringResource(R.string.close)) { contents = false } })
      LazyColumn(Modifier.fillMaxWidth(), state = rememberLazyListState(initialFirstVisibleItemIndex = index)) {
        itemsIndexed(outline, key = { _, e -> e.position }) { _, e ->
          ChoiceRow(e.title, e.position == position, onClick = { position = e.position; contents = false })
        }
      }
    }
  }
}
