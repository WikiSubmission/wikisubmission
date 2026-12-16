package org.wikisubmission.android.features.history

import org.wikisubmission.android.features.quran.LocalOpen
import org.wikisubmission.android.features.assistant.Conversations
import org.wikisubmission.android.app.WikiSubmissionApp
import java.time.Instant
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.platform.LocalContext
import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.launch
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.Dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.R
import org.wikisubmission.android.app.Route
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.MenuRow
import org.wikisubmission.android.design.Popover
import org.wikisubmission.android.design.PopoverWidth
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.SectionHeader
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.android.features.quran.Catalog
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.android.features.quran.readingIn
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/** A visit's sura's verse count, where the catalog has it. */
fun Visit.verses(catalog: Catalog): Int? = if (kind == HistoryKind.Chapter) ref.toIntOrNull()?.let(catalog::chapter)?.verseCount else null

/**
 * As the site names a row: a sura by the verses read ("2:12-40"), else by its name; a verse by
 * its key; an appendix and the introduction by their titles; a work by its slug as words.
 */
@Composable
fun Visit.title(catalog: Catalog): String {
  val documents by catalog.documents.collectAsStateWithLifecycle()
  val all = (documents as? Load.Ready)?.value.orEmpty()
  return when (kind) {
    HistoryKind.Chapter -> verseRange ?: suraName(catalog)
    HistoryKind.Verse -> ref
    HistoryKind.Appendix -> all.firstOrNull { it.appendixNumber?.toString() == ref }?.title ?: stringResource(R.string.appendix_number, ref.toIntOrNull() ?: 0)
    HistoryKind.Introduction -> all.firstOrNull { it.key == "introduction" }?.title ?: stringResource(R.string.introduction)
    HistoryKind.Work -> readableSlug(ref)
  }
}

/** What stands under the name: a sura's name under its verses, a verse's words, "Appendix 19". */
@Composable
fun Visit.subtitle(catalog: Catalog, texts: Map<String, String>): String? =
  when (kind) {
    HistoryKind.Chapter -> if (verseRange == null) stringResource(R.string.sura_number, ref.toIntOrNull() ?: 0) else suraName(catalog)
    HistoryKind.Verse -> texts[ref]
    HistoryKind.Appendix -> stringResource(R.string.appendix_number, ref.toIntOrNull() ?: 0)
    HistoryKind.Introduction, HistoryKind.Work -> null
  }

@Composable
private fun Visit.suraName(catalog: Catalog): String {
  val chapters by catalog.chapters.collectAsStateWithLifecycle()
  val chapter = (chapters as? Load.Ready)?.value?.firstOrNull { it.number.toString() == ref }
  return chapter?.title(readingIn()) ?: stringResource(R.string.sura_number, ref.toIntOrNull() ?: 0)
}

/**
 * A work's slug as words, for a row whose title has not been read: its trailing id dropped, its
 * hyphens spaces, its first letter a capital, so a row never shows an address.
 */
fun readableSlug(slug: String): String {
  val words = slug.replace(Regex("-[0-9a-f]{8,}$"), "").replace('-', ' ')
  return words.replaceFirstChar { it.uppercase() }
}

/**
 * Where the reader left it, as the site's row opens it (`packages/site/src/resume-places.json`):
 * a sura at the verse reached (at its start once read through), a verse in its sura, a document
 * at the block it was left in; a work at the page of its PDF or the moment of its recording.
 */
fun Visit.route(verses: Int?): Route? =
  when (kind) {
    HistoryKind.Chapter -> Route.Sura(ref.toIntOrNull() ?: 1, if (isFinished(verses)) null else reached?.toIntOrNull())
    HistoryKind.Verse -> (VerseKey.parse(ref) ?: VerseKey(1, 1)).let { Route.Sura(it.chapter, it.verse) }
    HistoryKind.Appendix -> Route.Document(ref.toIntOrNull() ?: 1, if (isFinished(null)) null else place("block"))
    HistoryKind.Introduction -> Route.Document(null, if (isFinished(null)) null else place("block"))
    HistoryKind.Work -> Route.Work(ref, place("page"), place("t"))
  }

/** A work's page on the site. */
fun Visit.sitePath(): String = "/library/work/$ref" + (place("page")?.let { "?page=$it" } ?: place("t")?.let { "?t=$it" } ?: "")

@get:DrawableRes
val Visit.glyph: Int
  get() =
    when (kind) {
      HistoryKind.Chapter -> R.drawable.book
      HistoryKind.Verse -> R.drawable.quote_glyph
      HistoryKind.Appendix, HistoryKind.Introduction -> R.drawable.document_glyph
      HistoryKind.Work -> R.drawable.library_glyph
    }

/** A thing looked at, a search, or a chat, in Recent. */
sealed interface RecentEntry {
  val id: String
  val at: Instant

  data class Look(val visit: Visit) : RecentEntry {
    override val id get() = visit.id
    override val at get() = visit.lastAt
  }

  data class Searched(val search: SearchEntry) : RecentEntry {
    override val id get() = search.id
    override val at get() = search.searchedAt
  }

  data class Chatted(val chat: Conversations.Row) : RecentEntry {
    override val id get() = chat.id.toString()
    override val at get() = chat.updatedAt
  }

  companion object {
    /** How many the row offers before History holds the rest. */
    const val SHOWN = 8

    /**
     * The latest of every kind, each thing and each search once; paused, the chats alone, which
     * the pause does not keep.
     */
    fun latest(visits: List<Visit>, searches: List<SearchEntry>, paused: Boolean, chats: List<Conversations.Row> = emptyList()): List<RecentEntry> {
      val talks = chats.take(SHOWN).map(::Chatted)
      if (paused) return talks
      val seen = mutableSetOf<String>()
      val looks = visits.filter { seen.add("${it.kind.wire} ${it.ref}") }.take(SHOWN).map(::Look)
      val runs = searches.filter { seen.add("search ${it.query.lowercase()}") }.take(SHOWN).map(::Searched)
      return (looks + runs + talks).sortedByDescending { it.at }.take(SHOWN)
    }
  }
}

/**
 * What was looked at and searched lately, every kind together, under the suras on the Quran's
 * front, as the iOS app's `RecentShelf`: its name the way to all of History, over the latest few,
 * each once, as a row of low cards that swipes, each what it is from its top, up to two lines,
 * and its glyph at the foot's trailing end. A sura opens at the verses read, a verse by its key,
 * a document where the reader left it, a search runs again, and a chat with SubmissionAI is
 * picked up where it was left. Nothing while History is empty; paused, the chats alone. A visit's
 * or a search's card held offers to forget it, a chat's to delete the chat, asked first.
 */
@Composable
fun RecentShelf(history: History, catalog: Catalog, onOpen: (Visit) -> Unit, onSearch: (String) -> Unit, onMore: () -> Unit) {
  val app = LocalContext.current.applicationContext as WikiSubmissionApp
  val visits by history.visits.collectAsStateWithLifecycle()
  val searches by history.searches.collectAsStateWithLifecycle()
  val paused by history.paused.collectAsStateWithLifecycle()
  val chats by history.chats.collectAsStateWithLifecycle()
  // A chat opens on the room's own stack; where nothing opens one, the chats stay out.
  val open = LocalOpen.current
  // Each time the row is shown, so a chat just had leads it.
  LaunchedEffect(Unit) { history.refreshChats { app.conversations.list(count = RecentEntry.SHOWN) } }
  val shown = RecentEntry.latest(visits, searches, paused, if (open == null) emptyList() else chats)
  val coroutines = rememberCoroutineScope()
  var deleting by remember { mutableStateOf<Conversations.Row?>(null) }
  deleting?.let { chat ->
    AlertDialog(
      onDismissRequest = { deleting = null },
      title = { Text(stringResource(R.string.delete_chat_question)) },
      text = { Text(stringResource(R.string.questions_deleted_everywhere)) },
      confirmButton = {
        TextButton(onClick = {
          deleting = null
          // Gone from the row at once; read again where the deletion fails.
          history.dropChat(chat.id)
          coroutines.launch {
            if (runCatching { app.conversations.remove(chat.id) }.isFailure) {
              history.refreshChats { app.conversations.list(count = RecentEntry.SHOWN) }
            }
          }
        }) { Text(stringResource(R.string.delete_chat), color = WSTokens.Color.danger.color) }
      },
      dismissButton = { TextButton(onClick = { deleting = null }) { Text(stringResource(R.string.cancel)) } },
    )
  }
  if (shown.isEmpty()) return
  Column(Modifier.animateContentSize(), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    SectionHeader(stringResource(R.string.recent), more = onMore)
    BoxWithConstraints(Modifier.fillMaxWidth()) {
      val margin = WSTokens.Space.pageMargin
      val gap = WSTokens.Space.sm
      // The covers' share of a phone, two and a bit, so the next card's edge invites the swipe.
      val width = (maxWidth - margin * 2 - gap * 2) / COVERS_SHARE
      // Every card at the tallest one's height, a verse's words running longer than a sura's name.
      Row(
        Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = margin).height(IntrinsicSize.Max),
        horizontalArrangement = Arrangement.spacedBy(gap),
      ) {
        for (entry in shown) {
          when (entry) {
            is RecentEntry.Look ->
              ShelfCard(entry.visit.glyph, entry.visit.title(catalog), width, onClick = { onOpen(entry.visit) }, onForget = { history.forget(entry.visit) })
            is RecentEntry.Searched ->
              ShelfCard(R.drawable.search, entry.search.query, width, onClick = { onSearch(entry.search.query) }, onForget = { history.forget(entry.search) })
            is RecentEntry.Chatted ->
              ShelfCard(
                R.drawable.message_glyph,
                entry.chat.title.trim().ifEmpty { stringResource(R.string.untitled_chat) },
                width,
                onClick = { open?.invoke(Route.Chat(conversation = entry.chat.id)) },
                // The chat itself goes, not a mention of it, so it asks first.
                onForget = { deleting = entry.chat },
                forgetLabel = R.string.delete_chat,
              )
          }
        }
      }
    }
  }
}

/** The covers' share of a phone's width, as the iOS app's `ShelfSize.covers` holds it. */
private const val COVERS_SHARE = 2.15f

/**
 * A low card in a row of things to go back to, as the iOS app's `ShelfCard`: what it is from its
 * top, up to two lines and always room for two so the cards stand alike, and its glyph at the
 * foot's trailing end; inset a step closer than a card's own, so the row stays low. Held, it
 * offers to forget it, under `forgetLabel` where that is another word.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun ShelfCard(
  @DrawableRes glyph: Int,
  title: String,
  width: Dp,
  onClick: () -> Unit,
  onForget: (() -> Unit)? = null,
  @StringRes forgetLabel: Int = R.string.forget,
) {
  var asking by remember { mutableStateOf(false) }
  Box {
    Column(
      Modifier.width(width).fillMaxHeight()
        .clip(RoundedCornerShape(WSTokens.Radius.card))
        .combinedClickable(role = Role.Button, onClick = onClick, onLongClick = onForget?.let { { asking = true } })
        .glassSurface()
        .padding(WSTokens.Space.sm),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
    ) {
      RoleText(title, WSTokens.Role.label, Modifier.fillMaxWidth(), maxLines = 2, minLines = 2)
      Box(Modifier.fillMaxWidth().weight(1f), contentAlignment = Alignment.BottomEnd) {
        Icon(painterResource(glyph), null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
      }
    }
    if (onForget != null) {
      Popover(asking, onClose = { asking = false }, width = PopoverWidth, below = WSTokens.Space.xl) {
        MenuRow(stringResource(forgetLabel), R.drawable.trash_glyph, {
          asking = false
          onForget()
        })
      }
    }
  }
}
