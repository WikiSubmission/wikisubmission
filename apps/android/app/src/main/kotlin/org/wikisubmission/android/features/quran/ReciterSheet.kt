package org.wikisubmission.android.features.quran

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import java.text.NumberFormat
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.GroupedRow
import org.wikisubmission.android.design.GroupedSection
import org.wikisubmission.android.design.Remote
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.TagPill
import org.wikisubmission.android.design.groundOfGroups
import org.wikisubmission.android.design.rememberRemoteImage
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * A reciter's own sheet, raised by the info button beside their name in the list of voices
 * (`ReciterChoices`) without choosing them, as the iOS app's `ReciterSheet`: their portrait where
 * they have one, the name where the list shows a shorter one, the language, and how much of the
 * Quran they have recorded. A recitation is whole unless it is in progress, since one is
 * published only with every verse or as in progress; one in progress says how many suras and
 * verses it has (`quran_recorded`), with a bar of the verses and each recorded sura beneath.
 */
@Composable
fun ReciterSheet(reciter: Reciter, catalog: Catalog, onClose: () -> Unit) {
  val quran = LocalQuran.current
  var suras by remember(reciter.id) { mutableStateOf<List<Recorded>?>(null) }
  var failed by remember(reciter.id) { mutableStateOf(false) }
  LaunchedEffect(reciter.id) {
    // The suras' lengths, which every count here is set against.
    catalog.load()
    if (!reciter.inProgress) return@LaunchedEffect
    runCatching { quran?.recorded(reciter.id) ?: throw IllegalStateException() }
      .onSuccess { suras = it }
      .onFailure { failed = true }
  }
  val chapters = (catalog.chapters.collectAsStateWithLifecycle().value as? Load.Ready)?.value.orEmpty()
  val numbers = remember { NumberFormat.getIntegerInstance() }
  val allSuras = numbers.format(chapters.size)
  val everyVerse = chapters.sumOf { it.verseCount }
  val allVerses = numbers.format(everyVerse)
  val found = suras
  val have = found?.sumOf { it.numbered } ?: 0
  val arabic = stringResource(R.string.arabic)
  val facts =
    buildList<@Composable () -> Unit> {
      if (reciter.shown != reciter.name) add { GroupedRow(stringResource(R.string.name), value = reciter.name) }
      add { GroupedRow(stringResource(R.string.language), value = reciter.languageLabel(arabic)) }
      when {
        !reciter.inProgress -> {
          add { GroupedRow(stringResource(R.string.suras), value = stringResource(R.string.recorded_all, allSuras)) }
          add { GroupedRow(stringResource(R.string.verses), value = stringResource(R.string.recorded_all, allVerses)) }
        }
        found != null -> {
          add { GroupedRow(stringResource(R.string.suras), value = stringResource(R.string.recorded_some, numbers.format(found.size), allSuras)) }
          add { GroupedRow(stringResource(R.string.verses), value = stringResource(R.string.recorded_some, numbers.format(have), allVerses)) }
        }
        failed -> add { RoleText(stringResource(R.string.recorded_failed), WSTokens.Role.body, Modifier.padding(WSTokens.Space.md), tone = WSTokens.Color.ink2) }
        else ->
          add {
            Box(Modifier.fillMaxWidth().heightIn(min = WSTokens.Space.hit), contentAlignment = Alignment.Center) {
              CircularProgressIndicator(Modifier.size(WSTokens.Icon.md))
            }
          }
      }
    }
  Sheet(onDismiss = onClose, ground = groundOfGroups) {
    SheetBar(
      reciter.shown,
      leading = { BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose) },
    )
    Column(
      Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(vertical = WSTokens.Space.md),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
    ) {
      if (reciter.picture != null || reciter.inProgress) Head(reciter)
      GroupedSection(rows = facts)
      if (!found.isNullOrEmpty()) {
        Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
          RecordedBar(have, everyVerse, stringResource(R.string.recorded_verses, numbers.format(have), allVerses))
          GroupedSection(rows = found.map { recorded -> { RecordedRow(recorded, catalog) } })
        }
      }
    }
  }
}

/**
 * The portrait on the sheet's own ground, inside the hairline rim every artwork keeps, and beneath
 * it the pill the list of voices marks a recitation in progress with.
 */
@Composable
private fun Head(reciter: Reciter) {
  Column(
    Modifier.fillMaxWidth(),
    horizontalAlignment = Alignment.CenterHorizontally,
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    reciter.picture?.let { url ->
      val picture by rememberRemoteImage(url)
      val shape = RoundedCornerShape(WSTokens.Radius.card)
      Box(
        Modifier.size(WSTokens.Figure.section)
          .clip(shape)
          .background(WSTokens.Color.fill.color)
          .border(WSTokens.hairline, WSTokens.Color.cardEdge.color, shape),
      ) {
        (picture as? Remote.Loaded)?.let { Image(it.image, contentDescription = null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) }
      }
    }
    if (reciter.inProgress) TagPill(stringResource(R.string.in_progress))
  }
}

/**
 * How far a recitation in progress has come, verses recorded against all there are, as the site's
 * `Meter` on a page and the prayer times' bar: a capsule track with the part run in the accent,
 * as wide as the panels it stands between.
 */
@Composable
private fun RecordedBar(have: Int, all: Int, heard: String) {
  val run = (have.toFloat() / maxOf(1, all)).coerceIn(0f, 1f)
  Box(
    Modifier.fillMaxWidth()
      .padding(horizontal = WSTokens.Space.md)
      .height(WSTokens.Space.xs)
      .clip(CircleShape)
      .background(WSTokens.Color.fill2.color)
      .semantics { contentDescription = heard },
  ) {
    Box(Modifier.fillMaxHeight().fillMaxWidth(run).clip(CircleShape).background(WSTokens.Color.accent.color))
  }
}
