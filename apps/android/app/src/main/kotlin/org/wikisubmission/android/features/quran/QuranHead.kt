package org.wikisubmission.android.features.quran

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
) {
  var studying by remember { mutableStateOf<QuranDay?>(null) }
  var deck by remember { mutableStateOf<QuranDay?>(null) }
  studying?.let { day ->
    StudySheet(day, quran, catalog, bookmarks, onVerse, onClose = { studying = null }, cards = if (day.hasCards) ({ studying = null; deck = day }) else null)
  }
  deck?.let { day -> DeckCover(day, quran, catalog, bookmarks, onVerse, onClose = { deck = null }) }
  var choosingLanguages by remember { mutableStateOf(false) }
  if (choosingLanguages) LanguagesSheet(quran) { choosingLanguages = false }
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
    TodayRow(chapters, quran, days, daily, places, onVerse, onDaily, onLearn = { studying = it }, onCards = { deck = it })
    // The labels stand whole on one line, the row scrolling sideways where they outgrow it.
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
        R.drawable.casino,
        onClick = { DayVerses.random(chapters)?.let(onVerse) },
        description = stringResource(R.string.random_verse),
      )
    }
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
  days: DayVerses,
  daily: DailyReads,
  places: List<VerseKey>,
  onVerse: (VerseKey) -> Unit,
  onDaily: () -> Unit,
  onLearn: (QuranDay) -> Unit,
  onCards: (QuranDay) -> Unit,
) {
  // Read each time the row is composed anew; a read that fails or finds no day leaves no card.
  val today by produceState<QuranDay?>(null, daily) { value = runCatching { daily.day(DailyReads.today()) }.getOrNull() }
  val margin = WSTokens.Space.pageMargin
  BoxWithConstraints(Modifier.fillMaxWidth()) {
    val width = maxWidth - margin * 2 - WSTokens.Space.lg
    Row(
      Modifier.horizontalScroll(rememberScrollState())
        .padding(horizontal = margin)
        .height(IntrinsicSize.Max),
      horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    ) {
      val card = Modifier.width(width).heightIn(min = ROW_HEIGHT).fillMaxHeight()
      today?.let { day ->
        // The others' width, the title wrapping in it: Learn alone always stands whole there.
        DailyCard(day, onOpen = onDaily, onLearn = { onLearn(day) }, onCards = { onCards(day) }, card)
      }
      DayVerseCard(chapters, quran, days, onVerse, card)
      ContinueTile(chapters, places.firstOrNull(), onVerse, card)
    }
  }
}

/** The row's least height, 280, as the site's `day-row` holds it. */
private val ROW_HEIGHT: Dp = WSTokens.Space.xl * 7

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
 * Where the reader is, as Apple Books holds up the book being read: the sura the reader last left,
 * on its cover, darkened at its head and foot, with a bar of how far through; a tap opens it where
 * it was left. Before anything is read, the first sura, to begin. History, when it comes, adds
 * the passages read and what to read again, as the iOS app's card holds them.
 */
@Composable
private fun ContinueTile(chapters: List<Chapter>, place: VerseKey?, onVerse: (VerseKey) -> Unit, modifier: Modifier) {
  val key = place ?: VerseKey(1, 1)
  val chapter = chapters.firstOrNull { it.number == key.chapter } ?: return
  val n = chapter.number
  val count = chapter.verseCount
  val title = chapter.title(readingIn())
  val caption = stringResource(if (place == null) R.string.begin else R.string.continue_reading)
  val foot =
    if (place == null) stringResource(R.string.sura_and_verses, n, pluralStringResource(R.plurals.verse_count, count, count))
    else stringResource(R.string.verse_of_count, key.verse, count)
  val label =
    if (place == null) stringResource(R.string.begin_with, n, title)
    else stringResource(R.string.continue_at, n, title, key.verse, count)
  val image = rememberCover("sura-$n", COVER_PIXELS)
  val ink = WSTokens.Color.accentInk
  val shape = RoundedCornerShape(WSTokens.Radius.card)

  Box(
    modifier.clip(shape)
      .background(ChapterTone.tone(n).color)
      .clickable { onVerse(key) }
      .clearAndSetSemantics {
        contentDescription = label
        role = Role.Button
        onClick { onVerse(key); true }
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
      Eyebrow(caption, tone = ink, alpha = HELD_BACK)
      RoleText(title, WSTokens.Role.title, tone = ink, maxLines = 2)
      if (chapter.titleTransliterated.isNotBlank()) {
        RoleText(chapter.titleTransliterated, WSTokens.Role.subhead, Modifier.alpha(HELD_BACK), tone = ink, maxLines = 1)
      }
      Spacer(Modifier.weight(1f).heightIn(min = WSTokens.Space.md))
      Row(verticalAlignment = Alignment.CenterVertically) {
        RoleText(foot, WSTokens.Role.subhead, Modifier.weight(1f), tone = ink, features = TABULAR)
        Icon(painterResource(R.drawable.arrow_forward), contentDescription = null, Modifier.size(WSTokens.Icon.md), tint = ink.color)
      }
      if (place != null) ProgressLine(key.verse.coerceAtMost(count).toFloat() / count.coerceAtLeast(1), ink)
    }
  }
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
