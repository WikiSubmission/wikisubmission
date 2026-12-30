package org.wikisubmission.android.features.quran

import android.content.Intent
import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.R
import org.wikisubmission.android.app.Route
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.MenuChoice
import org.wikisubmission.android.design.MenuRow
import org.wikisubmission.android.design.MenuDisclosure
import org.wikisubmission.android.design.MenuSection
import org.wikisubmission.android.design.Popover
import org.wikisubmission.android.design.PopoverHeight
import org.wikisubmission.android.design.PopoverWidth
import org.wikisubmission.android.design.Remote
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.rememberRemoteImage
import org.wikisubmission.android.design.rowPress
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * The sura's name and number at the bar's leading end, as the iOS app's `SuraTitle`: "Sura 2"
 * with a chevron, and beneath it the name with the verse the reader has reached ("The Heifer ·
 * 255/286"). A tap opens every sura where it stands (`ChoiceList`); one picked takes this one's
 * place.
 */
@Composable
fun SuraTitle(
  chapter: Int,
  named: Chapter?,
  verse: Int?,
  chapters: List<Chapter>,
  onSura: (Int) -> Unit,
) {
  var open by remember { mutableStateOf(false) }
  val number = stringResource(R.string.sura_number, chapter)
  val name = named?.title(readingIn())
  val reached = verse?.takeIf { named != null && it in 1..named.verseCount }
  val label =
    when {
      name == null -> stringResource(R.string.choose_sura_unnamed, number)
      reached == null -> stringResource(R.string.choose_sura, number, name)
      else -> stringResource(R.string.choose_sura_at, number, name, reached, named!!.verseCount)
    }
  Box {
    Column(
      Modifier.clip(RoundedCornerShape(WSTokens.Radius.control))
        .clickable(onClickLabel = label, role = Role.Button) { open = true }
        .semantics(mergeDescendants = true) { heading() },
    ) {
      Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 2), verticalAlignment = Alignment.CenterVertically) {
        RoleText(number, WSTokens.Role.label, maxLines = 1)
        Icon(painterResource(R.drawable.chevron_down), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
      }
      if (name != null) {
        RoleText(
          if (reached != null) "$name · $reached/${named.verseCount}" else name,
          WSTokens.Role.caption,
          tone = WSTokens.Color.ink3,
          maxLines = 1,
          features = TABULAR,
        )
      }
    }
    SuraChooser(open, onClose = { open = false }, chapter, chapters, onSura)
  }
}

/**
 * Every sura in a popover where a sura's name stands (`ChoiceList`); one picked other than the one open takes its place. The bar's title and the cover's name open it.
 */
@Composable
fun SuraChooser(
  open: Boolean,
  onClose: () -> Unit,
  chapter: Int,
  chapters: List<Chapter>,
  onSura: (Int) -> Unit,
) {
  Popover(open, onClose = onClose, width = PopoverWidth) {
    ChoiceList(choices = chapters, current = chapter) {
      onClose()
      if (it != chapter) onSura(it)
    }
  }
}

/**
 * Every sura as a menu of chapters lists them, in a short scrolling list over the page, opened
 * at the one open with those around it: the number in the third ink, the name, and a check on
 * the one open.
 */
@Composable
private fun ChoiceList(choices: List<Chapter>, current: Int, choose: (Int) -> Unit) {
  // The one open is found among its neighbors, a few rows down from the top.
  val at = choices.indexOfFirst { it.number == current }.coerceAtLeast(0)
  val list = rememberLazyListState(initialFirstVisibleItemIndex = (at - CONTEXT_ROWS).coerceAtLeast(0))
  LazyColumn(Modifier.heightIn(max = PopoverHeight), state = list) {
    items(choices, key = { it.number }) { ChoiceRow(it, it.number == current, choose) }
  }
}

/** How many rows stand above the one open, so it opens with its neighbors before it. */
private const val CONTEXT_ROWS = 4

@Composable
private fun ChoiceRow(chapter: Chapter, current: Boolean, choose: (Int) -> Unit) {
  Row(
    Modifier.fillMaxWidth()
      .rowPress(bleeds = false) { choose(chapter.number) }
      .semantics { selected = current }
      .heightIn(min = WSTokens.Space.hit)
      .padding(horizontal = WSTokens.Space.md),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    RoleText(
      chapter.number.toString(),
      WSTokens.Role.subhead,
      Modifier.widthIn(min = WSTokens.Space.lg),
      tone = WSTokens.Color.ink3,
      features = TABULAR,
    )
    RoleText(chapter.title(readingIn()), WSTokens.Role.label, Modifier.weight(1f), maxLines = 1)
    if (current) {
      Icon(painterResource(R.drawable.check), contentDescription = null, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink1.color)
    }
  }
}

/**
 * The reader's one menu, as the iOS app's `ReaderMenu`: what is most often done here side by side
 * at its head, keep the sura and send it; then the translation and the others beside it, and what
 * each card carries in Verses (the Arabic, its words, the transliteration, the subtitles and the
 * footnotes) or each paragraph has beside it in Reading (the same but for the words, over a set of
 * its own), each kept on the phone. A choice keeps the menu open, so several are made in one
 * visit. The whole Quran as a book (`EditionSheet`) in the edition those choices name, then who
 * recites. Select chooses verses to act on; Ask opens a chat about the sura.
 */
@Composable
fun ReaderMenu(chapter: Int, named: Chapter?, bookmarks: Bookmarks, onSelect: () -> Unit) {
  var open by remember { mutableStateOf(false) }
  val context = LocalContext.current
  val settings = LocalReaderSettings.current
  val choices by settings.choices.collectAsStateWithLifecycle()
  val list by bookmarks.list.collectAsStateWithLifecycle()
  val kept = list.any { it.kind == Bookmark.Kind.Chapter && it.ref == chapter.toString() }
  val added = LocalBookmarkAdded.current
  val subject = named?.let { stringResource(R.string.sura_subject, it.title(choices.primary), chapter) }
  // Which list stands open in place: the translation read, or the others beside it.
  var unfolded by remember { mutableStateOf<String?>(null) }
  // The edition raised as a book over the reader, once Book is chosen.
  var book by remember { mutableStateOf<BookEdition?>(null) }
  Box {
    BarGlyph(R.drawable.more_horiz, stringResource(R.string.more)) { open = true }
    // As wide as a list's popover, so a voice's name, its pill and its info button share a line.
    Popover(open, onClose = { open = false; unfolded = null }, width = PopoverWidth, trailing = true, scrolls = true) {
      // The cells' room goes to their names, which stand whole ("Bookmarked"), never cut short.
      Row(
        Modifier.fillMaxWidth().padding(WSTokens.Space.xs),
        horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
      ) {
        MenuCell(
          if (kept) R.string.bookmarked else R.string.bookmark_add,
          if (kept) R.drawable.bookmark else R.drawable.bookmark_outline,
          Modifier.weight(1f),
        ) {
          if (bookmarks.toggle(Bookmark.Kind.Chapter, chapter.toString())) {
            open = false
            added?.invoke(null)
          }
        }
        MenuCell(R.string.share, R.drawable.share, Modifier.weight(1f)) {
          open = false
          val send =
            Intent(Intent.ACTION_SEND)
              .setType("text/plain")
              .putExtra(Intent.EXTRA_TEXT, "${AppConfig.siteUrl.trimEnd('/')}/quran/$chapter")
              .apply { if (subject != null) putExtra(Intent.EXTRA_SUBJECT, subject) }
          context.startActivity(Intent.createChooser(send, null))
        }
        // Several verses to act on at once.
        MenuCell(R.string.select, R.drawable.select_glyph, Modifier.weight(1f)) {
          open = false
          onSelect()
        }
      }
      // A chat about the sura, the field ready, on the reader's own stack.
      LocalOpen.current?.let { route ->
        MenuSection(null) {
          MenuRow(stringResource(R.string.ask), R.drawable.sparkle_glyph, {
            open = false
            route(Route.Chat(typing = true, sura = chapter))
          })
        }
      }
      MenuSection(stringResource(R.string.reading_style)) {
        MenuChoice(stringResource(R.string.reading), R.drawable.reading_style, choices.mode == ReadingMode.Reading, {
          settings.update { it.copy(mode = ReadingMode.Reading) }
        })
        MenuChoice(stringResource(R.string.verses), R.drawable.verses_style, choices.mode == ReadingMode.Verses, {
          settings.update { it.copy(mode = ReadingMode.Verses) }
        })
      }
      MenuSection(stringResource(R.string.translation)) {
        val arabic = stringResource(R.string.arabic)
        MenuDisclosure(if (choices.readsOriginal) arabic else choices.primary.label, R.drawable.translation, unfolded == "primary", { unfolded = if (unfolded == "primary") null else "primary" }) {
          // Reading may be read in the original Arabic, first, as the site offers it; the
          // translation stays chosen beneath it.
          if (choices.mode == ReadingMode.Reading) {
            MenuChoice(arabic, null, choices.readsOriginal, { settings.update { it.copy(original = true) } }, indent = true)
          }
          for (t in Translation.entries) {
            MenuChoice(t.label, null, !choices.readsOriginal && t == choices.primary, { settings.update { it.reading(t) } }, indent = true)
          }
        }
        // The others with it: each verse carrying them under its own in Verses, each paragraph
        // beside its own in Reading. Not in the original, which stands alone.
        if (!choices.readsOriginal) {
          val shown = choices.besides.map { it.label }
          val name = if (shown.isEmpty()) stringResource(R.string.more_translations) else listed(shown)
          MenuDisclosure(name, R.drawable.more_translations, unfolded == "besides", { unfolded = if (unfolded == "besides") null else "besides" }) {
            for (t in Translation.entries.filter { it != choices.primary }) {
              val other = Additional.Other(t)
              MenuChoice(t.label, null, choices.shows(other), { settings.update { it.togglingShown(other) } }, indent = true)
            }
          }
        }
      }
      // What each card carries besides the translations, then the subtitles before verses and the
      // footnotes beneath them. Reading has the same switches over a set of its own, for what
      // stands beside each paragraph, but for the word by word; read in the original it has none.
      if (!choices.readsOriginal) {
        val verses = choices.mode == ReadingMode.Verses
        MenuSection(stringResource(if (verses) R.string.with_each_verse else R.string.with_each_paragraph)) {
          MenuChoice(stringResource(R.string.arabic), R.drawable.arabic_glyph, choices.shows(Additional.Arabic), {
            settings.update { it.togglingShown(Additional.Arabic) }
          })
          // A way of setting the Arabic, so offered only beneath it, as the site's is.
          if (verses && Additional.Arabic in choices.additional) {
            MenuChoice(stringResource(R.string.word_by_word), R.drawable.words_glyph, Additional.Words in choices.additional, {
              settings.update { it.toggling(Additional.Words) }
            })
          }
          MenuChoice(stringResource(R.string.transliteration), R.drawable.transliteration_glyph, choices.shows(Additional.Transliteration), {
            settings.update { it.togglingShown(Additional.Transliteration) }
          })
          MenuChoice(stringResource(R.string.subtitles), R.drawable.subtitles_glyph, choices.subtitles, {
            settings.update { it.copy(subtitles = !it.subtitles) }
          })
          MenuChoice(stringResource(R.string.footnotes), R.drawable.footnotes_glyph, choices.footnotes, {
            settings.update { it.copy(footnotes = !it.footnotes) }
          })
        }
      }
      // The whole Quran as a PDF, in the edition the choices above name, which is the row's own
      // name as a translation's row is. It closes the menu, since the book rises over the reader.
      val edition = choices.book
      val editionLabel = if (edition.arabic) stringResource(R.string.with_arabic, edition.language.label) else edition.language.label
      MenuSection(stringResource(R.string.book)) {
        MenuRow(editionLabel, R.drawable.book_outline, {
          open = false
          unfolded = null
          book = edition
        })
      }
      // Who recites, as a list of the voices under their languages, the one chosen named on the
      // row; a new voice restarts the verse being recited.
      val recitation = LocalRecitation.current
      val voices by recitation.reciters.collectAsStateWithLifecycle()
      if (voices.isNotEmpty()) {
        MenuSection(stringResource(R.string.recitation)) {
          val arabic = stringResource(R.string.arabic)
          val chosen = voices.firstOrNull { it.id == choices.reciter }
          val name = chosen?.let { stringResource(R.string.reciter_in, it.shown, it.languageLabel(arabic)) } ?: stringResource(R.string.reciter)
          MenuDisclosure(name, R.drawable.reciter_glyph, unfolded == "reciter", { unfolded = if (unfolded == "reciter") null else "reciter" }) {
            ReciterChoices(voices, choices.reciter, close = { open = false; unfolded = null }, sura = chapter) { voice ->
              settings.update { it.reciting(voice) }
              recitation.restart()
            }
          }
        }
      }
    }
  }
  book?.let { edition ->
    val label = if (edition.arabic) stringResource(R.string.with_arabic, edition.language.label) else edition.language.label
    EditionSheet(edition, label, onClose = { book = null })
  }
}

/**
 * The voices under their languages, each language's name over its voices, a voice still being
 * recorded marked by a pill, as the iOS app's `ReciterList`. The one chosen is the live row, as
 * there: the accent wash, as the track playing takes in a list of them, with its check. Once
 * one has a picture every name keeps its place beside one, drawn or not. After each an info
 * button raises that reciter's own sheet (`ReciterSheet`) and chooses nothing; `close` puts away
 * whatever holds the list as the sheet rises, so nothing is left standing beneath it. `sura` is
 * the reader's own where the list is the reader's, which the sheet's Play starts at while
 * nothing is recited.
 */
@Composable
fun ReciterChoices(voices: List<Reciter>, chosen: String, close: () -> Unit, sura: Int? = null, choose: (Reciter) -> Unit) {
  val arabic = stringResource(R.string.arabic)
  val pictured = voices.any { it.picture != null }
  for ((_, group) in voices.groupBy { it.language }) {
    RoleText(
      group.first().languageLabel(arabic),
      WSTokens.Role.caption,
      Modifier.padding(start = WSTokens.Space.md, end = WSTokens.Space.md, top = WSTokens.Space.sm).semantics { heading() },
      tone = WSTokens.Color.ink3,
    )
    for (voice in group) {
      // A voice's row is two presses: the voice, and after it the way to its own sheet. The
      // wash is the row's, so it runs under both.
      Row(
        Modifier.fillMaxWidth().background(if (voice.id == chosen) WSTokens.Color.accentWash.color else Color.Transparent),
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Box(Modifier.weight(1f)) {
          // A voice still being recorded carries a compact pill rather than words after its name.
          MenuChoice(
            voice.shown,
            null,
            voice.id == chosen,
            { if (voice.id != chosen) choose(voice) },
            indent = true,
            tag = if (voice.inProgress) stringResource(R.string.in_progress) else null,
            heard = if (voice.inProgress) stringResource(R.string.reciter_in_progress, voice.shown) else null,
            leading = if (pictured) ({ ReciterPicture(voice.picture) }) else null,
          )
        }
        AboutReciter(voice, sura, close)
      }
    }
  }
}

/**
 * The way to a reciter's own sheet, a bare info glyph in the second ink after their row: as tall
 * as the row and as wide as the mini player's own glyphs, so the name keeps the room it can.
 */
@Composable
private fun AboutReciter(voice: Reciter, sura: Int?, close: () -> Unit) {
  val recitation = LocalRecitation.current
  val label = stringResource(R.string.about_reciter, voice.shown)
  Box(
    Modifier.padding(end = WSTokens.Space.xs)
      .size(WSTokens.Space.hitSm, WSTokens.Space.hit)
      .clip(CircleShape)
      .clickable(onClickLabel = label, role = Role.Button) {
        close()
        recitation.described.value = Described(voice, sura)
      },
    contentAlignment = Alignment.Center,
  ) {
    Icon(painterResource(R.drawable.info_glyph), contentDescription = label, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink2.color)
  }
}

/** A reciter's picture as a menu holds it, or the reciter glyph in its place where there is none. */
@Composable
private fun ReciterPicture(url: String?) {
  val picture by rememberRemoteImage(url)
  Box(Modifier.size(WSTokens.Space.lg).clip(RoundedCornerShape(WSTokens.Radius.control)), contentAlignment = Alignment.Center) {
    when (val held = picture) {
      is Remote.Loaded -> Image(held.image, contentDescription = null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
      Remote.Failed -> Icon(painterResource(R.drawable.reciter_glyph), contentDescription = null, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink3.color)
      Remote.Loading -> {}
    }
  }
}

/**
 * Listen, at the bar's trailing end where any voice is known: the recitation from the verse in
 * view, or a pause where this sura plays already, as the iOS app's reader has it.
 */
@Composable
fun ListenButton(chapter: Int, inView: () -> Int?) {
  val recitation = LocalRecitation.current
  val voices by recitation.reciters.collectAsStateWithLifecycle()
  if (voices.isEmpty()) return
  val now by recitation.player.now.collectAsStateWithLifecycle()
  val here = now.current?.verse?.chapter == chapter
  val playing = here && now.playing
  BarGlyph(if (playing) R.drawable.pause_glyph else R.drawable.play_glyph, stringResource(if (playing) R.string.pause else R.string.listen)) {
    if (here) recitation.player.toggle() else recitation.play(chapter, maxOf(1, inView() ?: 1))
  }
}

/** Names as a list says them: "English", "English and Persian", "English, Persian, and Urdu". */
@Composable
fun listed(names: List<String>): String =
  when (names.size) {
    1 -> names[0]
    2 -> stringResource(R.string.list_and, names[0], names[1])
    else -> stringResource(R.string.list_and_serial, names.dropLast(1).joinToString(", "), names.last())
  }

/** One of the actions side by side at a menu's head: its glyph over its name, on the fill. */
@Composable
private fun MenuCell(label: Int, @DrawableRes glyph: Int, modifier: Modifier, onClick: () -> Unit) {
  val name = stringResource(label)
  Column(
    modifier.clip(RoundedCornerShape(WSTokens.Radius.control))
      .background(WSTokens.Color.fill.color)
      .clickable(role = Role.Button, onClick = onClick)
      .padding(vertical = WSTokens.Space.sm),
    horizontalAlignment = Alignment.CenterHorizontally,
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
  ) {
    Icon(painterResource(glyph), contentDescription = null, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink1.color)
    RoleText(name, WSTokens.Role.caption, weight = FontWeight.Medium, align = TextAlign.Center, maxLines = 1)
  }
}
