package org.wikisubmission.android.features.quran

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.calculateEndPadding
import androidx.compose.foundation.layout.calculateStartPadding
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.android.design.rowPress
import org.wikisubmission.tokens.WSTokens

/**
 * The introduction and every appendix as rows, as the iOS app's `AppendicesView`: its number in
 * the third ink, its title, and the first words beneath.
 */
@Composable
fun AppendicesScreen(catalog: Catalog, onBack: () -> Unit, onDocument: (String) -> Unit) {
  val documents by catalog.documents.collectAsStateWithLifecycle()
  val scope = rememberCoroutineScope()
  LaunchedEffect(Unit) { catalog.loadDocuments() }
  RoomScaffold(
    bar = { StackBar(onBack, title = { RoleText(stringResource(R.string.appendices), WSTokens.Role.label, Modifier.semantics { heading() }, maxLines = 1) }) },
  ) { bars ->
    LoadView(documents, retry = { scope.launch { catalog.loadDocuments() } }, Modifier.padding(top = bars.calculateTopPadding())) { all ->
      val direction = LocalLayoutDirection.current
      LazyColumn(
        contentPadding =
          PaddingValues(
            start = bars.calculateStartPadding(direction),
            end = bars.calculateEndPadding(direction),
            bottom = bars.calculateBottomPadding() + WSTokens.Space.lg,
          ),
      ) {
        items(all, key = { it.key }) { document ->
          Row(
            Modifier.fillMaxWidth()
              .rowPress { onDocument(document.key) }
              .padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.sm),
            horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
          ) {
            RoleText(document.appendixNumber?.toString().orEmpty(), WSTokens.Role.subhead, Modifier.widthIn(min = WSTokens.Space.lg), tone = WSTokens.Color.ink3, features = TABULAR)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 3)) {
              RoleText(document.title, WSTokens.Role.label)
              document.preview?.takeIf { it.isNotBlank() }?.let { RoleText(it, WSTokens.Role.subhead, tone = WSTokens.Color.ink3, maxLines = 4) }
            }
          }
        }
      }
    }
  }
}
