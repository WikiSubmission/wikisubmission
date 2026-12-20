package org.wikisubmission.android.features.quran

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import org.wikisubmission.android.R
import org.wikisubmission.android.app.Route
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.MenuRow
import org.wikisubmission.android.design.MenuSection
import org.wikisubmission.android.design.MenuWidth
import org.wikisubmission.android.design.Popover
import org.wikisubmission.android.features.history.LocalVisits
import org.wikisubmission.tokens.WSTokens

/**
 * A verse's long press, wherever it stands, as the iOS app's `VerseMenu`, in the order its sheet
 * sets its actions: Copy, Share (the same words), Bookmark, Recite, Text, Ask, then the way into
 * choosing several (`select`) and, last, About, the way to its sheet. Each is offered where its
 * caller can do it; each action on the verse is a look at it, kept in history at once.
 */
@Composable
fun VerseMenu(
  key: VerseKey,
  text: String,
  open: Boolean,
  onClose: () -> Unit,
  onText: (Pair<String, String>) -> Unit,
  bookmarks: Bookmarks? = null,
  about: (() -> Unit)? = null,
  select: (() -> Unit)? = null,
) {
  if (!open) return
  val context = LocalContext.current
  val visits = LocalVisits.current
  val recitation = LocalRecitation.current
  val voices by recitation.reciters.collectAsState()
  val route = LocalOpen.current
  val added = LocalBookmarkAdded.current
  fun act(run: () -> Unit) {
    onClose()
    visits?.noteVerse(key)
    run()
  }
  Popover(true, onClose, width = MenuWidth) {
    MenuRow(stringResource(R.string.copy), R.drawable.content_copy, onClick = {
      act { context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText(key.toString(), text)) }
    })
    MenuRow(stringResource(R.string.share), R.drawable.share, onClick = { act { context.shareText(text) } })
    if (bookmarks != null) {
      val kept by bookmarks.list.collectAsState()
      val on = kept.any { it.kind == Bookmark.Kind.Verse && it.ref == key.toString() }
      MenuRow(stringResource(if (on) R.string.bookmark_remove else R.string.bookmark_add), if (on) R.drawable.bookmark else R.drawable.bookmark_outline, onClick = {
        act { if (bookmarks.toggle(Bookmark.Kind.Verse, key.toString())) added?.invoke(null) }
      })
    }
    if (voices.isNotEmpty()) MenuRow(stringResource(R.string.recite), R.drawable.play_glyph, onClick = { act { recitation.play(key.chapter, key.verse) } })
    MenuRow(stringResource(R.string.text), R.drawable.text_glyph, onClick = { act { onText(key.toString() to text) } })
    if (route != null) MenuRow(stringResource(R.string.ask), R.drawable.sparkle_glyph, onClick = { act { route(Route.Chat(verse = key)) } })
    if (select != null || about != null) {
      MenuSection(null) {
        if (select != null) MenuRow(stringResource(R.string.select), R.drawable.select_glyph, onClick = { onClose(); select() })
        if (about != null) MenuRow(stringResource(R.string.about), R.drawable.info_glyph, onClick = { onClose(); about() })
      }
    }
  }
}

/**
 * The foot while choosing verses, as the iOS app's selection bar: where the caller offers it, the
 * whole of what is shown chosen or let go (`all`), then what is done with the verses chosen,
 * copy, share (the same words), read them as plain text, and ask SubmissionAI: one verse is the
 * chat's subject, several a question about them. Where more than verses can be chosen, as in
 * Search, `count` is everything chosen, `keys` the verses among it (noted as looked at), `title`
 * names the text and `question` is what is asked of anything but one verse alone.
 */
@Composable
fun VerseSelectionBar(
  keys: List<VerseKey>,
  words: () -> String,
  onText: (Pair<String, String>) -> Unit,
  onDone: () -> Unit,
  modifier: Modifier = Modifier,
  all: (() -> Unit)? = null,
  whole: Boolean = false,
  count: Int = keys.size,
  title: String = VerseCopy.label(keys),
  question: String? = null,
) {
  val context = LocalContext.current
  val visits = LocalVisits.current
  var copied by remember(keys, count) { mutableStateOf(false) }
  val some = count > 0
  fun noted() = keys.forEach { visits?.noteVerse(it) }
  Row(
    modifier.fillMaxWidth()
      .windowInsetsPadding(WindowInsets.navigationBars)
      .padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.sm),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    if (all != null) GlassAction(stringResource(if (whole) R.string.deselect_all else R.string.select_all), null, all)
    Box(Modifier.weight(1f))
    GlassAction(null, if (copied) R.drawable.check else R.drawable.content_copy, {
      context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText(title, words()))
      copied = true
      noted()
    }, description = stringResource(if (copied) R.string.copied else R.string.copy), enabled = some)
    GlassAction(null, R.drawable.share, {
      context.shareText(words())
      noted()
    }, description = stringResource(R.string.share), enabled = some)
    GlassAction(null, R.drawable.text_glyph, {
      onText(title to words())
      noted()
    }, description = stringResource(R.string.text), enabled = some)
    val open = LocalOpen.current
    if (open != null) {
      val asked = question ?: stringResource(if (keys.size == 1) R.string.explain_verse else R.string.explain_verses, VerseCopy.label(keys))
      GlassAction(null, R.drawable.sparkle_glyph, {
        noted()
        open(if (count == 1 && keys.size == 1) Route.Chat(verse = keys[0]) else Route.Chat(draft = asked))
        onDone()
      }, description = stringResource(R.string.ask), enabled = some)
    }
  }
}

private fun android.content.Context.shareText(text: String) {
  val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
  startActivity(Intent.createChooser(send, null))
}
