package org.wikisubmission.android.features.quran

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.onClick
import org.wikisubmission.android.R
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.GroupedRow
import org.wikisubmission.android.design.GroupedSection
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.android.design.groundOfGroups
import org.wikisubmission.tokens.WSTokens

/**
 * Every sura a recitation still being recorded has any verse of, the sheet Browse All raises from
 * the notice that a verse is not recorded yet, as the iOS app's `RecordedSheet`: Play All, then
 * each sura with how many of its verses are in. A tap plays the recorded verses from that sura on,
 * through every recorded sura after it (`playRecorded`), lowers the sheet and opens the reader at
 * the sura it starts in (`onRead`), so the page follows from there.
 */
@Composable
fun RecordedSheet(catalog: Catalog, onRead: (Int) -> Unit, onClose: () -> Unit) {
  val quran = LocalQuran.current
  val recitation = LocalRecitation.current
  val reciter = LocalReaderSettings.current.choices.value.reciter
  var suras by remember { mutableStateOf<List<Recorded>?>(null) }
  var failed by remember { mutableStateOf(false) }
  LaunchedEffect(reciter) {
    runCatching { quran?.recorded(reciter) ?: throw IllegalStateException() }
      .onSuccess { suras = it }
      .onFailure { failed = true }
  }
  val play = { from: Int? ->
    val found = suras.orEmpty()
    recitation.playRecorded(found, from)
    onClose()
    (from ?: found.firstOrNull()?.chapter)?.let(onRead)
  }
  Sheet(onDismiss = onClose, ground = groundOfGroups) {
    SheetBar(
      recitation.reciter(reciter)?.shown.orEmpty(),
      leading = { BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose) },
    )
    val found = suras
    when {
      found != null ->
        Column(
          Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(vertical = WSTokens.Space.md),
          verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
        ) {
          GroupedSection(rows = listOf { GroupedRow(stringResource(R.string.play_all), R.drawable.play_glyph, tone = WSTokens.Color.accent, onClick = { if (found.isNotEmpty()) play(null) }) })
          if (found.isNotEmpty()) GroupedSection(rows = found.map { recorded -> { RecordedRow(recorded, catalog) { play(recorded.chapter) } } })
        }
      failed ->
        RoleText(stringResource(R.string.recorded_failed), WSTokens.Role.body, Modifier.padding(WSTokens.Space.pageMargin), tone = WSTokens.Color.ink2)
      else -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
    }
  }
}

/**
 * One recorded sura: its number and name, and how many of its verses are in, in the third ink. A
 * press plays from it where the sheet plays (`onClick`); a reciter's own sheet only says it.
 */
@Composable
fun RecordedRow(recorded: Recorded, catalog: Catalog, onClick: (() -> Unit)? = null) {
  val chapter = catalog.chapter(recorded.chapter)
  val name = chapter?.title(readingIn()).orEmpty()
  val count = stringResource(R.string.recorded_of, recorded.numbered, chapter?.verseCount ?: 0)
  val label = stringResource(R.string.recorded_row, recorded.chapter, name, count)
  Row(
    Modifier.fillMaxWidth()
      .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)
      .clearAndSetSemantics {
        contentDescription = label
        if (onClick != null) {
          role = Role.Button
          onClick { onClick(); true }
        }
      }
      .heightIn(min = WSTokens.Space.hit)
      .padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.xs),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    RoleText("${recorded.chapter}", WSTokens.Role.label, tone = WSTokens.Color.ink3, features = TABULAR)
    RoleText(name, WSTokens.Role.label, Modifier.weight(1f), maxLines = 1)
    RoleText(count, WSTokens.Role.subhead, tone = WSTokens.Color.ink3, features = TABULAR)
  }
}
