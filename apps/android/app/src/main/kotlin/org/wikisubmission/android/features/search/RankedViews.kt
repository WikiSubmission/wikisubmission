package org.wikisubmission.android.features.search

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.invisibleToUser
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import org.wikisubmission.android.R
import org.wikisubmission.android.features.quran.SelectionMark
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.PrimaryAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.Chip
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.android.features.assistant.AiBlocks
import org.wikisubmission.android.features.assistant.AiSourceRows
import org.wikisubmission.android.features.assistant.AssistantClient
import org.wikisubmission.android.features.assistant.Scope
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/** A place's text with the words the search matched washed in the accent, the marks themselves gone, as the site's `Marked`. */
@Composable
fun marked(text: String): AnnotatedString {
  val wash = SpanStyle(background = WSTokens.Color.accentHighlight.color)
  return buildAnnotatedString {
    var inside = false
    var from = length
    for (c in text) {
      when (c) {
        SearchQuery.MARK_OPEN -> if (!inside) { inside = true; from = length }
        SearchQuery.MARK_CLOSE -> if (inside) { inside = false; addStyle(wash, from, length) }
        else -> append(c)
      }
    }
    if (inside) addStyle(wash, from, length)
  }
}

/**
 * One source the ranked search found, as one result, as the iOS app's `ResultCard` (the site's
 * `ResultItem`): what it is after the glyph of its kind (a verse's key, a document's title, a
 * recording's name), who wrote it beneath when that matters, then each place it found, a window
 * around its first match with the words marked. The chevron says the card opens: a tap anywhere
 * opens its first place, and a tap on a later place's words opens that place. While results are
 * being chosen (`chosen`), its mark stands for the chevron and a tap anywhere chooses it.
 */
@Composable
fun ResultCard(hit: RankedHit, open: (AssistantClient.Source) -> Unit, press: Modifier? = null, chosen: Boolean? = null) {
  val first = hit.places.firstOrNull()
  val kind = hit.kind
  Column(
    Modifier.fillMaxWidth().glassSurface()
      .then(press ?: Modifier.clickable(enabled = first != null, onClickLabel = first?.let { action(hit, it) }, role = Role.Button) { first?.let { open(it.at) } })
      .padding(WSTokens.Space.md),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    Row(verticalAlignment = Alignment.Top) {
      Box(Modifier.weight(1f)) { Head(hit, kind) }
      if (chosen != null) SelectionMark(chosen) else if (first != null) Chevron()
    }
    for ((index, place) in hit.places.withIndex()) {
      if (index > 0 && chosen == null) {
        // A later place's words open that place rather than the card's first.
        Box(Modifier.clickable(onClickLabel = action(hit, place), role = Role.Button) { open(place.at) }) { Words(kind, place) }
      } else {
        Words(kind, place)
      }
    }
  }
}

@Composable
private fun Head(hit: RankedHit, kind: ResultKind) {
  val head = Modifier.semantics { heading() }
  when (kind) {
    ResultKind.Verse -> hit.places.firstOrNull()?.locator?.let { VerseHead(it, null, hit.title, head) }
    ResultKind.Footnote -> hit.places.firstOrNull()?.locator?.let { VerseHead(it, stringResource(R.string.footnote), hit.title, head) }
    ResultKind.Document, ResultKind.Issue -> RoleText(hit.title, WSTokens.Role.label, head)
    ResultKind.Recording -> Headline(hit.title, R.drawable.waveform_glyph)
    ResultKind.Book ->
      Column {
        Headline(hit.title, R.drawable.book_outline)
        hit.credit?.let { RoleText(stringResource(R.string.by_credit, it), WSTokens.Role.subhead, tone = WSTokens.Color.ink3) }
      }
    ResultKind.Post ->
      Column {
        RoleText(hit.title, WSTokens.Role.label, head)
        hit.credit?.let { RoleText(it, WSTokens.Role.subhead, tone = WSTokens.Color.ink3) }
      }
  }
}

/**
 * A verse's head on its card: its key, then in the second ink what was found where that is not the
 * verse itself ("Footnote") and its sura, as the iOS app's `VerseHead`.
 */
@Composable
fun VerseHead(key: String, kind: String?, sura: String?, modifier: Modifier = Modifier) {
  Row(modifier, horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalAlignment = Alignment.CenterVertically) {
    RoleText(key, WSTokens.Role.label, features = "tnum")
    val detail = listOfNotNull(kind, sura).joinToString(" · ")
    if (detail.isNotEmpty()) RoleText(detail, WSTokens.Role.subhead, tone = WSTokens.Color.ink2, maxLines = 1)
  }
}

@Composable
private fun Headline(text: String, glyph: Int) {
  Row(Modifier.semantics { heading() }, horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalAlignment = Alignment.CenterVertically) {
    Icon(painterResource(glyph), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
    RoleText(text, WSTokens.Role.label)
  }
}

@Composable
private fun Words(kind: ResultKind, place: RankedPlace) {
  when (kind) {
    // The whole verse, as the book prints it; the service sends it so.
    ResultKind.Verse -> RoleText(marked(SearchQuery.versePreview(place.text).first), WSTokens.Role.verse)
    // Upright, as every other passage; the head has its key.
    ResultKind.Footnote ->
      RoleText(marked(SearchQuery.window(SearchQuery.droppingKey(SearchQuery.versePreview(place.text).first))), WSTokens.Role.body)
    // Slanted, as words spoken rather than written.
    ResultKind.Recording ->
      RoleText(marked(SearchQuery.window(place.text)), WSTokens.Role.body, italic = true, align = TextAlign.Start)
    else -> RoleText(marked(SearchQuery.window(place.text)), WSTokens.Role.body, align = TextAlign.Start)
  }
}

/**
 * What a place's link says to TalkBack: the point it opens where the place names one (a page of a
 * newsletter or a book, a minute), else where it opens the passage (`RESULT_ACTIONS`).
 */
@Composable
private fun action(hit: RankedHit, place: RankedPlace): String {
  val locator = place.locator.trim()
  val kind = hit.kind
  val page = Regex("""(?i)^page\s+(\S+)$""").find(locator)?.groupValues?.get(1)
  if ((kind == ResultKind.Issue || kind == ResultKind.Book) && page != null) return stringResource(R.string.open_page, page)
  return when (kind) {
    ResultKind.Verse, ResultKind.Footnote -> stringResource(R.string.open_in_sura, locator)
    ResultKind.Document -> stringResource(if (place.at.kind == "introduction") R.string.open_in_introduction else R.string.open_in_appendix)
    ResultKind.Recording -> if (locator.isEmpty()) stringResource(R.string.play_recording) else stringResource(R.string.play_at, locator)
    ResultKind.Issue -> stringResource(R.string.open_in_newsletter)
    ResultKind.Book -> stringResource(R.string.open_in_book)
    ResultKind.Post -> stringResource(R.string.open_article)
  }
}

/** The chevron at a result's head, which says the card opens. */
@Composable
fun Chevron() {
  Icon(painterResource(R.drawable.chevron_forward), contentDescription = null, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink3.color)
}

/**
 * SubmissionAI's overview of the query, on the page over every set as an answer's text stands, as
 * the iOS app's `OverviewSection`: "AI overview", the whole of the text, its sources as rails of
 * small chips reaching the screen's edges, and the way on to the chat opened on it.
 */
@Composable
fun OverviewBlock(overview: Overview, bleed: Dp, open: (AssistantClient.Source) -> Unit, followUp: () -> Unit) {
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
    Row(Modifier.semantics { heading() }, horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalAlignment = Alignment.CenterVertically) {
      Icon(painterResource(R.drawable.sparkle_glyph), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
      RoleText(stringResource(R.string.ai_overview), WSTokens.Role.labelSm, tone = WSTokens.Color.ink2)
    }
    AiBlocks(overview.text, sources = overview.sources)
    AiSourceRows(overview.sources, open, bleed)
    GlassAction(stringResource(R.string.ask_follow_up), R.drawable.sparkle_glyph, followUp)
  }
}

/**
 * A search that found nothing, as a state rather than a line, as the iOS app's `WaysOn` (the
 * site's `NoMatches`): the glyph, what was searched and where, then the ways on, the one that leads
 * first: SubmissionAI asked the same words, or while AI is off the way to turn it on; everything,
 * when it was narrowed to a section. Beneath, each word on its own, or for one word a search or two
 * the scope is known to answer. Centered, as every empty state is.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun WaysOn(query: String, scope: Scope, aiAllowed: Boolean, everything: () -> Unit, ask: () -> Unit, turnOnAI: () -> Unit, search: (String) -> Unit) {
  val typed = query.trim().lowercase()
  val words = typed.split(Regex("""\s+""")).filter { it.length > 1 }.distinct()
  val narrowed = scope.id != Scope.EVERYTHING
  val tries =
    if (words.size > 1) words.take(3)
    else SearchQuery.examples(scope.id).filter { example -> example.none { it.isDigit() } && example.lowercase() != typed }.take(2)
  Column(
    Modifier.fillMaxWidth().padding(vertical = WSTokens.Space.xl),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
    horizontalAlignment = Alignment.CenterHorizontally,
  ) {
    Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm), horizontalAlignment = Alignment.CenterHorizontally) {
      Icon(painterResource(R.drawable.search), contentDescription = null, Modifier.size(WSTokens.Space.xl), tint = WSTokens.Color.ink3.color)
      RoleText(
        if (narrowed) stringResource(R.string.no_matches_in, query, scope.label) else stringResource(R.string.no_matches, query),
        WSTokens.Role.heading,
        align = TextAlign.Center,
      )
    }
    Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm), horizontalAlignment = Alignment.CenterHorizontally) {
      if (aiAllowed) {
        PrimaryAction(stringResource(R.string.ask_submission_ai), ask, glyph = R.drawable.sparkle_glyph, small = true)
      } else {
        PrimaryAction(stringResource(R.string.enable_ai), turnOnAI, glyph = R.drawable.sparkle_glyph, small = true)
      }
      if (narrowed) GlassAction(stringResource(R.string.search_everything), R.drawable.search, everything)
    }
    if (tries.isNotEmpty()) {
      Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), horizontalAlignment = Alignment.CenterHorizontally) {
        RoleText(stringResource(if (words.size > 1) R.string.one_word_at_a_time else R.string.or_try), WSTokens.Role.label)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs, Alignment.CenterHorizontally), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
          for (word in tries) Chip(word, false, onClick = { search(word) })
        }
      }
    }
  }
}

/**
 * Three results' shapes while a search runs, a light passing over them, which the results take the
 * place of, as the iOS app's `ResultShapes`: each a name and two lines of words, each a share
 * shorter than the room. Said to TalkBack by `words`.
 */
@Composable
fun ResultShapes(words: String) {
  val light by rememberInfiniteTransition(label = "shapes").animateFloat(
    SHAPE_DIM,
    1f,
    infiniteRepeatable(tween(WSTokens.Motion.Duration.settle * SWEEP, easing = LinearEasing), RepeatMode.Reverse),
    label = "light",
  )
  Column(
    Modifier.fillMaxWidth().padding(top = WSTokens.Space.sm).semantics { contentDescription = words },
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
  ) {
    for (row in SHAPES) {
      Column(Modifier.semantics { invisibleToUser() }, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
        for ((line, share) in row.withIndex()) {
          Box(
            Modifier.fillMaxWidth(share).height(if (line == 0) WSTokens.Icon.md else WSTokens.Icon.sm)
              .alpha(light)
              .clip(RoundedCornerShape(WSTokens.Radius.control))
              .background(WSTokens.Color.fill.color),
          )
        }
      }
    }
  }
}

private val SHAPES = listOf(listOf(0.5f, 1f, 0.83f), listOf(0.4f, 1f, 0.75f), listOf(0.6f, 0.92f, 0.66f))
private const val SHAPE_DIM = 0.5f
private const val SWEEP = 5
