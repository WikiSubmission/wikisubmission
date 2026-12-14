package org.wikisubmission.android.features.daily

import org.wikisubmission.android.features.quran.LocalOpen
import org.wikisubmission.android.features.assistant.ChatScreen
import org.wikisubmission.android.app.Route
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.PrimaryAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.rowPress
import org.wikisubmission.android.features.quran.Bookmarks
import org.wikisubmission.android.features.quran.Catalog
import org.wikisubmission.android.features.quran.QuranSource
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.android.features.quran.VerseSheet
import org.wikisubmission.tokens.LocalDarkAppearance
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * A day's deck over everything, as the iOS app's `DeckCover`: always dark, on the day's painting
 * blurred and darkened. Across the top, Close and a segment a card. The cards stand as a stack,
 * the one in hand at the front and the next two lower and smaller behind it; a card's front is the
 * painting with the question, a tap turns it to the answer. Moving on throws the card in hand off
 * to the leading side, leaning; a sideways drag past a little over a quarter of its width does the
 * same. At the foot, Previous and Next round at either side, the one action that leads between
 * them (Show answer, then Next, Done on the last card, `onDone`, which opens the day's reading
 * where the deck rose elsewhere). Nothing is scored or kept.
 */
@Composable
fun DeckCover(
  day: QuranDay,
  quran: QuranSource,
  catalog: Catalog,
  bookmarks: Bookmarks,
  onVerse: (VerseKey) -> Unit,
  onClose: () -> Unit,
  onDone: () -> Unit = onClose,
) {
  val cards = day.cards
  var place by remember { mutableIntStateOf(0) }
  var turned by remember { mutableStateOf(setOf<Int>()) }
  var about by remember { mutableStateOf<VerseKey?>(null) }
  // The question Ask puts to SubmissionAI, in its chat over the deck.
  var asking by rememberSaveable { mutableStateOf<String?>(null) }
  // What opens a screen from the deck closes it first; with nothing to open one, there is no Ask.
  val outer = LocalOpen.current
  val open: ((Route) -> Unit)? = outer?.let { go -> { route -> onClose(); go(route) } }
  val last = place >= cards.size - 1
  fun step(by: Int) {
    place = (place + by).coerceIn(0, maxOf(0, cards.size - 1))
  }
  fun forward() = if (last) onDone() else step(1)
  fun turn(index: Int) {
    turned = if (index in turned) turned - index else turned + index
  }

  Dialog(onDismissRequest = onClose, properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
    CompositionLocalProvider(LocalDarkAppearance provides true, LocalOpen provides open) {
      Box(Modifier.fillMaxSize().background(WSTokens.Color.page.color)) {
        // The painting blurred past recognition and darkened, so the cards stand in its colors.
        DailyArt(day, Modifier.fillMaxSize().graphicsLayer { scaleX = 1.2f; scaleY = 1.2f }.blur(WSTokens.Space.xl), pixels = 400, shade = Shade.None)
        Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.45f)))
        Column(Modifier.fillMaxSize().safeDrawingPadding()) {
          Bar(cards.size, place, onClose)
          if (cards.isEmpty()) {
            EmptyState(stringResource(R.string.no_cards), Modifier.padding(WSTokens.Space.pageMargin))
          } else {
            Stack(
              day,
              place,
              turned,
              Modifier.weight(1f).padding(horizontal = WSTokens.Space.pageMargin).padding(top = WSTokens.Space.sm),
              onStep = ::step,
              onTurn = ::turn,
              quran = quran,
              onAbout = { about = it },
              onAsk = if (open == null) null else { question -> asking = question },
            )
            Row(
              Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.pageMargin).padding(top = WSTokens.Space.md, bottom = WSTokens.Space.sm),
              horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
              verticalAlignment = Alignment.CenterVertically,
            ) {
              GlassAction(null, R.drawable.chevron_back, { step(-1) }, description = stringResource(R.string.previous), large = true, enabled = place > 0)
              val showing = place in turned
              PrimaryAction(
                stringResource(if (!showing) R.string.show_answer else if (last) R.string.done else R.string.next),
                { if (showing) forward() else turn(place) },
                Modifier.weight(1f),
              )
              GlassAction(null, R.drawable.chevron_forward, ::forward, description = stringResource(if (last) R.string.done else R.string.next), large = true)
            }
          }
        }
      }
    }
    // SubmissionAI rises over the deck with the card's question ready to send, as the verse does,
    // so lowering it returns to the same card on the same side.
    asking?.let { question ->
      Dialog(onDismissRequest = { asking = null }, properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        CompositionLocalProvider(LocalOpen provides open) {
          ChatScreen(
            question,
            null,
            scope = null,
            typing = true,
            work = null,
            verse = null,
            sura = null,
            onBack = { asking = null },
            onVerse = { about = it },
            onRoute = { route -> open?.invoke(route) },
          )
        }
      }
    }
    about?.let { key -> VerseSheet(key, null, null, quran, catalog, bookmarks, onRead = { onClose(); onVerse(it) }, onClose = { about = null }) }
  }
}

/** Close, then a segment a card: those gone by filled, the one in hand bright. */
@Composable
private fun Bar(count: Int, place: Int, onClose: () -> Unit) {
  val ink = WSTokens.Color.accentInk.color
  Row(
    Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.pageMargin).padding(top = WSTokens.Space.sm),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Box(
      Modifier.size(WSTokens.Space.hitSm + WSTokens.hairline * 4)
        .clip(CircleShape)
        .background(WSTokens.Color.mediaGlass.color)
        .border(WSTokens.hairline, WSTokens.Color.mediaGlassStroke.color, CircleShape)
        .clickable(onClickLabel = stringResource(R.string.close), onClick = onClose),
      contentAlignment = Alignment.Center,
    ) {
      Icon(painterResource(R.drawable.close), stringResource(R.string.close), Modifier.size(WSTokens.Icon.sm), tint = ink)
    }
    if (count > 0) {
      val label = stringResource(R.string.card_of, place + 1, count)
      Row(Modifier.weight(1f).semantics { contentDescription = label }, horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
        for (i in 0 until count) {
          val alpha by animateFloatAsState(if (i < place) 0.6f else if (i == place) 1f else 0.22f, tween(WSTokens.Motion.Duration.settle), label = "segment")
          Box(Modifier.weight(1f).height(WSTokens.hairline * 4).clip(CircleShape).background(ink.copy(alpha = alpha)))
        }
      }
    }
  }
}

/** How far each card behind stands below the one before it. */
private val PEEK = WSTokens.Space.md

/** How many cards show behind the one in hand. */
private const val BEHIND = 2

/** A pull past this share of the card's width moves on when let go. */
private const val FLING = 0.28f

/** Pixels of pull to a degree of lean, as the iOS app's points. */
private const val TILT = 24f

/** The cards from the one gone by to the last showing behind, the one in hand over the rest. */
@Composable
private fun Stack(
  day: QuranDay,
  place: Int,
  turned: Set<Int>,
  modifier: Modifier,
  onStep: (Int) -> Unit,
  onTurn: (Int) -> Unit,
  quran: QuranSource,
  onAbout: (VerseKey) -> Unit,
  onAsk: ((String) -> Unit)?,
) {
  val cards = day.cards
  val drag = remember { Animatable(0f) }
  val scope = rememberCoroutineScope()
  val density = LocalDensity.current
  BoxWithConstraints(modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
    val width = minOf(maxWidth, WSTokens.Screen.reading)
    val widthPx = with(density) { width.toPx() }
    val height = maxHeight - PEEK * BEHIND
    Box(
      Modifier.fillMaxSize().pointerInput(place, cards.size) {
        detectHorizontalDragGestures(
          onDragEnd = {
            val pulled = drag.value
            val onward = if (pulled < 0) 1 else -1
            val goes = kotlin.math.abs(pulled) > widthPx * FLING && (place + onward) in cards.indices
            scope.launch { drag.snapTo(0f) }
            if (goes) onStep(onward)
          },
          onDragCancel = { scope.launch { drag.animateTo(0f) } },
        ) { change, amount ->
          change.consume()
          scope.launch { drag.snapTo(drag.value + amount) }
        }
      },
      contentAlignment = Alignment.TopCenter,
    ) {
      val shown = (maxOf(0, place - 1)..minOf(cards.size - 1, place + BEHIND + 1)).reversed()
      for (index in shown) {
        androidx.compose.runtime.key(index) {
          val offset = index - place
          val motion = spring<Float>(dampingRatio = 0.85f, stiffness = Spring.StiffnessMediumLow)
          val scale by animateFloatAsState(if (offset < 1) 1f else if (offset == 1) 0.94f else 0.88f, motion, label = "scale")
          val rise by animateFloatAsState(with(density) { (PEEK * offset.coerceIn(0, BEHIND)).toPx() }, motion, label = "rise")
          val shift by animateFloatAsState(if (offset < 0) -widthPx * 1.15f else 0f, motion, label = "shift")
          val lean by animateFloatAsState(if (offset < 0) -10f else 0f, motion, label = "lean")
          val shows by animateFloatAsState(if (offset in 0..BEHIND) 1f else 0f, motion, label = "shows")
          val held = offset == 0
          Box(
            Modifier.widthIn(max = width).fillMaxWidth().height(height)
              .graphicsLayer {
                transformOrigin = TransformOrigin(0.5f, 1f)
                scaleX = scale
                scaleY = scale
                translationY = rise
                translationX = shift + if (held) drag.value else 0f
                rotationZ = lean + if (held) drag.value / TILT / density.density else 0f
                alpha = shows
              },
          ) {
            DeckCardView(cards[index], day, held, index in turned, { onTurn(index) }, quran, onAbout, onAsk?.let { ask -> { ask(cards[index].front) } })
          }
        }
      }
    }
  }
}

/**
 * A card of the deck: its front the day's painting with the question over it and a turn glyph in
 * its corner (a card behind shows its painting alone, dimmed); a tap turns it over on its upright
 * axis. The back is the card's solid surface: the question small, the answer at the heading's size
 * where it is short, Verses folding the reader's verse cards, then each deeper question in the
 * accent dropping its answer and verses open beneath it. The back scrolls inside the card.
 */
@Composable
private fun DeckCardView(
  card: DeckCard,
  day: QuranDay,
  held: Boolean,
  turned: Boolean,
  turn: () -> Unit,
  quran: QuranSource,
  open: (VerseKey) -> Unit,
  ask: (() -> Unit)?,
) {
  val angle by animateFloatAsState(if (turned) 180f else 0f, tween(WSTokens.Motion.Duration.turn, easing = FastOutSlowInEasing), label = "turn")
  val shape = RoundedCornerShape(WSTokens.Radius.card)
  val ink = WSTokens.Color.accentInk
  val depth = with(LocalDensity.current) { WSTokens.Space.xl.toPx() * 40 }
  Box(Modifier.fillMaxSize()) {
    if (angle <= 90f) {
      Box(
        Modifier.fillMaxSize()
          .graphicsLayer { rotationY = angle; cameraDistance = depth }
          .clip(shape)
          .clickable(enabled = held, onClickLabel = stringResource(R.string.show_answer), onClick = turn),
      ) {
        DailyArt(day, Modifier.matchParentSize(), shade = Shade.Foot)
        if (held) {
          Column(Modifier.align(Alignment.BottomStart).padding(WSTokens.Space.md + WSTokens.Space.xs), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
            RoleText(day.theme, WSTokens.Role.labelSm, Modifier.alpha(0.8f), tone = ink, weight = FontWeight.SemiBold)
            RoleText(card.front, WSTokens.Role.title, Modifier.semantics { heading() }, tone = ink)
          }
          Icon(painterResource(R.drawable.refresh), null, Modifier.align(Alignment.TopEnd).padding(WSTokens.Space.md).size(WSTokens.Icon.sm), tint = ink.color.copy(alpha = 0.8f))
        } else {
          Box(Modifier.matchParentSize().background(Color.Black.copy(alpha = 0.4f)))
        }
      }
    } else {
      Back(card, Modifier.fillMaxSize().graphicsLayer { rotationY = angle - 180f; cameraDistance = depth }.clip(shape), held, quran, open, ask)
    }
  }
}

/** The answer's role: the heading's where it is short, the lead's where it runs longer. */
private fun answerRole(answer: String) = if (answer.length <= 140) WSTokens.Role.heading else WSTokens.Role.lead

@Composable
private fun Back(card: DeckCard, modifier: Modifier, held: Boolean, quran: QuranSource, open: (VerseKey) -> Unit, ask: (() -> Unit)?) {
  var seeing by remember { mutableStateOf(false) }
  var opened by remember { mutableStateOf(setOf<Int>()) }
  Column(
    modifier.background(WSTokens.Color.card.color)
      .border(WSTokens.hairline, WSTokens.Color.cardEdge.color, RoundedCornerShape(WSTokens.Radius.card))
      .verticalScroll(rememberScrollState())
      .padding(WSTokens.Space.md + WSTokens.Space.xs),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
  ) {
    RoleText(card.front, WSTokens.Role.labelSm, tone = WSTokens.Color.ink3, weight = FontWeight.SemiBold)
    SelectionContainer { RoleText(card.back, answerRole(card.back), Modifier.fillMaxWidth()) }
    // Ask first after the answer, the card's own question to carry on, then the fold over its
    // verses, in one row.
    if (ask != null || card.verses.isNotEmpty()) {
      Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
        if (ask != null) GlassAction(stringResource(R.string.ask), R.drawable.sparkle_glyph, ask)
        if (card.verses.isNotEmpty()) {
          // Folded to begin with, so the answer reads alone until its verses are asked for.
          GlassAction(
            stringResource(if (card.verses.size == 1) R.string.verse_word else R.string.verses_word),
            if (seeing) R.drawable.chevron_up else R.drawable.chevron_down,
            { seeing = !seeing },
          )
        }
      }
    }
    AnimatedVisibility(seeing, enter = fadeIn(), exit = fadeOut()) { Verses(card.verses, quran, open) }
    // A hairline sets the deeper questions apart from the card's own answer and its actions.
    if (card.deeper.isNotEmpty()) HorizontalDivider(thickness = WSTokens.hairline, color = WSTokens.Color.hairline1.color)
    for ((index, more) in card.deeper.withIndex()) {
      val shown = index in opened
      Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
        Row(
          Modifier.rowPress(bleeds = false) { opened = if (shown) opened - index else opened + index },
          horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
          verticalAlignment = Alignment.CenterVertically,
        ) {
          RoleText(more.front, WSTokens.Role.label, Modifier.weight(1f, fill = false), tone = WSTokens.Color.accent, weight = FontWeight.SemiBold)
          Icon(painterResource(R.drawable.chevron_down), null, Modifier.size(WSTokens.Icon.sm).rotate(if (shown) 180f else 0f), tint = WSTokens.Color.accent.color)
        }
        AnimatedVisibility(shown, enter = fadeIn(), exit = fadeOut()) {
          Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
            // At the card's own answer's size, so every answer on the back reads alike.
            SelectionContainer { RoleText(more.back, answerRole(card.back), Modifier.fillMaxWidth()) }
            Verses(more.verses, quran, open)
          }
        }
      }
    }
  }
}

@Composable
private fun Verses(keys: List<VerseKey>, quran: QuranSource, open: (VerseKey) -> Unit) {
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    for (key in keys) StudyVerse(key, "", quran) { open(key) }
  }
}
