package org.wikisubmission.android.features.quran

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.tokens.WSTokens

/** The Quran's front: every sura as a row, and the way to Bookmarks in the bar. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QuranHome(catalog: Catalog, onOpen: (Chapter) -> Unit, onBookmarks: () -> Unit) {
  val chapters by catalog.chapters.collectAsStateWithLifecycle()
  val scope = rememberCoroutineScope()
  val scroll = TopAppBarDefaults.pinnedScrollBehavior()
  LaunchedEffect(Unit) { catalog.load() }

  Scaffold(
    modifier = Modifier.nestedScroll(scroll.nestedScrollConnection),
    topBar = {
      TopAppBar(
        title = { Text(stringResource(R.string.quran)) },
        actions = {
          IconButton(onClick = onBookmarks) {
            Icon(painterResource(R.drawable.bookmark_outline), contentDescription = stringResource(R.string.bookmarks))
          }
        },
        scrollBehavior = scroll,
      )
    },
  ) { bars ->
    LoadView(chapters, retry = { scope.launch { catalog.load() } }) { list ->
      LazyColumn(contentPadding = bars) {
        items(list, key = { it.number }) { chapter -> SuraRow(chapter, onClick = { onOpen(chapter) }) }
      }
    }
  }
}

/**
 * A sura as a row: its number in the third ink, its name, and beneath it the name as it is said
 * with how many verses it has. One row for a screen reader, which says it whole.
 */
@Composable
fun SuraRow(chapter: Chapter, onClick: () -> Unit, modifier: Modifier = Modifier) {
  Row(
    modifier.fillMaxWidth()
      .clickable(onClick = onClick)
      .padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.sm),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    RoleText(
      chapter.number.toString(),
      WSTokens.Role.subhead,
      Modifier.widthIn(min = WSTokens.Space.hitSm),
      tone = WSTokens.Color.ink3,
      features = TABULAR,
    )
    Column {
      RoleText(chapter.title(Translation.English), WSTokens.Role.label)
      val verses = pluralStringResource(R.plurals.verse_count, chapter.verseCount, chapter.verseCount)
      // A sura with no name as it is said shows its verses alone, with nothing before them.
      RoleText(
        listOf(chapter.titleTransliterated, verses).filter { it.isNotBlank() }.joinToString(", "),
        WSTokens.Role.subhead,
        tone = WSTokens.Color.ink3,
      )
    }
  }
}
