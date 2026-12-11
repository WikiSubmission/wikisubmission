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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.style.TextAlign
import org.wikisubmission.android.R
import org.wikisubmission.android.design.CardShelf
import org.wikisubmission.android.design.Remote
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.TileField
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.android.design.rememberRemoteImage
import org.wikisubmission.android.design.rowPress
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
 * poster, a recording with a picture as its picture over its words, an issue as its masthead, and
 * everything else as a card of words.
 */
enum class WorkLook {
  Poster,
  Video,
  Issue,
  Story;

  /** Posters stand as tiles; the rest nearly the width. */
  val wide: Boolean get() = this != Poster

  companion object {
    fun of(work: Work, extras: WorkExtras): WorkLook =
      when {
        work.format == "scripture" -> Poster
        work.format == "recording" && extras.covers[work.id] != null -> Video
        work.format == "newsletter" -> Issue
        else -> Story
      }

    /** The look most of a shelf's works take, so a row stands as one thing. */
    fun of(works: List<Work>, extras: WorkExtras): WorkLook =
      works.groupingBy { of(it, extras) }.eachCount().maxByOrNull { it.value }?.key ?: Story
  }
}

/** A shelf's works as a row that scrolls sideways, each drawn by the shelf's look and opening its work. */
@Composable
fun WorkShelf(works: List<Work>, extras: WorkExtras, onWork: (Work) -> Unit) {
  val look = WorkLook.of(works, extras)
  CardShelf(works, wide = look.wide) { work, modifier ->
    val open = Modifier.rowPress(bleeds = false) { onWork(work) }
    when (look) {
      WorkLook.Poster -> WorkTile(work, modifier.then(open))
      WorkLook.Video -> VideoCard(work, extras.covers[work.id], modifier.then(open))
      WorkLook.Issue -> IssueCard(work, extras.contents[work.id].orEmpty(), modifier.then(open))
      WorkLook.Story -> StoryCard(work, modifier.then(open))
    }
  }
}

/** A card's words read as one, and the card a button. */
private fun Modifier.readAs(label: String): Modifier =
  clearAndSetSemantics {
    contentDescription = label
    role = Role.Button
  }

/**
 * A work on a card of words, as the iOS app's `StoryCard`: what it is small at the top, its title
 * in up to three lines, what it is about in six beneath it, and at the foot its date or its author.
 */
@Composable
fun StoryCard(work: Work, modifier: Modifier = Modifier) {
  val book = work.format == "book"
  val credit = work.credit()
  val kind = kindName(work.format)
  val source = if (book || work.format == "article") kind else work.shelfTitle ?: credit
  val foot = when {
    book -> credit
    work.date.isNotEmpty() -> work.date
    credit == source -> ""
    else -> credit
  }
  Column(
    modifier.glassSurface().padding(WSTokens.Space.md).readAs(listOf(source, work.title, work.description.orEmpty(), foot).filter { it.isNotEmpty() }.joinToString(", ")),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      if (source.isNotEmpty()) RoleText(source, WSTokens.Role.caption, tone = WSTokens.Color.ink3, maxLines = 1)
      RoleText(work.title, WSTokens.Role.heading, maxLines = 3)
    }
    work.description?.ifEmpty { null }?.let { RoleText(it, WSTokens.Role.subhead, tone = WSTokens.Color.ink2, maxLines = 6) }
    Spacer(Modifier.weight(1f))
    if (foot.isNotEmpty()) RoleText(foot, WSTokens.Role.subhead, tone = WSTokens.Color.ink3, maxLines = 1)
  }
}

/**
 * A work of scripture as a poster on its section's tone with the drifting dots behind its words, as
 * the iOS app's `WorkTile`: its title, what it is about, and who wrote it at the foot.
 */
@Composable
fun WorkTile(work: Work, modifier: Modifier = Modifier) {
  val shape = RoundedCornerShape(WSTokens.Radius.card)
  val credit = work.credit()
  Box(modifier.aspectRatio(WSTokens.Aspect.cover).clip(shape).readAs("${work.title}, $credit")) {
    TileField(LibrarySection.tone(work.sectionSlug.orEmpty()), work.id, Modifier.matchParentSize())
    Column(Modifier.padding(WSTokens.Space.md).padding(bottom = WSTokens.Space.lg), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
      RoleText(work.title, WSTokens.Role.heading, tone = WSTokens.Color.accentInk, maxLines = 3)
      work.description?.ifEmpty { null }?.let { RoleText(it, WSTokens.Role.body, Modifier.alpha(0.85f), tone = WSTokens.Color.accentInk, maxLines = 3) }
    }
    // The tile's white is its only ink, so its second is the white held back.
    RoleText(credit, WSTokens.Role.subhead, Modifier.align(Alignment.BottomEnd).padding(WSTokens.Space.md).alpha(0.78f), tone = WSTokens.Color.accentInk, align = TextAlign.End, maxLines = 1)
  }
}

/**
 * A recording as its video's picture at 16:9, as the iOS app's `VideoCard`: the picture, then its
 * title, what it is about, and its date or who speaks.
 */
@Composable
fun VideoCard(work: Work, picture: String?, modifier: Modifier = Modifier) {
  val meta = work.date.ifEmpty { work.credit() }
  val image by rememberRemoteImage(picture)
  Column(modifier.readAs(listOf(work.title, work.description.orEmpty(), meta).filter { it.isNotEmpty() }.joinToString(", ")), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    Box(Modifier.fillMaxWidth().aspectRatio(WSTokens.Aspect.video).clip(RoundedCornerShape(WSTokens.Radius.card)).background(WSTokens.Color.fill.color)) {
      // The thumbnail's 4:3 frame filled to 16:9 leaves its letterbox bars outside.
      Crossfade(image, label = "picture") { shown ->
        if (shown is Remote.Loaded) Image(shown.image, contentDescription = null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
      }
    }
    Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      RoleText(work.title, WSTokens.Role.label, maxLines = 3)
      work.description?.ifEmpty { null }?.let { RoleText(it, WSTokens.Role.subhead, tone = WSTokens.Color.ink2, maxLines = 3) }
      RoleText(meta, WSTokens.Role.subhead, tone = WSTokens.Color.ink3, maxLines = 1)
    }
  }
}

/**
 * An issue of a newsletter on a card, as the iOS app's `IssueCard`: its masthead small over its
 * issue, then the articles it lists or what it is about, and who published it at the foot.
 */
@Composable
fun IssueCard(work: Work, contents: List<String>, modifier: Modifier = Modifier) {
  val (masthead, issue) = work.issueParts
  val credit = work.credit()
  val byline = if (credit == work.shelfTitle || credit == masthead) "" else Work.short(credit)
  Column(
    modifier.glassSurface().padding(WSTokens.Space.md).readAs((listOf(work.title) + contents + byline).filter { it.isNotEmpty() }.joinToString(", ")),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      if (masthead.isNotEmpty()) RoleText(masthead, WSTokens.Role.caption, tone = WSTokens.Color.ink3, maxLines = 1)
      RoleText(issue, WSTokens.Role.heading, maxLines = 2)
    }
    if (contents.isNotEmpty()) {
      Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
        for (title in contents) RoleText(title, WSTokens.Role.subhead, tone = WSTokens.Color.ink2, maxLines = 1)
      }
    } else {
      work.description?.ifEmpty { null }?.let { RoleText(it, WSTokens.Role.subhead, tone = WSTokens.Color.ink2, maxLines = 4) }
    }
    Spacer(Modifier.weight(1f))
    if (byline.isNotEmpty()) RoleText(byline, WSTokens.Role.subhead, tone = WSTokens.Color.ink3, maxLines = 1)
  }
}

/** A work in a list: its title, its credit and date, and what it is about in up to five lines. */
@Composable
fun WorkRow(work: Work, onClick: () -> Unit, modifier: Modifier = Modifier, about: Boolean = true) {
  val line = listOf(work.credit(), work.date).filter { it.isNotEmpty() }.joinToString(", ")
  Column(
    modifier.fillMaxWidth().rowPress(onClick = onClick).padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.xs)
      .clearAndSetSemantics {
        contentDescription = listOf(work.title, line).joinToString(", ")
        role = Role.Button
        onClick { onClick(); true }
      },
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 3),
  ) {
    RoleText(work.title, WSTokens.Role.label)
    if (line.isNotEmpty()) RoleText(line, WSTokens.Role.subhead, tone = WSTokens.Color.ink3, maxLines = 2)
    if (about) work.description?.ifEmpty { null }?.let { RoleText(it, WSTokens.Role.subhead, tone = WSTokens.Color.ink2, maxLines = 5) }
  }
}
