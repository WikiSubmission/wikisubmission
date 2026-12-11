package org.wikisubmission.android.features.quran

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import java.text.NumberFormat
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.Chip
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color
import org.wikisubmission.tokens.style
import androidx.compose.ui.unit.isSpecified

/**
 * A root's own sheet, from a word's glance, as the iOS app's `RootSheet`: overview first, the root's
 * letters large over its first senses, its figures (words, verses, forms) and the word it was
 * opened from, which opens its verse. Then the lexicon's senses; then every numbered verse that
 * uses the root in book order, each a card word by word with the root's words washed and its
 * glosses marked in English, a page at a time, under the forms as a row of chips pinned over them
 * (Every form first, then the most used), a choice narrowing them. Read from the network: the
 * phone's copy of the book holds the words but not the forms.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun RootSheet(root: String, word: Word?, key: VerseKey?, onClose: () -> Unit) {
  val quran = LocalQuran.current ?: return
  val open = LocalCitations.current
  val choices by LocalReaderSettings.current.choices.collectAsState()
  val translation = choices.primary
  var tries by remember { mutableIntStateOf(0) }
  var study by remember { mutableStateOf<Load<RootStudy?>>(Load.Waiting) }
  LaunchedEffect(root, tries) {
    study = Load.Waiting
    study = Load.of { quran.root(root) }
  }
  var form by remember { mutableStateOf<String?>(null) }
  var verses by remember { mutableStateOf(listOf<RootVerse>()) }
  var total by remember { mutableIntStateOf(0) }
  // How many verses use the root in any form, kept while a form narrows the list.
  var everyVerse by remember { mutableStateOf<Int?>(null) }
  var reading by remember { mutableStateOf(false) }
  var failed by remember { mutableStateOf(false) }
  var again by remember { mutableIntStateOf(0) }
  val scope = rememberCoroutineScope()

  suspend fun readVerses(skip: Int) {
    reading = true
    failed = false
    try {
      val page = quran.rootVerses(root, form, translation, skip)
      verses = if (skip == 0) page else verses + page
      total = page.firstOrNull()?.total ?: if (skip == 0) 0 else total
      if (form == null && skip == 0) everyVerse = total
    } catch (stop: CancellationException) {
      throw stop
    } catch (_: Exception) {
      if (skip == 0) failed = true
    } finally {
      reading = false
    }
  }
  // The verses read again from the first as the form changes; the head stays.
  LaunchedEffect(form, translation, again) { readVerses(0) }

  val numbers = remember { NumberFormat.getIntegerInstance() }
  val list = rememberLazyListState()
  val page = WSTokens.Color.page.color
  Sheet(onDismiss = onClose, detents = Detents.Large, ground = page) {
    SheetBar(stringResource(R.string.root), leading = { BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose) })
    LoadView(study, retry = { tries++ }) { found ->
      if (found == null) {
        EmptyState(stringResource(R.string.root_not_found), Modifier.fillMaxSize())
        return@LoadView
      }
      // The verses' heading or the forms over them stand after the overview and the meanings.
      val versesAt = if (found.senses.size > 3) 3 else 1
      LazyColumn(
        Modifier.fillMaxSize(),
        state = list,
        contentPadding = PaddingValues(top = WSTokens.Space.xs, bottom = WSTokens.Space.lg),
      ) {
        item("overview") {
          Overview(found, everyVerse, word, key, numbers, Modifier.padding(horizontal = WSTokens.Space.sheetMargin).padding(bottom = WSTokens.Space.lg)) {
            key?.let { open?.invoke(NoteReference.Cited(it, it.toString())) }
          }
        }
        if (found.senses.size > 3) {
          stickyHeader("meanings-head") { Heading(stringResource(R.string.meanings)) }
          item("meanings") {
            SelectionContainer {
              RoleText(
                found.senses.joinToString("; "),
                WSTokens.Role.body,
                Modifier.padding(horizontal = WSTokens.Space.sheetMargin).padding(bottom = WSTokens.Space.lg),
              )
            }
          }
        }
        // The forms are the verses' filter, pinned over them; with one form there is nothing to
        // choose, and the verses take a heading instead.
        stickyHeader("verses-head") {
          if (found.forms.size > 1) {
            LazyRow(
              Modifier.fillMaxWidth().background(page).padding(vertical = WSTokens.Space.xs),
              contentPadding = PaddingValues(horizontal = WSTokens.Space.sheetMargin),
              horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
            ) {
              item {
                Chip(stringResource(R.string.every_form, numbers.format(found.words)), form == null, onClick = {
                  form = null
                  scope.launch { list.animateScrollToItem(versesAt) }
                })
              }
              items(found.forms, key = { it.form }) { f ->
                Chip(stringResource(R.string.form_choice, f.spelling, RootStudy.cleanGloss(f.gloss), numbers.format(f.words)), form == f.form, onClick = {
                  form = f.form
                  scope.launch { list.animateScrollToItem(versesAt) }
                })
              }
            }
          } else {
            Heading(versesTitle(found, form, total, numbers))
          }
        }
        when {
          verses.isEmpty() && reading ->
            item("waiting") {
              Box(Modifier.fillMaxWidth().padding(vertical = WSTokens.Space.lg), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            }
          verses.isEmpty() && failed ->
            item("failed") {
              EmptyState(stringResource(R.string.root_verses_failed)) {
                GlassAction(stringResource(R.string.try_again), null, { again++ })
              }
            }
          else -> {
            items(verses, key = { it.key.toString() }) { verse ->
              VerseBody(
                Verse(verse.key.chapter, verse.key.verse, arabic = "", text = verse.body),
                Modifier.padding(horizontal = WSTokens.Space.sheetMargin)
                  .padding(top = WSTokens.Space.sm)
                  .fillMaxWidth()
                  .glassSurface()
                  .clickable(onClickLabel = stringResource(R.string.opens_verse), role = Role.Button) {
                    open?.invoke(NoteReference.Cited(verse.key, verse.key.toString()))
                  }
                  .padding(WSTokens.Space.md),
                words = verse.words,
                highlight = if (translation == Translation.English) verse.marks else emptyList(),
                study = true,
                markedWords = verse.places,
              )
            }
            if (verses.size < total) {
              item("more") {
                Box(Modifier.fillMaxWidth().padding(top = WSTokens.Space.md), contentAlignment = Alignment.Center) {
                  GlassAction(
                    stringResource(R.string.show_more, minOf(ROOT_PAGE, total - verses.size)),
                    null,
                    { scope.launch { readVerses(verses.size) } },
                    enabled = !reading,
                  )
                }
              }
            }
          }
        }
      }
    }
  }
}

/** "1,382 verses", or "411 verses with قال, He said" while a form narrows them. */
@Composable
private fun versesTitle(study: RootStudy, form: String?, total: Int, numbers: NumberFormat): String {
  if (total == 0) return stringResource(R.string.verses)
  val count = "${numbers.format(total)} ${pluralStringResource(R.plurals.root_verses, total)}"
  val chosen = study.forms.firstOrNull { it.form == form } ?: return count
  return stringResource(R.string.verses_with, count, chosen.spelling, RootStudy.cleanGloss(chosen.gloss))
}

/** A section's heading, pinned as the sheet scrolls, on the page's own ground. */
@Composable
private fun Heading(title: String) {
  RoleText(
    title,
    WSTokens.Role.label,
    Modifier.fillMaxWidth()
      .background(WSTokens.Color.page.color)
      .padding(horizontal = WSTokens.Space.sheetMargin)
      .padding(top = WSTokens.Space.xs, bottom = WSTokens.Space.sm)
      .semantics { heading() },
  )
}

/**
 * The root as the sheet's subject, twice the Arabic role, its first senses in a line, its figures,
 * and the word it was opened from.
 */
@Composable
private fun Overview(study: RootStudy, everyVerse: Int?, word: Word?, key: VerseKey?, numbers: NumberFormat, modifier: Modifier, onWord: () -> Unit) {
  Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      SelectionContainer {
        CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
          val arabic = WSTokens.Role.arabic.style()
          androidx.compose.material3.Text(
            study.root,
            color = WSTokens.Color.ink1.color,
            style = arabic.copy(fontSize = arabic.fontSize * 2, lineHeight = if (arabic.lineHeight.isSpecified) arabic.lineHeight * 2 else arabic.lineHeight),
          )
        }
      }
      if (study.senses.isNotEmpty()) {
        SelectionContainer {
          RoleText(study.senses.take(3).joinToString("; "), WSTokens.Role.lead, tone = WSTokens.Color.ink2, align = TextAlign.Center)
        }
      }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
      Figure(study.words, R.plurals.root_words, numbers, Modifier.weight(1f))
      Figure(everyVerse, R.plurals.root_verses, numbers, Modifier.weight(1f))
      Figure(study.forms.size, R.plurals.root_forms, numbers, Modifier.weight(1f))
    }
    if (word != null && key != null) From(word, key, onWord)
  }
}

/** One figure: the number large, what it counts beneath, on a card; a blank until it is counted. */
@Composable
private fun Figure(value: Int?, noun: Int, numbers: NumberFormat, modifier: Modifier) {
  Column(modifier.glassSurface().padding(WSTokens.Space.md), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
    RoleText(value?.let(numbers::format) ?: " ", WSTokens.Role.numeral, features = TABULAR, maxLines = 1)
    RoleText(pluralStringResource(noun, value ?: 2), WSTokens.Role.subhead, tone = WSTokens.Color.ink2, maxLines = 1)
  }
}

/**
 * The word the sheet was opened from: where it stands, its transliteration and gloss, and its
 * Arabic, as a row on the page that opens its verse, its chevron saying so.
 */
@Composable
private fun From(word: Word, key: VerseKey, onClick: () -> Unit) {
  Row(
    Modifier.fillMaxWidth()
      .clickable(onClickLabel = stringResource(R.string.opens_verse), role = Role.Button, onClick = onClick)
      .padding(vertical = WSTokens.Space.xs),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      RoleText(
        if (key.verse == 0) stringResource(R.string.word_in_basmalah, key.chapter, word.index) else stringResource(R.string.word_in_verse, key.toString(), word.index),
        WSTokens.Role.caption,
        tone = WSTokens.Color.ink2,
      )
      RoleText(listOfNotNull(word.transliterated, word.gloss).filter(String::isNotEmpty).joinToString(", "), WSTokens.Role.body, weight = FontWeight.SemiBold)
    }
    RoleText(word.arabic, WSTokens.Role.arabic)
    Icon(painterResource(R.drawable.chevron_forward), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
  }
}
