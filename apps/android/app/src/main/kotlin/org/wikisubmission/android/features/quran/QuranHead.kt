package org.wikisubmission.android.features.quran

import androidx.compose.runtime.LaunchedEffect
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.features.history.title
import org.wikisubmission.android.features.history.Visit
import org.wikisubmission.android.features.history.HistoryKind
import org.wikisubmission.android.features.history.History
import org.wikisubmission.android.features.daily.DailyCard
import org.wikisubmission.android.features.daily.DeckCover
import org.wikisubmission.android.features.daily.DailyReads
import org.wikisubmission.android.features.daily.QuranDay
import org.wikisubmission.android.features.daily.StudySheet

import androidx.compose.runtime.remember
import androidx.compose.runtime.collectAsState
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.paint
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.painter.BitmapPainter
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.intl.Locale
import androidx.compose.ui.text.toUpperCase
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.TextUnitType
import java.time.Instant
import org.wikisubmission.android.R
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.ProgressLine
import org.wikisubmission.android.design.RedactedText
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.android.design.rememberCover
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * The head of the Quran's front, as the iOS app's `QuranHead`: the day's row (the day's verse,
 * then where the reader is), then the languages read, which raise their choices, and the ways in
 * that need no choosing, Bookmarks and Random.
 */
@Composable
fun QuranHead(
  chapters: List<Chapter>,
  quran: QuranSource,
  catalog: Catalog,
  days: DayVerses,
  daily: DailyReads,
  bookmarks: Bookmarks,
  places: List<VerseKey>,
  onVerse: (VerseKey) -> Unit,
  onBookmarks: () -> Unit,
  onDaily: () -> Unit,
  history: History,
  onVisit: (Visit) -> Unit,
) {
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
    QuranToday(chapters, quran, catalog, days, daily, bookmarks, places, onVerse, onDaily, history, onVisit)
    BookRow(chapters, quran, onBookmarks, onVerse)
  }
}

/** Keep the leading card in place when returning to Explore or Quran while today's row refreshes. */
private class TodayCards : ViewModel() {
  var reading: QuranDay? = null
}

/**
 * The day's row with the sheets its cards raise (Learn's study, Flashcards' deck): the Quran tab's
 * head, and Explore's book section, `compact` there, a little lower, as the iOS app's `TodayRow`.
 */
@Composable
internal fun QuranToday(
  chapters: List<Chapter>,
  quran: QuranSource,
  catalog: Catalog,
  days: DayVerses,
  daily: DailyReads,
  bookmarks: Bookmarks,
  places: List<VerseKey>,
  onVerse: (VerseKey) -> Unit,
  onDaily: () -> Unit,
  history: History,
  onVisit: (Visit) -> Unit,
  compact: Boolean = false,
) {
  var studying by remember { mutableStateOf<QuranDay?>(null) }
  var deck by remember { mutableStateOf<QuranDay?>(null) }
  studying?.let { day ->
    StudySheet(day, quran, catalog, bookmarks, onVerse, onClose = { studying = null }, cards = if (day.hasCards) ({ studying = null; deck = day }) else null)
  }
  // Done closes onto the day's reading, as the iOS app's deck does.
  deck?.let { day -> DeckCover(day, quran, catalog, bookmarks, onVerse, onClose = { deck = null }, onDone = { deck = null; onDaily() }) }
  // The latest look at the Quran in History, while it keeps one and is not paused.
  val visits by history.visits.collectAsStateWithLifecycle()
  val paused by history.paused.collectAsStateWithLifecycle()
  val latest = if (paused) null else visits.firstOrNull { it.kind != HistoryKind.Work && it.kind.isValid(it.ref) }
  TodayRow(chapters, quran, catalog, days, daily, places, latest, onVerse, onVisit, onDaily, onLearn = { studying = it }, onCards = { deck = it }, compact = compact)
}

/**
 * The languages, the bookmarks and a verse at random, one row in glass, as the iOS app's
 * `BookRow`: the labels whole on one line, the row scrolling sideways where they outgrow it.
 */
@Composable
internal fun BookRow(chapters: List<Chapter>, quran: QuranSource, onBookmarks: () -> Unit, onVerse: (VerseKey) -> Unit) {
  var choosingLanguages by remember { mutableStateOf(false) }
  if (choosingLanguages) LanguagesSheet(quran) { choosingLanguages = false }
  Row(
    Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = WSTokens.Space.pageMargin),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    // The languages read first, by their marks, raising their choices (`LanguagesSheet`).
    val choices by LocalReaderSettings.current.choices.collectAsState()
    val names = (listOf(if (choices.readsOriginal) stringResource(R.string.arabic) else choices.primary.label) + choices.besides.map { it.label })
    val marks = (listOf(if (choices.readsOriginal) "AR" else choices.primary.mark) + choices.besides.map { it.mark }).joinToString(" · ")
    GlassAction(marks, R.drawable.website_glyph, { choosingLanguages = true }, description = stringResource(R.string.languages_label, listed(names)))
    GlassAction(stringResource(R.string.bookmarks), R.drawable.bookmark_outline, onBookmarks)
    GlassAction(
      stringResource(R.string.random),
      R.drawable.dice_glyph,
      onClick = { DayVerses.random(chapters)?.let(onVerse) },
      description = stringResource(R.string.random_verse),
    )
  }
}

/**
 * The day's row that swipes, the Daily reading's card first where a day is written for today: each card the page's width less a step, so the next one's edge says
 * the row swipes, the two the height of the taller and at least the row's least height.
 */
@Composable
private fun TodayRow(
  chapters: List<Chapter>,
  quran: QuranSource,
  catalog: Catalog,
  days: DayVerses,
  daily: DailyReads,
  places: List<VerseKey>,
  latest: Visit?,
  onVerse: (VerseKey) -> Unit,
  onVisit: (Visit) -> Unit,
  onDaily: () -> Unit,
  onLearn: (QuranDay) -> Unit,
  onCards: (QuranDay) -> Unit,
  compact: Boolean = false,
) {
  val cards = viewModel { TodayCards() }
  val date = remember { DailyReads.today() }
  val today by produceState(cards.reading?.takeIf { it.date == date }, daily, date) {
    try {
      val refreshed = daily.day(date)
      cards.reading = refreshed
      value = refreshed
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
      throw cancelled
    } catch (_: Exception) {
      // A missed refresh leaves the same day's reading in place.
    }
  }
  val margin = WSTokens.Space.pageMargin
  BoxWithConstraints(Modifier.fillMaxWidth()) {
    val width = maxWidth - margin * 2 - WSTokens.Space.lg
    Row(
      Modifier.horizontalScroll(rememberScrollState())
        .padding(horizontal = margin)
        .height(IntrinsicSize.Max),
      horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    ) {
      val card = Modifier.width(width).heightIn(min = if (compact) COMPACT_HEIGHT else ROW_HEIGHT).fillMaxHeight()
      today?.let { day ->
        // The others' width, the title wrapping in it: Learn alone always stands whole there.
        DailyCard(day, onOpen = onDaily, onLearn = { onLearn(day) }, onCards = { onCards(day) }, card)
      }
      DayVerseCard(chapters, quran, days, onVerse, card)
      ContinueTile(chapters, catalog, places.firstOrNull(), latest, onVerse, onVisit, card)
    }
  }
}

/** The row's least height, 280, as the site's `day-row` holds it, and 240 on Explore's. */
private val ROW_HEIGHT: Dp = WSTokens.Space.xl * 7
private val COMPACT_HEIGHT: Dp = WSTokens.Space.xl * 6

/**
 * The day's verse on glass, whole, in the book's serif, under the day's theme, with its citation
 * at the card's foot; a tap opens it in its sura. Another draws a verse from the whole book in its
 * place for as long as the front stands. Where the day's verse cannot be read, one drawn for the
 * day from the whole book stands in. Until its words come, the card holds their room.
 */
@Composable
private fun DayVerseCard(
  chapters: List<Chapter>,
  quran: QuranSource,
  days: DayVerses,
  onVerse: (VerseKey) -> Unit,
  modifier: Modifier,
) {
  // Null while the day is read; a read that fails is a day without a verse of its own.
  val today by produceState<Result<DayVerse?>?>(null, days) { value = Result.success(days.today()) }
  var drawn by rememberSaveable { mutableStateOf<String?>(null) }
  val drawnKey = drawn?.let(VerseKey::parse)
  val key =
    when {
      drawnKey != null -> drawnKey
      today == null -> null
      else -> today?.getOrNull()?.key ?: DayVerses.random(chapters, day = Instant.now())
    }
  val language = readingIn()
  val text by produceState<String?>(null, key, language) {
    value = null
    if (key != null) value = runCatching { quran.texts(listOf(key), language)[key] }.getOrNull()?.let(Marks::plain)
  }
  val theme =
    if (drawnKey != null) stringResource(R.string.another_verse)
    else today?.getOrNull()?.theme ?: stringResource(R.string.verse_of_the_day)
  val citation = key?.let { "${chapters.firstOrNull { c -> c.number == it.chapter }?.title(language) ?: it.chapter}, $it" }

  Column(
    modifier.glassSurface()
      .clip(RoundedCornerShape(WSTokens.Radius.card))
      .clickable(enabled = key != null, onClickLabel = stringResource(R.string.opens_verse)) { key?.let(onVerse) }
      .padding(WSTokens.Space.md),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    Row(verticalAlignment = Alignment.CenterVertically) {
      Eyebrow(theme, Modifier.weight(1f), tone = WSTokens.Color.ink3)
      GlassAction(
        label = null,
        glyph = R.drawable.refresh,
        onClick = { DayVerses.random(chapters)?.let { drawn = it.toString() } },
        description = stringResource(R.string.another_verse),
      )
    }
    Crossfade(text to citation, animationSpec = tween(WSTokens.Motion.Duration.page), label = "verse") { (words, cited) ->
      Column(Modifier.fillMaxWidth()) {
        if (words != null) {
          // The book's serif at the quote's size, upright: the quote role's slant is for a quote
          // set apart, and a verse stands as the reader sets it.
          Directed(language) {
            RoleText(Quotation.marks(words, language.rightToLeft), WSTokens.Role.quote, Modifier.fillMaxWidth(), italic = false)
          }
        } else {
          RedactedText(stringResource(R.string.verse_placeholder), WSTokens.Role.quote)
        }
      }
    }
    Spacer(Modifier.weight(1f))
    if (text != null && citation != null) {
      RoleText(citation, WSTokens.Role.subhead, tone = WSTokens.Color.ink2)
    } else {
      RedactedText(stringResource(R.string.citation_placeholder), WSTokens.Role.subhead)
    }
  }
}

/**
 * Where the reader is, as Apple Books holds up the book being read and as the iOS app's
 * `ContinueTile`: the latest look at the Quran in History (a sura by the verses read, or Read
 * again once read through; a verse to return to; a document with how far), on its cover,
 * darkened at its head and foot, with a bar of how far through; a tap opens it where History
 * opens it. With History empty or paused, the reader's kept place, else the first sura to begin.
 */
@Composable
private fun ContinueTile(chapters: List<Chapter>, catalog: Catalog, place: VerseKey?, latest: Visit?, onVerse: (VerseKey) -> Unit, onVisit: (Visit) -> Unit, modifier: Modifier) {
  val face = latest?.let { visitFace(it, chapters, catalog, onVisit) } ?: keptFace(chapters, place, onVerse) ?: return
  val image = rememberCover(face.visual, COVER_PIXELS)
  val ink = WSTokens.Color.accentInk
  val shape = RoundedCornerShape(WSTokens.Radius.card)
  // An appendix's title is read from the documents, which this page may not have asked for.
  LaunchedEffect(latest?.kind) { if (latest?.kind == HistoryKind.Appendix || latest?.kind == HistoryKind.Introduction) catalog.loadDocuments() }

  Box(
    modifier.clip(shape)
      .background(face.tone.color)
      .clickable(onClick = face.open)
      .clearAndSetSemantics {
        contentDescription = face.label
        role = Role.Button
        onClick { face.open(); true }
      },
  ) {
    // Drawn as the card's ground, so the painting's own height never sets the row's.
    if (image != null) {
      Box(Modifier.matchParentSize().paint(BitmapPainter(image), sizeToIntrinsics = false, contentScale = ContentScale.Crop))
    }
    // Darkened at the head and foot, where the words stand, as the iOS app's card is.
    Box(
      Modifier.matchParentSize().background(
        Brush.verticalGradient(0f to Color.Black.copy(alpha = HEAD_SHADE), SHADE_CLEAR to Color.Transparent, 1f to Color.Black.copy(alpha = FOOT_SHADE)),
      ),
    )
    Column(Modifier.fillMaxSize().padding(WSTokens.Space.md), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      Eyebrow(face.caption, tone = ink, alpha = HELD_BACK)
      RoleText(face.title, WSTokens.Role.title, tone = ink, maxLines = 2)
      if (!face.subtitle.isNullOrBlank()) {
        RoleText(face.subtitle, WSTokens.Role.subhead, Modifier.alpha(HELD_BACK), tone = ink, maxLines = 1)
      }
      Spacer(Modifier.weight(1f).heightIn(min = WSTokens.Space.md))
      Row(verticalAlignment = Alignment.CenterVertically) {
        RoleText(face.foot, WSTokens.Role.subhead, Modifier.weight(1f), tone = ink, features = TABULAR)
        Icon(painterResource(R.drawable.arrow_forward), contentDescription = null, Modifier.size(WSTokens.Icon.md), tint = ink.color)
      }
      face.progress?.let { ProgressLine(it.coerceIn(0f, 1f), ink) }
    }
  }
}

/** What the Continue card holds up. */
private class Face(
  val caption: String,
  val title: String,
  val subtitle: String?,
  val foot: String,
  val progress: Float?,
  val visual: String,
  val tone: Tone,
  val label: String,
  val open: () -> Unit,
)

/** The reader's kept place, or the first sura to begin. */
@Composable
private fun keptFace(chapters: List<Chapter>, place: VerseKey?, onVerse: (VerseKey) -> Unit): Face? {
  val key = place ?: VerseKey(1, 1)
  val chapter = chapters.firstOrNull { it.number == key.chapter } ?: return null
  val n = chapter.number
  val count = chapter.verseCount
  val title = chapter.title(readingIn())
  return Face(
    caption = stringResource(if (place == null) R.string.begin else R.string.continue_reading),
    title = title,
    subtitle = chapter.titleTransliterated,
    foot =
      if (place == null) stringResource(R.string.sura_and_verses, n, pluralStringResource(R.plurals.verse_count, count, count))
      else stringResource(R.string.verse_of_count, key.verse, count),
    progress = place?.let { key.verse.coerceAtMost(count).toFloat() / count.coerceAtLeast(1) },
    visual = "sura-$n",
    tone = ChapterTone.tone(n),
    label = if (place == null) stringResource(R.string.begin_with, n, title) else stringResource(R.string.continue_at, n, title, key.verse, count),
    open = { onVerse(key) },
  )
}

/** The latest look at the Quran in History, as the card holds it up, opening where History opens it. */
@Composable
private fun visitFace(visit: Visit, chapters: List<Chapter>, catalog: Catalog, onVisit: (Visit) -> Unit): Face? =
  when (visit.kind) {
    HistoryKind.Chapter -> {
      chapters.firstOrNull { it.number.toString() == visit.ref }?.let { chapter ->
        val n = chapter.number
        val count = chapter.verseCount
        val read = visit.isFinished(count)
        val title = chapter.title(readingIn())
        val range = visit.verseRange ?: stringResource(R.string.sura_number, n)
        Face(
          caption = stringResource(if (read) R.string.read_again else R.string.continue_reading),
          title = title,
          subtitle = chapter.titleTransliterated,
          foot = range,
          progress = visit.reached?.toIntOrNull()?.let { it.coerceAtMost(count).toFloat() / count.coerceAtLeast(1) },
          visual = "sura-$n",
          tone = ChapterTone.tone(n),
          label = if (read) stringResource(R.string.read_sura_again, n, title) else stringResource(R.string.continue_having_read, n, title, range),
          open = { onVisit(visit) },
        )
      }
    }
    HistoryKind.Verse -> {
      val key = VerseKey.parse(visit.ref)
      chapters.firstOrNull { it.number == key?.chapter }?.let { chapter ->
        val title = chapter.title(readingIn())
        Face(
          caption = stringResource(R.string.return_to),
          title = title,
          subtitle = chapter.titleTransliterated,
          foot = visit.ref,
          progress = null,
          visual = "sura-${chapter.number}",
          tone = ChapterTone.tone(chapter.number),
          label = stringResource(R.string.return_to_verse, visit.ref, title),
          open = { onVisit(visit) },
        )
      }
    }
    HistoryKind.Appendix, HistoryKind.Introduction -> {
      val number = if (visit.kind == HistoryKind.Appendix) visit.ref.toIntOrNull() else null
      val read = visit.isFinished(null)
      val title = visit.title(catalog)
      Face(
        caption = stringResource(if (read) R.string.read_again else R.string.continue_reading),
        title = title,
        subtitle = null,
        foot = number?.let { stringResource(R.string.appendix_number, it) } ?: stringResource(R.string.introduction),
        progress = visit.progress?.toFloat(),
        visual = BookDocument.key(number),
        tone = number?.let(ChapterTone::tone) ?: WSTokens.Color.tilePlum,
        label = if (read) stringResource(R.string.read_title_again, title) else stringResource(R.string.continue_title, title),
        open = { onVisit(visit) },
      )
    }
    HistoryKind.Work -> null
  }

/** A card's eyebrow: the caption, semibold, in capitals, spaced a little apart. */
@Composable
private fun Eyebrow(text: String, modifier: Modifier = Modifier, tone: Tone, alpha: Float = 1f) {
  RoleText(
    text.toUpperCase(Locale.current),
    WSTokens.Role.caption,
    modifier.alpha(alpha),
    tone = tone,
    weight = FontWeight.SemiBold,
    maxLines = 1,
    tracking = EYEBROW_TRACKING,
  )
}

/** The eyebrow's spacing: eight hundredths of its size, as the iOS app's. */
private val EYEBROW_TRACKING = TextUnit(0.08f, TextUnitType.Em)

/** The white held back for what stands under the title on a cover. */
private const val HELD_BACK = 0.85f
private const val HEAD_SHADE = 0.6f
private const val SHADE_CLEAR = 0.45f
private const val FOOT_SHADE = 0.7f

/** A card's cover, decoded at about the size of a phone's card. */
private const val COVER_PIXELS = 1200
