package org.wikisubmission.android.features.library

import androidx.compose.animation.Crossfade
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.Row
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.semantics
import org.wikisubmission.android.app.Route
import org.wikisubmission.android.design.TagPill
import org.wikisubmission.android.features.quran.LocalOpen
import org.wikisubmission.android.R
import org.wikisubmission.android.design.CardShelf
import org.wikisubmission.android.design.MenuRow
import org.wikisubmission.android.design.MenuSection
import org.wikisubmission.android.design.Popover
import org.wikisubmission.android.design.PopoverWidth
import org.wikisubmission.android.design.Remote
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.TileField
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.android.design.rememberRemoteImage
import org.wikisubmission.android.design.rowPress
import org.wikisubmission.android.features.communities.shareLink
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/** Who made a work, else who published it, else that it is not yet confirmed. */
@Composable
fun Work.credit(): String = credited ?: stringResource(R.string.lib_unconfirmed)

/** What a work is, as the site names its kinds (`LIBRARY_KINDS`). */
@Composable
fun kindName(format: String?, plural: Boolean = false): String =
  stringResource(
    when (format) {
      "book" -> if (plural) R.string.books else R.string.book
      "recording" -> if (plural) R.string.recordings else R.string.lib_recording
      "newsletter" -> if (plural) R.string.newsletters else R.string.lib_newsletter
      "article" -> if (plural) R.string.articles else R.string.lib_article
      "document" -> if (plural) R.string.lib_documents else R.string.lib_document
      "scripture" -> R.string.scripture
      else -> if (plural) R.string.lib_works else R.string.lib_work
    },
  )

/**
 * How a shelf draws a work, read from what the work is, as the iOS app's `WorkLook`: scripture as a
 * poster, a recording with a picture as its picture over its words, and everything else, an issue
 * included, as a card of words. Every look says the same two things, the title and one line, which
 * the shelf chooses on the dashboard (`Work.words`, `WorkExtras.lines`), and leaves the rest to the
 * card's menu (`WorkMenu`).
 */
enum class WorkLook {
  Poster,
  Video,
  Story;

  /** Posters stand as tiles; the rest nearly the width. */
  val wide: Boolean get() = this != Poster

  companion object {
    fun of(work: Work, extras: WorkExtras): WorkLook =
      when {
        work.format == "scripture" -> Poster
        work.format == "recording" && extras.covers[work.id] != null -> Video
        else -> Story
      }

    /** The look most of a shelf's works take, so a row stands as one thing. */
    fun of(works: List<Work>, extras: WorkExtras): WorkLook =
      works.groupingBy { of(it, extras) }.eachCount().maxByOrNull { it.value }?.key ?: Story
  }
}

/**
 * A shelf's works as a row that scrolls sideways, each drawn by the shelf's look and opening its
 * work; held, a card raises its menu (`WorkMenu`), where the iOS app's opens its context menu. What a
 * work is about stands at its card's foot (`WorkTopics`), over the room the card leaves the line.
 */
@Composable
fun WorkShelf(works: List<Work>, extras: WorkExtras, onWork: (Work) -> Unit) {
  val look = WorkLook.of(works, extras)
  CardShelf(works, wide = look.wide) { work, modifier ->
    var held by remember { mutableStateOf(false) }
    val press = Modifier.fillMaxSize().rowPress(bleeds = false, onLongClick = { held = true }) { onWork(work) }
    val (line, title) = work.words(kindName(work.format), extras.line(work))
    val topics = if (LocalOpen.current == null) emptyList() else extras.topics[work.id].orEmpty()
    val footed = topics.isNotEmpty()
    Box(modifier) {
      when (look) {
        WorkLook.Poster -> WorkTile(work, line, title, press, footed)
        WorkLook.Video -> VideoCard(line, title, extras.covers[work.id], press, footed)
        WorkLook.Story -> StoryCard(line, title, press, footed)
      }
      // A recording's card has no ground, so its topics stand at its edge as its words do.
      if (footed) {
        val inset = if (look == WorkLook.Video) Modifier else Modifier.padding(WSTokens.Space.md)
        WorkTopics(topics, Modifier.align(Alignment.BottomStart).then(inset), onTile = look == WorkLook.Poster)
      }
      WorkMenu(work, extras.contents[work.id].orEmpty(), held, onClose = { held = false })
    }
  }
}

/**
 * The topics a work is filed under, small pills on one line at its card's foot, each opening its page,
 * as the iOS app's `WorkTopics`: the line scrolls sideways and fades at an edge more lies past.
 */
@Composable
private fun WorkTopics(topics: List<WorkTopic>, modifier: Modifier = Modifier, onTile: Boolean = false) {
  val open = LocalOpen.current ?: return
  val scroll = rememberScrollState()
  val named = stringResource(R.string.lib_topics)
  Row(
    modifier.fillMaxWidth()
      .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
      .drawWithContent {
        drawContent()
        val edge = (WSTokens.Space.lg.toPx() / size.width).coerceAtMost(0.5f)
        val before = if (scroll.canScrollBackward) Color.Transparent else Color.Black
        val after = if (scroll.canScrollForward) Color.Transparent else Color.Black
        drawRect(Brush.horizontalGradient(0f to before, edge to Color.Black, 1 - edge to Color.Black, 1f to after), blendMode = BlendMode.DstIn)
      }
      .horizontalScroll(scroll)
      .semantics { contentDescription = named },
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
  ) {
    for (topic in topics) {
      // The room around the pill is the finger's.
      Box(Modifier.clickable(role = Role.Button, interactionSource = null, indication = null) { open(Route.Topic(topic.slug)) }.padding(vertical = WSTokens.Space.xs)) {
        TagPill(topic.title, onTile = onTile)
      }
    }
  }
}

/** The room a card leaves at its foot for its topics: a pill's own height at the reader's text size. */
@Composable
private fun TopicsRoom() = TagPill(" ", Modifier.alpha(0f).padding(vertical = WSTokens.Space.xs))

/** A card's words read as one, and the card a button. */
private fun Modifier.readAs(label: String): Modifier =
  clearAndSetSemantics {
    contentDescription = label
    role = Role.Button
  }

/** What a card's words are heard as: its title, then its line where it has one. */
private fun heard(line: String, title: String): String = listOf(title, line).filter { it.isNotEmpty() }.joinToString(", ")

/**
 * A work on a card of words, as the iOS app's `StoryCard`: its title in up to three lines, and its
 * line quiet at the card's foot, level across the row; a shelf set to the title alone has no line.
 */
@Composable
fun StoryCard(line: String, title: String, modifier: Modifier = Modifier, footed: Boolean = false) {
  Column(modifier.glassSurface().padding(WSTokens.Space.md).readAs(heard(line, title)), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    RoleText(title, WSTokens.Role.heading, maxLines = 3)
    Spacer(Modifier.weight(1f))
    // The topics stand close under the line, with no step of the card's between them.
    if (footed || line.isNotEmpty()) {
      Column {
        if (line.isNotEmpty()) RoleText(line, WSTokens.Role.subhead, tone = WSTokens.Color.ink3, maxLines = 1)
        if (footed) TopicsRoom()
      }
    }
  }
}

/**
 * A work of scripture as a poster on its section's tone with the drifting dots behind its words, as
 * the iOS app's `WorkTile`: its title at the top, and its line at the foot.
 */
@Composable
fun WorkTile(work: Work, line: String, title: String, modifier: Modifier = Modifier, footed: Boolean = false) {
  val shape = RoundedCornerShape(WSTokens.Radius.card)
  Box(modifier.aspectRatio(WSTokens.Aspect.cover).clip(shape).readAs(heard(line, title))) {
    TileField(LibrarySection.tone(work.sectionSlug.orEmpty()), work.id, Modifier.matchParentSize())
    RoleText(title, WSTokens.Role.heading, Modifier.padding(WSTokens.Space.md).padding(bottom = WSTokens.Space.lg), tone = WSTokens.Color.accentInk, maxLines = 3)
    // The tile's white is its only ink, so its second is the white held back.
    Column(Modifier.align(Alignment.BottomEnd).padding(WSTokens.Space.md), horizontalAlignment = Alignment.End) {
      RoleText(line, WSTokens.Role.subhead, Modifier.alpha(0.78f), tone = WSTokens.Color.accentInk, align = TextAlign.End, maxLines = 1)
      if (footed) TopicsRoom()
    }
  }
}

/**
 * A recording as its video's picture at 16:9, as the iOS app's `VideoCard`: the picture, then its
 * title and its line right beneath.
 */
@Composable
fun VideoCard(line: String, title: String, picture: String?, modifier: Modifier = Modifier, footed: Boolean = false) {
  val image by rememberRemoteImage(picture)
  Column(modifier.readAs(heard(line, title)), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    Box(Modifier.fillMaxWidth().aspectRatio(WSTokens.Aspect.video).clip(RoundedCornerShape(WSTokens.Radius.card)).background(WSTokens.Color.fill.color)) {
      // The thumbnail's 4:3 frame filled to 16:9 leaves its letterbox bars outside.
      Crossfade(image, label = "picture") { shown ->
        if (shown is Remote.Loaded) Image(shown.image, contentDescription = null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
      }
    }
    Column {
      Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
        RoleText(title, WSTokens.Role.label, maxLines = 3)
        if (line.isNotEmpty()) RoleText(line, WSTokens.Role.subhead, tone = WSTokens.Color.ink3, maxLines = 1)
      }
      if (footed) TopicsRoom()
    }
  }
}

/**
 * What a card held offers, where the iOS app's long press shows its preview over its menu: the
 * work's title, then what its card leaves out, the work's kind, who made it and when
 * (`Work.facts`), what it is about and the articles an issue lists; then Share, with its address
 * on the site.
 */
@Composable
private fun WorkMenu(work: Work, contents: List<String>, open: Boolean, onClose: () -> Unit) {
  val context = LocalContext.current
  val facts = work.facts(kindName(work.format))
  Popover(open, onClose = onClose, width = PopoverWidth, scrolls = true) {
    Column(Modifier.fillMaxWidth().padding(WSTokens.Space.md), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
      RoleText(work.title, WSTokens.Role.heading)
      if (facts.isNotEmpty()) RoleText(facts.joinToString(" · "), WSTokens.Role.caption, tone = WSTokens.Color.ink3)
      work.description?.ifEmpty { null }?.let { RoleText(it, WSTokens.Role.subhead, tone = WSTokens.Color.ink2, maxLines = 12) }
      if (contents.isNotEmpty()) {
        Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
          for (article in contents) RoleText(article, WSTokens.Role.subhead, tone = WSTokens.Color.ink2, maxLines = 1)
        }
      }
    }
    MenuSection(null) {
      MenuRow(stringResource(R.string.share), R.drawable.share, onClick = {
        onClose()
        context.shareLink(work.address, work.title)
      })
    }
  }
}

/** A work in a list: its title, its credit and date, and what it is about in up to five lines. */
@Composable
fun WorkRow(work: Work, onClick: () -> Unit, modifier: Modifier = Modifier, about: Boolean = true) {
  WorkRow(
    work.title,
    if (about) work.description.orEmpty() else "",
    onClick,
    modifier,
    line = listOf(work.credit(), work.date).filter { it.isNotEmpty() }.joinToString(", "),
    most = 5,
  )
}

/**
 * A work's row in its words: its title, who made it and when where the list says so (`line`), and
 * what it is `about`, in as many lines as `most` allows. A topic's Works says there
 * what the work has to do with the topic, whole.
 */
@Composable
fun WorkRow(title: String, about: String, onClick: () -> Unit, modifier: Modifier = Modifier, line: String = "", most: Int = Int.MAX_VALUE) {
  Column(
    modifier.fillMaxWidth().rowPress(onClick = onClick).padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.xs)
      .clearAndSetSemantics {
        contentDescription = listOf(title, line, about).filter { it.isNotEmpty() }.joinToString(", ")
        role = Role.Button
        onClick { onClick(); true }
      },
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 3),
  ) {
    RoleText(title, WSTokens.Role.label)
    if (line.isNotEmpty()) RoleText(line, WSTokens.Role.subhead, tone = WSTokens.Color.ink3, maxLines = 2)
    if (about.isNotEmpty()) RoleText(about, WSTokens.Role.subhead, tone = WSTokens.Color.ink2, maxLines = most)
  }
}
