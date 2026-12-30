package org.wikisubmission.android.features.history

import androidx.compose.ui.platform.LocalContext
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.launch
import java.util.UUID
import org.wikisubmission.android.app.WikiSubmissionApp
import org.wikisubmission.android.features.assistant.Conversations
import org.wikisubmission.android.features.assistant.Scopes
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.SwipeToDismissBox
import androidx.compose.material3.SwipeToDismissBoxValue
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberSwipeToDismissBoxState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import kotlin.math.roundToInt
import org.wikisubmission.android.R
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.Chip
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.LocalFrame
import org.wikisubmission.android.design.MenuRow
import org.wikisubmission.android.design.Popover
import org.wikisubmission.android.design.PopoverWidth
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.BarField
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.android.design.rowPress
import org.wikisubmission.android.features.quran.Catalog
import org.wikisubmission.android.features.quran.Marks
import org.wikisubmission.android.features.quran.QuranSource
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.android.features.quran.When
import org.wikisubmission.android.features.quran.byWhen
import org.wikisubmission.android.features.quran.readingIn
import org.wikisubmission.android.features.quran.title
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/** What the list holds: everything, the visits, the visits listened to, the searches, or the questions asked of SubmissionAI. */
enum class HistoryPart(val label: Int) {
  All(R.string.all),
  Reading(R.string.reading),
  Listening(R.string.listening),
  Searches(R.string.searches),
  Questions(R.string.questions),
}

/** How much the menu forgets. */
private enum class Span(val label: Int, val question: Int) {
  Hour(R.string.forget_last_hour, R.string.forget_last_hour_question),
  Today(R.string.forget_today, R.string.forget_today_question),
  Everything(R.string.forget_everything, R.string.forget_everything_question);

  fun since(now: Instant, zone: ZoneId): Instant? =
    when (this) {
      Hour -> now.minus(1, ChronoUnit.HOURS)
      Today -> LocalDate.now(zone).atStartOfDay(zone).toInstant()
      Everything -> null
    }
}

/** A row of the list: a visit, a search, or a chat's questions on a day, by when it was last made. */
private sealed interface Row {
  val id: String
  val at: Instant

  data class Look(val visit: Visit) : Row {
    override val id get() = visit.id
    override val at get() = visit.lastAt
  }

  data class Searched(val search: SearchEntry) : Row {
    override val id get() = search.id
    override val at get() = search.searchedAt
  }

  data class Asked(val questions: Conversations.Questions) : Row {
    override val id get() = questions.id
    override val at get() = questions.at
  }
}

/**
 * History, as the iOS app's `ReadingHistoryView` (docs/Features/history.md): what the person has
 * read, listened to and searched as one list gathered by when (Today, Yesterday, Previous 7 days,
 * Previous 30 days, then each month), each period's name pinned while its rows pass and folding
 * them away, the latest first, narrowed by the filters at the list's head and found within by the
 * field. A visit's row names the thing, when, for how long and how far, and opens where the
 * reader left it; a search's row runs it again. A row is forgotten by a swipe; the bar's menu
 * forgets the last hour, today or everything (asked first) and pauses history or takes it up
 * again. Signed in, the questions asked of SubmissionAI join it, a chat's on one day as one row
 * resuming the chat; a swipe on one deletes the chat, asked first.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun HistoryScreen(
  history: History,
  quran: QuranSource,
  catalog: Catalog,
  searches: Boolean,
  onBack: () -> Unit,
  onOpen: (Visit) -> Unit,
  onSearch: (String) -> Unit,
  onChat: (UUID) -> Unit,
) {
  val app = LocalContext.current.applicationContext as WikiSubmissionApp
  val visits by history.visits.collectAsStateWithLifecycle()
  val runs by history.searches.collectAsStateWithLifecycle()
  // Where a search ran is said by its scope's label, read once a launch.
  val scopes by app.scopes.all.collectAsStateWithLifecycle()
  LaunchedEffect(Unit) { app.scopes.load() }
  val communities = stringResource(R.string.communities)
  val paused by history.paused.collectAsStateWithLifecycle()
  val failed by history.failed.collectAsStateWithLifecycle()
  var part by rememberSaveable { mutableStateOf(if (searches) HistoryPart.Searches else HistoryPart.All) }
  var query by rememberSaveable { mutableStateOf("") }
  var folded by remember { mutableStateOf(setOf<When>()) }
  var managing by remember { mutableStateOf(false) }
  var forgetting by remember { mutableStateOf<Span?>(null) }
  val frame = LocalFrame.current
  // The account's questions to SubmissionAI; a guest's chats are kept nowhere to read back.
  var questions by remember { mutableStateOf(emptyList<Conversations.Questions>()) }
  var deleting by remember { mutableStateOf<Conversations.Questions?>(null) }
  val coroutines = rememberCoroutineScope()
  suspend fun loadQuestions() {
    if (history.isGuest) {
      questions = emptyList()
      return
    }
    runCatching { app.conversations.questions() }.onSuccess { questions = it }
  }
  LaunchedEffect(Unit) {
    loadQuestions()
    catalog.load()
    catalog.loadDocuments()
    history.refresh()
  }
  // The verses' words, which a reader comes back to find, in one read.
  val language = readingIn()
  val keys = visits.filter { it.kind == HistoryKind.Verse }.mapNotNull { VerseKey.parse(it.ref) }.distinct()
  val texts by produceState(emptyMap<String, String>(), keys, language) {
    runCatching { quran.texts(keys.filterNot { value.containsKey(it.toString()) }, language) }
      .onSuccess { found -> value = value + found.map { (k, v) -> k.toString() to Marks.plain(v) } }
  }

  val words = query.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
  fun holds(text: String) = words.all { text.contains(it, ignoreCase = true) }
  val kept = if (part == HistoryPart.Listening) visits.filter { it.listened } else visits
  val shownVisits = if (words.isEmpty()) kept else kept.filter { holds(listOf(it.ref, it.verseRange.orEmpty(), readableSlug(it.ref), texts[it.ref].orEmpty(), catalog.chapter(it.ref.toIntOrNull() ?: 0)?.titleEnglish.orEmpty()).joinToString(" ")) }
  val shownSearches = if (words.isEmpty()) runs else runs.filter { holds(it.query) }
  val shownQuestions = if (words.isEmpty()) questions else questions.filter { holds(it.latest) }
  val shown: List<Row> =
    when (part) {
      HistoryPart.Reading, HistoryPart.Listening -> shownVisits.map(Row::Look)
      HistoryPart.Searches -> shownSearches.map(Row::Searched)
      HistoryPart.Questions -> shownQuestions.map(Row::Asked)
      HistoryPart.All -> (shownVisits.map(Row::Look) + shownSearches.map(Row::Searched) + shownQuestions.map(Row::Asked)).sortedByDescending { it.at }
    }
  val isEmpty =
    when (part) {
      HistoryPart.All -> visits.isEmpty() && runs.isEmpty() && questions.isEmpty()
      HistoryPart.Reading -> visits.isEmpty()
      HistoryPart.Listening -> visits.none { it.listened }
      HistoryPart.Searches -> runs.isEmpty()
      HistoryPart.Questions -> questions.isEmpty()
    }
  val zone = ZoneId.systemDefault()
  val now = Instant.now()
  val list = rememberLazyListState()

  RoomScaffold(
    bar = {
      StackBar(
        onBack,
        title = { RoleText(stringResource(R.string.history), WSTokens.Role.label, Modifier.semantics { heading() }, maxLines = 1) },
        actions = {
          Box {
            BarGlyph(R.drawable.more_horiz, stringResource(R.string.manage_history)) { managing = true }
            Popover(managing, onClose = { managing = false }, width = PopoverWidth, trailing = true) {
              Column {
                MenuRow(stringResource(if (paused) R.string.resume_history else R.string.pause_history), if (paused) R.drawable.play_glyph else R.drawable.pause_glyph, {
                  managing = false
                  history.setPaused(!paused)
                })
                for (span in Span.entries) {
                  MenuRow(stringResource(span.label), R.drawable.trash_glyph, {
                    managing = false
                    forgetting = span
                  })
                }
              }
            }
          }
        },
        below = {
          val prompt = when (part) {
            HistoryPart.Searches -> R.string.searches
            HistoryPart.Questions -> R.string.questions
            HistoryPart.All -> R.string.history
            else -> R.string.history_prompt_reading
          }
          BarField(query, { query = it }, stringResource(prompt), list)
        },
      )
    },
  ) { bars ->
    LazyColumn(Modifier.fillMaxSize(), state = list, contentPadding = bars) {
      // The filters as the list's first row, a sideways scroll where they run past the width.
      item(key = "parts") {
        Row(
          Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.sm),
          horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
        ) {
          for (each in HistoryPart.entries) Chip(stringResource(each.label), each == part, { part = each })
        }
      }
      if (paused) {
        item(key = "paused") { Note(R.drawable.pause_glyph, stringResource(R.string.history_paused)) }
      }
      if (failed) {
        item(key = "failed") { Note(R.drawable.info_glyph, stringResource(R.string.history_not_saved)) }
      }
      if (isEmpty || shown.isEmpty()) {
        item(key = "empty") {
          EmptyState(
            if (!isEmpty) stringResource(R.string.history_none_found, query) else stringResource(emptyNote(part)),
            Modifier.padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.sm),
          )
        }
      }
      for ((period, rows) in byWhen(shown, LocalDate.now(zone), zone) { it.at }) {
        val open = period !in folded
        stickyHeader(key = "h$period") { PeriodHeader(period, open) { folded = if (open) folded + period else folded - period } }
        if (open) {
          items(rows, key = { it.id }) { row ->
            // A chat's questions are its own, so they go only with the chat and its answers, asked first.
            Forgettable(asks = row is Row.Asked, onForget = {
              when (row) {
                is Row.Look -> history.forget(row.visit)
                is Row.Searched -> history.forget(row.search)
                is Row.Asked -> deleting = row.questions
              }
            }) {
              when (row) {
                is Row.Look -> VisitRow(row.visit, catalog, texts, ago(row.at, now, zone)) { onOpen(row.visit) }
                is Row.Searched ->
                  SearchRow(
                    row.search,
                    row.search.scope.takeIf { it.isNotEmpty() }?.let { Scopes.label(it, scopes, communities) },
                    ago(row.at, now, zone),
                  ) { onSearch(row.search.query) }
                is Row.Asked -> QuestionsRow(row.questions, ago(row.at, now, zone)) { onChat(row.questions.conversation) }
              }
            }
          }
        }
      }
      // With rows alone, as the iOS app: under a search that finds nothing, the empty note stands alone.
      if (history.isGuest && shown.isNotEmpty()) {
        item(key = "guest") {
          Column(
            Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.lg),
            verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
            horizontalAlignment = Alignment.CenterHorizontally,
          ) {
            RoleText(stringResource(R.string.history_on_phone), WSTokens.Role.caption, tone = WSTokens.Color.ink3, align = TextAlign.Center)
            GlassAction(stringResource(R.string.sign_in), null, frame.openSettings, tone = WSTokens.Color.accent)
          }
        }
      }
    }
  }

  deleting?.let { asked ->
    AlertDialog(
      onDismissRequest = { deleting = null },
      title = { Text(stringResource(R.string.delete_chat_question)) },
      text = { Text(stringResource(R.string.questions_deleted_everywhere)) },
      confirmButton = {
        TextButton(onClick = {
          deleting = null
          // Gone from the list at once, every day of it; read again where the deletion fails.
          questions = questions.filter { it.conversation != asked.conversation }
          coroutines.launch { if (runCatching { app.conversations.remove(asked.conversation) }.isFailure) loadQuestions() }
        }) { Text(stringResource(R.string.delete_chat), color = WSTokens.Color.danger.color) }
      },
      dismissButton = { TextButton(onClick = { deleting = null }) { Text(stringResource(R.string.cancel)) } },
    )
  }

  forgetting?.let { span ->
    AlertDialog(
      onDismissRequest = { forgetting = null },
      title = { Text(stringResource(span.question)) },
      text = { Text(stringResource(if (history.isGuest) R.string.forget_on_phone else R.string.forget_everywhere)) },
      confirmButton = {
        TextButton(onClick = {
          forgetting = null
          history.forget(History.Part.All, span.since(Instant.now(), zone))
        }) { Text(stringResource(span.label), color = WSTokens.Color.danger.color) }
      },
      dismissButton = { TextButton(onClick = { forgetting = null }) { Text(stringResource(R.string.cancel)) } },
    )
  }
}

/** What an empty list says, by its filter. */
private fun emptyNote(part: HistoryPart): Int =
  when (part) {
    HistoryPart.All -> R.string.history_empty
    HistoryPart.Reading -> R.string.history_empty_reading
    HistoryPart.Listening -> R.string.history_empty_listening
    HistoryPart.Searches -> R.string.history_empty_searches
    HistoryPart.Questions -> R.string.history_empty_questions
  }

@Composable
private fun Note(glyph: Int, text: String) {
  Row(
    Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.sm),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Icon(painterResource(glyph), null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink2.color)
    RoleText(text, WSTokens.Role.subhead, tone = WSTokens.Color.ink2)
  }
}

/** A period's name with the chevron at its end that folds its rows away and opens them again. */
@Composable
internal fun PeriodHeader(period: When, open: Boolean, toggle: () -> Unit) {
  val turn by animateFloatAsState(if (open) 0f else -90f, label = "fold")
  Row(
    Modifier.fillMaxWidth()
      .background(WSTokens.Color.page.color)
      .rowPress(bleeds = false, onClick = toggle)
      .padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.sm)
      .semantics { heading() },
    verticalAlignment = Alignment.CenterVertically,
  ) {
    RoleText(period.title(), WSTokens.Role.label, Modifier.weight(1f))
    Icon(painterResource(R.drawable.chevron_down), null, Modifier.size(WSTokens.Icon.sm).rotate(turn), tint = WSTokens.Color.ink2.color)
  }
}

/**
 * A row a swipe from its trailing end forgets. One that `asks` first springs back while the
 * question is put, and goes only once it is answered.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun Forgettable(onForget: () -> Unit, asks: Boolean = false, content: @Composable () -> Unit) {
  val state =
    rememberSwipeToDismissBoxState(confirmValueChange = {
      if (it == SwipeToDismissBoxValue.EndToStart) onForget()
      it == SwipeToDismissBoxValue.EndToStart && !asks
    })
  SwipeToDismissBox(
    state,
    enableDismissFromStartToEnd = false,
    backgroundContent = {
      Box(Modifier.fillMaxSize().background(WSTokens.Color.danger.color).padding(horizontal = WSTokens.Space.pageMargin), contentAlignment = Alignment.CenterEnd) {
        Icon(painterResource(R.drawable.trash_glyph), stringResource(R.string.forget), Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.accentInk.color)
      }
    },
  ) {
    Box(Modifier.background(WSTokens.Color.page.color)) { content() }
  }
}

@Composable
private fun VisitRow(visit: Visit, catalog: Catalog, texts: Map<String, String>, ago: String, open: () -> Unit) {
  Line(visit.glyph, ago, open) {
    RoleText(visit.title(catalog), WSTokens.Role.label, maxLines = 2)
    // A verse's words, which a reader comes back to find, are given room to be recognized.
    visit.subtitle(catalog, texts)?.let { RoleText(it, WSTokens.Role.subhead, tone = WSTokens.Color.ink2, maxLines = if (visit.kind == HistoryKind.Verse) 4 else 2) }
    val said = facts(visit, catalog)
    if (said.isNotEmpty() || visit.listened) {
      Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalAlignment = Alignment.CenterVertically) {
        if (said.isNotEmpty()) RoleText(said, WSTokens.Role.caption, tone = WSTokens.Color.ink3)
        if (visit.listened) Icon(painterResource(R.drawable.headphones_glyph), stringResource(R.string.listened), Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
      }
    }
  }
}

@Composable
private fun SearchRow(search: SearchEntry, where: String?, ago: String, run: () -> Unit) {
  Line(R.drawable.search, ago, run) {
    RoleText(search.query, WSTokens.Role.label, maxLines = 2)
    // Where it ran, under its words, as the iOS app's row; a search of everything says nothing.
    if (!where.isNullOrEmpty()) RoleText(where, WSTokens.Role.caption, tone = WSTokens.Color.ink3)
  }
}

/** A chat's questions on a day: the latest, and how many were asked, resuming the chat. */
@Composable
private fun QuestionsRow(asked: Conversations.Questions, ago: String, resume: () -> Unit) {
  Line(R.drawable.sparkle_glyph, ago, resume, onClickLabel = stringResource(R.string.resumes_chat)) {
    RoleText(asked.latest, WSTokens.Role.label, maxLines = 2)
    RoleText(
      if (asked.count > 1) stringResource(R.string.ai_questions_count, asked.count) else stringResource(R.string.submission_ai),
      WSTokens.Role.caption,
      tone = WSTokens.Color.ink3,
    )
  }
}

/** A row of the list: its glyph, what it is, and how long ago at its trailing end. */
@Composable
private fun Line(glyph: Int, ago: String, onClick: () -> Unit, onClickLabel: String? = null, content: @Composable () -> Unit) {
  Row(
    Modifier.fillMaxWidth()
      .rowPress(bleeds = false, onClickLabel = onClickLabel, onClick = onClick)
      .padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.sm),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
    verticalAlignment = Alignment.Top,
  ) {
    Box(Modifier.width(WSTokens.Icon.lg), contentAlignment = Alignment.Center) {
      Icon(painterResource(glyph), null, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink3.color)
    }
    Column(Modifier.weight(1f)) { content() }
    Spacer(Modifier.width(WSTokens.Space.xs))
    RoleText(ago, WSTokens.Role.subhead, tone = WSTokens.Color.ink3, features = TABULAR, maxLines = 1)
  }
}

/**
 * How long and how far: "12 min · Finished", or a share. Time spent shows from a minute: most
 * looks are a glance. A sura's verses read already lead the row.
 */
@Composable
private fun facts(visit: Visit, catalog: Catalog): String {
  val long = if (visit.seconds < 60) null else stringResource(R.string.minutes_spent, (visit.seconds / 60.0).roundToInt())
  val far =
    when {
      visit.isFinished(visit.verses(catalog)) -> stringResource(R.string.finished)
      visit.kind == HistoryKind.Chapter && visit.verseRange != null -> null
      visit.place("page") != null -> stringResource(R.string.page_number, visit.place("page") ?: 0)
      (visit.progress ?: 0.0) > 0 -> "${((visit.progress ?: 0.0) * 100).roundToInt()}%"
      else -> null
    }
  return listOfNotNull(long, far).joinToString(" · ")
}

/** How long ago, the same in every period (`Ago`). */
@Composable
private fun ago(at: Instant, now: Instant, zone: ZoneId): String =
  when (val said = Ago.since(at, now, zone)) {
    Ago.JustNow -> stringResource(R.string.just_now)
    is Ago.Minutes -> stringResource(R.string.minutes_ago, said.count)
    is Ago.Hours -> stringResource(R.string.hours_ago, said.count)
    Ago.Yesterday -> stringResource(R.string.when_yesterday)
    is Ago.Day -> (if (said.withYear) withYear else sameYear).format(said.date)
  }

private val sameYear: DateTimeFormatter = DateTimeFormatter.ofPattern("MMM d")
private val withYear: DateTimeFormatter = DateTimeFormatter.ofPattern("MMM d, yyyy")
