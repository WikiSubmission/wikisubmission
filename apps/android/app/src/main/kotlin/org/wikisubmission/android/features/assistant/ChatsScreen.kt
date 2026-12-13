package org.wikisubmission.android.features.assistant

import android.text.format.DateUtils
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import java.util.UUID
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.app.WikiSubmissionApp
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.LocalFrame
import org.wikisubmission.android.design.MenuRow
import org.wikisubmission.android.design.Popover
import org.wikisubmission.android.design.PopoverWidth
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.android.design.rowPress
import org.wikisubmission.android.features.account.LocalAccount
import org.wikisubmission.android.features.history.Forgettable
import org.wikisubmission.android.features.history.PeriodHeader
import org.wikisubmission.android.features.quran.When
import org.wikisubmission.android.features.quran.byWhen
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/** A stretch of the chats to delete, back from now. */
private enum class Stretch(val label: Int) {
  Day(R.string.delete_last_day),
  Week(R.string.delete_last_week),
  Month(R.string.delete_last_month),
  All(R.string.delete_all_chats);

  fun since(now: Instant): Instant? =
    when (this) {
      Day -> now.minus(1, ChronoUnit.DAYS)
      Week -> now.minus(7, ChronoUnit.DAYS)
      Month -> now.minus(30, ChronoUnit.DAYS)
      All -> null
    }
}

/**
 * A signed-in person's conversations, as the iOS app's Chats (`HistoryView`): the latest first,
 * gathered under when they were last added to as History gathers its own, each period folding
 * under its header; a row carries it on in the chat, a swipe deletes it, and held, it offers
 * Rename and Share. The bar's menu deletes a stretch of them or all, asking first. A guest is told
 * where chats are kept and offered Sign in.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun ChatsScreen(onBack: () -> Unit, onOpen: (UUID) -> Unit) {
  val app = LocalContext.current.applicationContext as WikiSubmissionApp
  val conversations = app.conversations
  val frame = LocalFrame.current
  val user by LocalAccount.current.user.collectAsStateWithLifecycle()
  val scope = rememberCoroutineScope()
  val zone = remember { ZoneId.systemDefault() }
  var rows by remember { mutableStateOf<List<Conversations.Row>?>(null) }
  var failed by remember { mutableStateOf(false) }
  var listDone by remember { mutableStateOf(true) }
  var fetching by remember { mutableStateOf(false) }
  var folded by remember { mutableStateOf(emptySet<When>()) }
  var managing by remember { mutableStateOf(false) }
  var asking by remember { mutableStateOf(false) }
  var removing by remember { mutableStateOf(false) }
  var removeFailed by remember { mutableStateOf(false) }
  var renaming by remember { mutableStateOf<Conversations.Row?>(null) }
  var newTitle by remember { mutableStateOf("") }
  var renameFailed by remember { mutableStateOf(false) }
  var sharing by remember { mutableStateOf<Conversations.Row?>(null) }
  var held by remember { mutableStateOf<UUID?>(null) }

  // The list read again from its head, as far down as it was held, so coming back from a chat far
  // down the list does not cut it short.
  suspend fun load() {
    val wanted = maxOf(Conversations.PAGE, rows?.size ?: 0)
    try {
      val read = conversations.list(count = wanted)
      rows = read
      failed = false
      listDone = read.size < wanted
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
      throw cancelled
    } catch (other: Exception) {
      if (rows == null) failed = true
    }
  }
  suspend fun loadMore() {
    val now = rows ?: return
    if (listDone || fetching) return
    fetching = true
    try {
      val next = runCatching { conversations.list(from = now.size) }.getOrNull() ?: return
      val current = rows.orEmpty()
      rows = current + next.filter { row -> current.none { it.id == row.id } }
      if (next.size < Conversations.PAGE) listDone = true
    } finally {
      fetching = false
    }
  }
  fun replace(id: UUID, change: (Conversations.Row) -> Conversations.Row) {
    rows = rows?.map { if (it.id == id) change(it) else it }
  }
  fun remove(row: Conversations.Row) {
    rows = rows?.filter { it.id != row.id }
    scope.launch {
      if (runCatching { conversations.remove(row.id) }.isFailure) {
        load()
        removeFailed = true
      }
    }
  }
  fun clear(stretch: Stretch) {
    removing = true
    scope.launch {
      var missed = false
      try {
        val since = stretch.since(Instant.now())
        if (since != null) {
          for (id in conversations.ids(since)) if (runCatching { conversations.remove(id) }.isFailure) missed = true
        } else {
          conversations.removeAll()
        }
      } catch (cancelled: kotlinx.coroutines.CancellationException) {
        throw cancelled
      } catch (other: Exception) {
        missed = true
      }
      load()
      removing = false
      if (missed) removeFailed = true
    }
  }
  fun rename(row: Conversations.Row) {
    val title = Conversations.tidy(newTitle)
    if (title.isEmpty() || title == row.title) return
    replace(row.id) { it.copy(title = title) }
    scope.launch {
      if (runCatching { conversations.rename(row.id, title) }.isFailure) {
        replace(row.id) { it.copy(title = row.title) }
        renameFailed = true
      }
    }
  }

  LaunchedEffect(user?.id) { if (user != null) load() }

  RoomScaffold(
    bar = {
      StackBar(
        onBack,
        title = { RoleText(stringResource(R.string.chats), WSTokens.Role.label, Modifier.semantics { heading() }, maxLines = 1) },
        actions = {
          if (user != null) {
            Box {
              BarGlyph(R.drawable.more_horiz, stringResource(R.string.more), enabled = !removing && !rows.isNullOrEmpty()) { managing = true }
              Popover(managing, onClose = { managing = false }, width = PopoverWidth, trailing = true) {
                MenuRow(stringResource(R.string.delete_chats), R.drawable.trash_glyph, {
                  managing = false
                  asking = true
                })
              }
            }
          }
        },
      )
    },
  ) { bars ->
    val list = rows
    when {
      user == null ->
        Column(Modifier.fillMaxSize().padding(bars).padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.md)) {
          EmptyState(stringResource(R.string.chats_with_account)) { GlassAction(stringResource(R.string.sign_in), null, frame.openSettings, tone = WSTokens.Color.accent) }
        }
      list == null && failed ->
        Column(Modifier.fillMaxSize().padding(bars).padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.md)) {
          EmptyState(stringResource(R.string.chats_failed)) { GlassAction(stringResource(R.string.try_again), null, { scope.launch { load() } }) }
        }
      list == null -> Box(Modifier.fillMaxSize().padding(bars), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
      list.isEmpty() ->
        Column(Modifier.fillMaxSize().padding(bars).padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.md)) {
          EmptyState(stringResource(R.string.no_chats))
        }
      else ->
        LazyColumn(Modifier.fillMaxSize(), contentPadding = bars) {
          for ((period, inPeriod) in byWhen(list, LocalDate.now(zone), zone) { it.updatedAt }) {
            val open = period !in folded
            stickyHeader(key = "h$period") { PeriodHeader(period, open) { folded = if (open) folded + period else folded - period } }
            if (open) {
              items(inPeriod, key = { it.id }) { row ->
                Forgettable(onForget = { remove(row) }) {
                  Box {
                    ConversationRow(row, onOpen = { onOpen(row.id) }, onHold = { held = row.id })
                    Popover(held == row.id, onClose = { held = null }, width = PopoverWidth) {
                      Column {
                        MenuRow(stringResource(R.string.rename), R.drawable.edit_glyph, {
                          held = null
                          newTitle = row.title
                          renaming = row
                        })
                        MenuRow(stringResource(R.string.share), R.drawable.share, {
                          held = null
                          sharing = row
                        })
                      }
                    }
                  }
                }
              }
            }
          }
          if (!listDone) {
            item(key = "more") {
              Box(Modifier.fillMaxWidth().padding(WSTokens.Space.md), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
              LaunchedEffect(list.size) { loadMore() }
            }
          }
        }
    }
  }

  if (asking) {
    AlertDialog(
      onDismissRequest = { asking = false },
      title = { Text(stringResource(R.string.delete_chats_title)) },
      text = {
        Column {
          Text(stringResource(R.string.cannot_be_undone))
          for (stretch in Stretch.entries) {
            TextButton(onClick = {
              asking = false
              clear(stretch)
            }) { Text(stringResource(stretch.label), color = WSTokens.Color.danger.color) }
          }
        }
      },
      confirmButton = {},
      dismissButton = { TextButton(onClick = { asking = false }) { Text(stringResource(R.string.cancel)) } },
    )
  }
  renaming?.let { row ->
    AlertDialog(
      onDismissRequest = { renaming = null },
      title = { Text(stringResource(R.string.rename_chat)) },
      text = { OutlinedTextField(newTitle, { newTitle = it.take(Conversations.TITLE_LIMIT) }, singleLine = true, label = { Text(stringResource(R.string.title)) }) },
      confirmButton = {
        TextButton(onClick = {
          renaming = null
          rename(row)
        }) { Text(stringResource(R.string.save)) }
      },
      dismissButton = { TextButton(onClick = { renaming = null }) { Text(stringResource(R.string.cancel)) } },
    )
  }
  if (renameFailed) Notice(R.string.rename_failed) { renameFailed = false }
  if (removeFailed) Notice(R.string.delete_chats_failed) { removeFailed = false }
  sharing?.let { row ->
    ShareChatSheet(
      ChatSharing(
        current = { row.shareId?.let(conversations::link) },
        make = { conversations.share(row.id) },
        stop = { conversations.unshare(row.id) },
        note = R.string.share_note_account,
      ),
      onClose = { sharing = null },
      changed = { url -> replace(row.id) { it.copy(shareId = url?.substringAfterLast('/')?.let { id -> runCatching { UUID.fromString(id) }.getOrNull() }) } },
    )
  }
}

/** A line the app has to say about a step that did not take, closed by OK. */
@Composable
private fun Notice(text: Int, onClose: () -> Unit) {
  AlertDialog(onDismissRequest = onClose, title = { Text(stringResource(text)) }, confirmButton = { TextButton(onClick = onClose) { Text(stringResource(R.string.ok)) } })
}

/** A conversation's row: its title and how long ago it was last added to, opening it; held, its menu. */
@Composable
private fun ConversationRow(row: Conversations.Row, onOpen: () -> Unit, onHold: () -> Unit) {
  val ago = DateUtils.getRelativeTimeSpanString(row.updatedAt.toEpochMilli(), System.currentTimeMillis(), DateUtils.MINUTE_IN_MILLIS).toString()
  Row(
    Modifier.fillMaxWidth()
      .rowPress(bleeds = false, onLongClick = onHold, onClick = onOpen)
      .padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.sm),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Column(Modifier.weight(1f)) {
      RoleText(row.title, WSTokens.Role.label, maxLines = 2)
      RoleText(ago, WSTokens.Role.subhead, tone = WSTokens.Color.ink3, maxLines = 1)
    }
    Icon(painterResource(R.drawable.chevron_forward), null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
  }
}
