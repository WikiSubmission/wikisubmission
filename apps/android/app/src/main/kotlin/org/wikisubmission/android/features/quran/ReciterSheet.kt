package org.wikisubmission.android.features.quran

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import java.text.NumberFormat
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.GroupedRow
import org.wikisubmission.android.design.GroupedSection
import org.wikisubmission.android.design.Meter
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
 * they have one, Play, which takes the voice and recites in it, the name where the list shows a
 * shorter one, the language, and how much of the Quran they have recorded as one bar. A
 * recitation is whole unless it is in progress, since one is published only with every verse or
 * as in progress: a whole one's bar is full, and one in progress shows the share of the verses it
 * has (`quran_recorded`) and, beneath, each recorded sura to play from (`RecordedRow`). No count
 * of suras or verses is written out. `onPlay` is given the verses of one in progress and the sura
 * to start at, the first recorded where null; null verses for a whole one.
 */
@Composable
fun ReciterSheet(reciter: Reciter, catalog: Catalog, onPlay: (List<Recorded>?, Int?) -> Unit, onClose: () -> Unit) {
  val quran = LocalQuran.current
  var suras by remember(reciter.id) { mutableStateOf<List<Recorded>?>(null) }
  var failed by remember(reciter.id) { mutableStateOf(false) }
  LaunchedEffect(reciter.id) {
    // The suras' lengths, which the bars here are set against.
    catalog.load()
    if (!reciter.inProgress) return@LaunchedEffect
    runCatching { quran?.recorded(reciter.id) ?: throw IllegalStateException() }
      .onSuccess { suras = it }
      .onFailure { failed = true }
  }
  val chapters = (catalog.chapters.collectAsStateWithLifecycle().value as? Load.Ready)?.value.orEmpty()
  val every = chapters.sumOf { it.verseCount }
  val found = suras
  // Every verse for a whole recitation; for one in progress those recorded, none until read.
  val have = if (reciter.inProgress) found?.sumOf { it.numbered } else every
  val ready = !reciter.inProgress || !found.isNullOrEmpty()
  val arabic = stringResource(R.string.arabic)
  val facts =
    buildList<@Composable () -> Unit> {
      if (reciter.shown != reciter.name) add { GroupedRow(stringResource(R.string.name), value = reciter.name) }
      add { GroupedRow(stringResource(R.string.language), value = reciter.languageLabel(arabic)) }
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
      GroupedSection(
        rows =
          listOf {
            GroupedRow(stringResource(R.string.play), R.drawable.play_glyph, tone = WSTokens.Color.accent, onClick = { if (ready) onPlay(if (reciter.inProgress) found else null, null) })
          },
      )
      GroupedSection(rows = facts)
      if (have != null) RecordedBar(have, every, reciter.inProgress)
      when {
        !reciter.inProgress -> {}
        !found.isNullOrEmpty() -> GroupedSection(rows = found.map { recorded -> { RecordedRow(recorded, catalog) { onPlay(found, recorded.chapter) } } })
        failed -> RoleText(stringResource(R.string.recorded_failed), WSTokens.Role.body, Modifier.padding(horizontal = WSTokens.Space.md), tone = WSTokens.Color.ink2)
        found == null ->
          Box(Modifier.fillMaxWidth().heightIn(min = WSTokens.Space.hit), contentAlignment = Alignment.Center) {
            CircularProgressIndicator(Modifier.size(WSTokens.Icon.md))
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
 * How much of the Quran is recorded, on the sheet's own ground as the site sets it: the word, the
 * bar (`Meter`), and beneath it Complete or the share of the verses, never a whole hundred while
 * a verse is missing and never nothing once one is in. As wide as the panels it stands between.
 */
@Composable
private fun RecordedBar(have: Int, all: Int, inProgress: Boolean) {
  val share = if (have == 0) 0 else (have * 100 / maxOf(1, all)).coerceIn(1, 99)
  val said = if (inProgress) remember(share) { NumberFormat.getPercentInstance().format(share / 100.0) } else stringResource(R.string.complete)
  val label = stringResource(R.string.recorded)
  Column(
    Modifier.fillMaxWidth()
      .padding(horizontal = WSTokens.Space.md)
      .clearAndSetSemantics { contentDescription = "$label, $said" },
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
  ) {
    RoleText(label, WSTokens.Role.label)
    Meter(have.toFloat() / maxOf(1, all))
    RoleText(said, WSTokens.Role.caption, tone = WSTokens.Color.ink2)
  }
}
