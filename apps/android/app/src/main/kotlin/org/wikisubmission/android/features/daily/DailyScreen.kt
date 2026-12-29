package org.wikisubmission.android.features.daily

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.gestures.snapping.rememberSnapFlingBehavior
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.intl.Locale
import androidx.compose.ui.text.toUpperCase
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LifecycleResumeEffect
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.time.format.TextStyle
import java.time.temporal.WeekFields
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.Lede
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.MediaAction
import org.wikisubmission.android.design.PrimaryAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.android.features.quran.Bookmarks
import org.wikisubmission.android.features.quran.Catalog
import org.wikisubmission.android.features.quran.QuranSource
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.tokens.LocalDarkAppearance
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * What the Daily reading holds, as the iOS app's `DailyModel`: the days read, the dates a read has
 * covered, and the last read's failure. A day held stays while it is read again, so a read that
 * fails never empties what was shown.
 */
class DailyModel(private val reads: DailyReads) {
  var days by mutableStateOf<Map<String, QuranDay>>(emptyMap())
    private set
  private var asked by mutableStateOf<Set<String>>(emptySet())
  var failure by mutableStateOf<Load.Failed?>(null)
    private set
  private val readWhole = mutableSetOf<String>()
  private val reading = mutableSetOf<String>()

  fun isAsked(date: String) = date in asked

  /** The strip around the day chosen, whole, and today and tomorrow apart. */
  suspend fun load(around: String) {
    val strip = DailyCalendar.strip(around)
    val today = DailyCalendar.today()
    val shown = read(strip.first(), strip.last(), whole = true)
    val latest = read(today, DailyCalendar.adding(1, today), whole = true)
    failure = shown ?: latest
  }

  /** A day chosen: its strip whole where it is not already. */
  suspend fun choose(day: String) {
    val strip = DailyCalendar.strip(day)
    if (strip.all { it in readWhole }) return
    failure = read(strip.first(), strip.last(), whole = true)
  }

  /** A month's days, covers only; the failure, none where it came back. */
  suspend fun month(start: String): Load.Failed? {
    val all = DailyCalendar.days(start)
    return if (all.isEmpty()) null else read(all.first(), all.last(), whole = false)
  }

  /** The strip scrolled back to a date not read: the fortnight ending at it, covers only. */
  suspend fun reveal(date: String) {
    if (date in asked || date in reading) return
    val span = DailyCalendar.span(DailyCalendar.adding(-13, date), date)
    reading += span
    try {
      read(span.first(), date, whole = false)
    } finally {
      reading -= span.toSet()
    }
  }

  private suspend fun read(from: String, to: String, whole: Boolean): Load.Failed? {
    val got = Load.of { reads.days(from, to, whole) }
    val read = (got as? Load.Ready)?.value ?: return got as? Load.Failed
    val span = DailyCalendar.span(from, to)
    val found = read.map { it.date }.toSet()
    val next = days.toMutableMap()
    for (date in span) if (date !in found) next.remove(date)
    for (day in read) {
      // A day read whole keeps its study and cards when the calendar reads it again without.
      if (!whole && day.date in readWhole && next[day.date] != null) continue
      next[day.date] = day
    }
    days = next
    asked = asked + span
    if (whole) readWhole += span
    return null
  }
}

/** "Monday, November 23". */
fun longDate(day: String): String =
  DailyCalendar.date(day)?.format(DateTimeFormatter.ofPattern("EEEE, MMMM d", java.util.Locale.getDefault())) ?: day

/** "November", or "November 2025" in another year. */
private fun monthName(day: String): String {
  val date = DailyCalendar.date(day) ?: return day
  val pattern = if (day.take(4) == DailyCalendar.today().take(4)) "LLLL" else "LLLL yyyy"
  return date.format(DateTimeFormatter.ofPattern(pattern, java.util.Locale.getDefault()))
}

/** "Mon", for a strip's column. */
private fun weekday(day: String): String =
  DailyCalendar.date(day)?.dayOfWeek?.getDisplayName(TextStyle.SHORT, java.util.Locale.getDefault()) ?: ""

/**
 * The Daily reading (`/quran/daily`), as the iOS app's `DailyView`: one day for everyone. The
 * calendar leads, a strip of the days' covers seven at a time (the five before today, today and
 * tomorrow, scrolled back for the days before; Month opens any in a sheet), a day to come locked.
 * Beneath it the day chosen as its cover card, with Learn and Flashcards. A read that fails says so
 * with Try again.
 */
@Composable
fun DailyScreen(
  day: String?,
  reads: DailyReads,
  quran: QuranSource,
  catalog: Catalog,
  bookmarks: Bookmarks,
  onBack: () -> Unit,
  onVerse: (VerseKey) -> Unit,
) {
  var today by rememberSaveable { mutableStateOf(DailyCalendar.today()) }
  val model = remember(reads) { DailyModel(reads) }
  var chosen by rememberSaveable { mutableStateOf(day?.let { minOf(it, DailyCalendar.adding(1, today)) } ?: today) }
  var monthOpen by remember { mutableStateOf(false) }
  var studying by remember { mutableStateOf<QuranDay?>(null) }
  var deck by remember { mutableStateOf<QuranDay?>(null) }
  val scope = rememberCoroutineScope()
  val context = LocalContext.current
  LifecycleResumeEffect(context) {
    fun refresh() {
      val now = DailyCalendar.today()
      if (now == today) return
      chosen = DailyCalendar.followToday(chosen, today, now)
      today = now
    }
    val receiver = object : BroadcastReceiver() {
      override fun onReceive(context: Context, intent: Intent) = refresh()
    }
    val changes = IntentFilter(Intent.ACTION_DATE_CHANGED).apply {
      addAction(Intent.ACTION_TIME_CHANGED)
      addAction(Intent.ACTION_TIMEZONE_CHANGED)
    }
    ContextCompat.registerReceiver(context, receiver, changes, ContextCompat.RECEIVER_NOT_EXPORTED)
    refresh()
    onPauseOrDispose { context.unregisterReceiver(receiver) }
  }
  LaunchedEffect(today) {
    catalog.load()
    model.load(chosen)
  }
  LaunchedEffect(chosen) { model.choose(chosen) }

  // The strip's days: a season back from today, or from the day chosen where earlier, to tomorrow.
  val stripDays = remember(chosen, today) {
    val first = minOf(DailyCalendar.adding(-90, today), DailyCalendar.strip(chosen).first())
    DailyCalendar.span(first, DailyCalendar.adding(1, today))
  }
  val strip = rememberLazyListState(initialFirstVisibleItemIndex = stripDays.indexOf(DailyCalendar.strip(chosen).first()).coerceAtLeast(0))

  RoomScaffold(bar = { StackBar(onBack, title = {}) }) { bars ->
    Column(
      Modifier.fillMaxSize()
        .verticalScroll(rememberScrollState())
        .padding(top = bars.calculateTopPadding(), bottom = bars.calculateBottomPadding() + WSTokens.Space.xl)
        .padding(horizontal = WSTokens.Space.pageMargin),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
    ) {
      // The large title, the day chosen beneath it in the lede, as the iOS app heads the page.
      Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
        RoleText(stringResource(R.string.daily_reading), WSTokens.Role.title, Modifier.semantics { heading() })
        Lede(longDate(chosen))
      }
      Calendar(model, stripDays, strip, chosen, today, onChoose = { chosen = it }, onMonth = { monthOpen = true })
      val held = model.days[chosen]
      val failure = model.failure
      when {
        held != null ->
          DailyCover(
            held,
            kind = stringResource(if (held.passage) R.string.passage else R.string.topic),
            reference = studyReference(held, catalog).orEmpty(),
            future = chosen > today,
            cards = if (held.hasCards && chosen <= today) ({ deck = held }) else null,
            study = if (held.hasStudy) ({ studying = held }) else null,
          )
        !model.isAsked(chosen) && failure != null -> LoadView(failure, retry = { scope.launch { model.load(chosen) } }) {}
        model.isAsked(chosen) -> EmptyState(stringResource(R.string.no_day_written))
      }
    }
  }

  if (monthOpen) {
    MonthSheet(model, chosen, today, onClose = { monthOpen = false }) { picked ->
      chosen = picked
      monthOpen = false
      val start = stripDays.indexOf(DailyCalendar.strip(picked).first())
      if (start >= 0) scope.launch { strip.scrollToItem(start) }
    }
  }
  studying?.let { held ->
    StudySheet(held, quran, catalog, bookmarks, onVerse, onClose = { studying = null }, cards = if (held.hasCards && held.date <= today) ({ studying = null; deck = held }) else null)
  }
  deck?.let { held -> DeckCover(held, quran, catalog, bookmarks, onVerse, onClose = { deck = null }) }
}

/**
 * The strip as one of Practices' modules: on glass, headed by the month in the quiet caption with
 * Month as small glass at the trailing end; seven days to a width, a day to a swipe, the days
 * before read as they come into view.
 */
@Composable
private fun Calendar(
  model: DailyModel,
  days: List<String>,
  state: androidx.compose.foundation.lazy.LazyListState,
  chosen: String,
  today: String,
  onChoose: (String) -> Unit,
  onMonth: () -> Unit,
) {
  Column(
    Modifier.fillMaxWidth().glassSurface().padding(WSTokens.Space.md),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    Row(verticalAlignment = Alignment.CenterVertically) {
      ModuleHead(R.drawable.calendar_glyph, monthName(chosen), Modifier.weight(1f))
      GlassAction(stringResource(R.string.month), null, onMonth)
    }
    BoxWithConstraints(Modifier.fillMaxWidth()) {
      val gap = WSTokens.Space.xs
      // Each tile holds the room for its own edge (`DayTile`), so seven fit the row's width.
      val width = (maxWidth - gap * 6) / 7
      LazyRow(
        Modifier.fillMaxWidth(),
        state = state,
        contentPadding = PaddingValues(),
        horizontalArrangement = Arrangement.spacedBy(gap),
        flingBehavior = rememberSnapFlingBehavior(state),
      ) {
        items(days, key = { it }) { date ->
          LaunchedEffect(date) { if (!model.isAsked(date)) model.reveal(date) }
          Column(Modifier.width(width), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 2)) {
            RoleText(weekday(date).toUpperCase(Locale.current), WSTokens.Role.badge, tone = WSTokens.Color.ink3, weight = FontWeight.SemiBold, maxLines = 1)
            DayTile(date, model.days[date], date == today, date > today, date == chosen) { onChoose(date) }
          }
        }
      }
    }
  }
}

/** Room around the strip for the chosen day's edge, which stands a little outside its tile. */
private val STRIP_EDGE = WSTokens.Space.xs / 1.5f

/** A module's heading, as Practices heads its own: a glyph and the name in capitals in the quiet caption. */
@Composable
private fun ModuleHead(glyph: Int, title: String, modifier: Modifier = Modifier) {
  Row(modifier.semantics(mergeDescendants = true) { heading() }, horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalAlignment = Alignment.CenterVertically) {
    Icon(painterResource(glyph), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
    RoleText(title.toUpperCase(Locale.current), WSTokens.Role.caption, tone = WSTokens.Color.ink3, weight = FontWeight.SemiBold, maxLines = 1)
  }
}

/**
 * A day on the calendar, as the iOS app's `DailyDayTile`: its sura's painting at the cover's shape
 * with its date on a dark chip; a day with no painting the plain fill; a date to come a shade
 * apart and, where its day is written, blurred and locked. Today has a dot at its foot, the day
 * chosen an edge in the accent.
 */
@Composable
private fun DayTile(date: String, day: QuranDay?, isToday: Boolean, future: Boolean, chosen: Boolean, onClick: () -> Unit) {
  val shape = RoundedCornerShape(WSTokens.Radius.control)
  val spoken = listOfNotNull(longDate(date), day?.theme, if (future) stringResource(R.string.not_open_yet) else null).joinToString(", ")
  val edge = STRIP_EDGE
  Box(
    Modifier.fillMaxWidth()
      .then(if (chosen) Modifier.border(WSTokens.hairline * 2.5f, WSTokens.Color.accent.color, RoundedCornerShape(WSTokens.Radius.control + WSTokens.Space.xs / 2)).padding(edge) else Modifier.padding(edge))
      .clearAndSetSemantics {
        contentDescription = spoken
        role = Role.Button
        selected = chosen
        onClick { onClick(); true }
      },
  ) {
    Box(
      Modifier.fillMaxWidth()
        .aspectRatio(WSTokens.Aspect.cover)
        .clip(shape)
        .background((if (future) WSTokens.Color.inset else WSTokens.Color.fill).color)
        .clickable(onClick = onClick),
    ) {
      val chapter = day?.chapter
      if (day != null && chapter != null) {
        DailyArt(
          day,
          Modifier.matchParentSize().then(if (future) Modifier.blur(WSTokens.hairline * 3).alpha(LOCKED) else Modifier),
          pixels = 240,
          shade = Shade.None,
        )
        if (future) Box(Modifier.matchParentSize().background(Color.Black.copy(alpha = 0.4f)))
      }
      if (future && day != null) {
        Icon(painterResource(R.drawable.lock_glyph), contentDescription = null, Modifier.align(Alignment.Center).size(WSTokens.Icon.sm), tint = WSTokens.Color.accentInk.color.copy(alpha = 0.85f))
      }
      // The date: white on a dark chip over a painting, the quiet ink on the plain fill.
      val painted = day?.chapter != null
      RoleText(
        DailyCalendar.number(date),
        WSTokens.Role.badge,
        Modifier.padding(WSTokens.Space.xs / 2)
          .then(if (painted) Modifier.clip(RoundedCornerShape(WSTokens.Space.xs)).background(Color.Black.copy(alpha = 0.45f)) else Modifier)
          .padding(horizontal = WSTokens.Space.xs / 1.5f),
        tone = if (painted) WSTokens.Color.accentInk else WSTokens.Color.ink3,
        weight = FontWeight.SemiBold,
        features = TABULAR,
        maxLines = 1,
      )
      if (isToday) {
        Box(
          Modifier.align(Alignment.BottomCenter)
            .padding(bottom = WSTokens.Space.xs - WSTokens.hairline)
            .size(WSTokens.Space.xs + WSTokens.hairline * 3)
            .clip(CircleShape)
            .background(WSTokens.Color.accentInk.color)
            .border(WSTokens.hairline * 2, WSTokens.Color.accent.color, CircleShape),
        )
      }
    }
  }
}

/** A locked day's painting, dimmed. */
private const val LOCKED = 0.6f

/**
 * The day chosen as a picture card, as the iOS app's `DailyCover`: its painting shaded at its head
 * and foot, the kind of day in the quiet caption, the title and the passage at the top; at its foot
 * Learn, which leads, with Flashcards beside it, each only where the day has it, and for a day to
 * come a line on when it opens. Dark in either appearance.
 */
@Composable
private fun DailyCover(day: QuranDay, kind: String, reference: String, future: Boolean, cards: (() -> Unit)?, study: (() -> Unit)?) {
  val ink = WSTokens.Color.accentInk
  CompositionLocalProvider(LocalDarkAppearance provides true) {
    Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(WSTokens.Radius.card))) {
      DailyArt(day, Modifier.matchParentSize(), pixels = 1600, shade = Shade.Both)
      Column(Modifier.fillMaxWidth().padding(WSTokens.Space.md)) {
        Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 2)) {
          RoleText(kind.toUpperCase(Locale.current), WSTokens.Role.caption, Modifier.alpha(0.78f), tone = ink, weight = FontWeight.SemiBold, maxLines = 1)
          RoleText(day.theme, WSTokens.Role.title, Modifier.semantics { heading() }, tone = ink)
          if (reference.isNotEmpty()) RoleText(reference, WSTokens.Role.subhead, Modifier.alpha(0.78f), tone = ink, weight = FontWeight.Light)
        }
        Spacer(Modifier.height(WSTokens.Figure.section))
        Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
          if (study != null) {
            Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm), verticalAlignment = Alignment.CenterVertically) {
              PrimaryAction(stringResource(R.string.learn), study, Modifier.weight(1f), glyph = R.drawable.book_outline)
              if (cards != null) MediaAction(stringResource(R.string.flashcards), cards, glyph = R.drawable.cards_glyph)
            }
          } else if (cards != null) {
            PrimaryAction(stringResource(R.string.flashcards), cards, glyph = R.drawable.cards_glyph)
          }
          if (future) RoleText(stringResource(R.string.opens_on, longDate(day.date)), WSTokens.Role.caption, Modifier.alpha(0.72f), tone = ink)
        }
      }
    }
  }
}

/**
 * The month in a sheet, as the iOS app's `DailyMonthSheet`: its weeks as the phone's calendar
 * begins them, every day a tile, a tap choosing it; the bar's steps move a month at a time, up to
 * the month tomorrow is in.
 */
@Composable
private fun MonthSheet(model: DailyModel, chosen: String, today: String, onClose: () -> Unit, choose: (String) -> Unit) {
  var month by remember { mutableStateOf(DailyCalendar.monthStart(chosen)) }
  var failure by remember { mutableStateOf<Load.Failed?>(null) }
  val last = DailyCalendar.monthStart(DailyCalendar.adding(1, today))
  val scope = rememberCoroutineScope()
  LaunchedEffect(month) {
    failure = null
    val shown = month
    val failed = model.month(shown)
    if (shown == month) failure = failed
  }
  val first = WeekFields.of(java.util.Locale.getDefault()).firstDayOfWeek
  val start = DailyCalendar.date(month)
  val blanks = start?.let { (it.dayOfWeek.value - first.value + 7) % 7 } ?: 0
  val initials = (0 until 7).map { first.plus(it.toLong()).getDisplayName(TextStyle.NARROW, java.util.Locale.getDefault()) }
  Sheet(onDismiss = onClose, detents = Detents.MediumLarge) {
    SheetBar(
      monthName(month),
      leading = { BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose) },
      trailing = {
        BarGlyph(R.drawable.chevron_back, stringResource(R.string.previous_month)) { month = DailyCalendar.month(-1, month) }
        BarGlyph(R.drawable.chevron_forward, stringResource(R.string.next_month), enabled = month < last) { month = DailyCalendar.month(1, month) }
      },
    )
    LazyVerticalGrid(
      GridCells.Fixed(7),
      Modifier.fillMaxWidth().weight(1f),
      contentPadding = PaddingValues(horizontal = WSTokens.Space.sheetMargin, vertical = WSTokens.Space.sm),
      horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    ) {
      items(initials.size) { i ->
        RoleText(initials[i], WSTokens.Role.badge, Modifier.fillMaxWidth().clearAndSetSemantics {}, tone = WSTokens.Color.ink3, weight = FontWeight.SemiBold, align = androidx.compose.ui.text.style.TextAlign.Center)
      }
      items(blanks) { Spacer(Modifier) }
      val all = DailyCalendar.days(month)
      items(all.size) { i ->
        val date = all[i]
        DayTile(date, model.days[date], date == today, date > today, date == chosen) { choose(date) }
      }
      failure?.let { failed ->
        item(span = { androidx.compose.foundation.lazy.grid.GridItemSpan(7) }) {
          LoadView(failed, retry = { scope.launch { failure = model.month(month) } }) {}
        }
      }
    }
  }
}
