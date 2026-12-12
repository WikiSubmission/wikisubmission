package org.wikisubmission.android.features.search

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import org.wikisubmission.android.R
import org.wikisubmission.android.design.MenuRow
import org.wikisubmission.android.design.MenuWidth
import org.wikisubmission.android.design.Popover
import org.wikisubmission.android.features.quran.VerseCopy
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.android.features.quran.VerseMenu

/**
 * Verses chosen among the results, as the iOS app's Select in Search: from any set, each with its
 * words, acted on together from the foot. `selecting` while choosing; `start` begins it with one
 * verse, from a verse's long press; `about` opens a verse's sheet; `onText` shows words as text.
 */
class Choosing(
  val selecting: Boolean,
  val chosen: Map<VerseKey, String>,
  val pick: (VerseKey, String) -> Unit,
  val start: (VerseKey, String) -> Unit,
  val about: (VerseKey) -> Unit,
  val onText: (Pair<String, String>) -> Unit,
)

val LocalChoosing = compositionLocalOf<Choosing?> { null }

/**
 * A verse among the results, as the iOS app's: a tap opens it, or while choosing chooses it where it
 * can be (`choosable`); held, it offers its menu (`VerseMenu`), with Select where it can be chosen.
 * `content` takes the press and whether the verse is chosen (null while not choosing).
 */
@Composable
fun HeldVerse(key: VerseKey, text: String, choosable: Boolean, open: () -> Unit, content: @Composable (Modifier, Boolean?) -> Unit) {
  val choosing = LocalChoosing.current
  var menu by remember { mutableStateOf(false) }
  val selecting = choosing?.selecting == true
  val chosen = if (selecting && choosable) key in choosing!!.chosen else null
  val press =
    Modifier.combinedClickable(
      role = Role.Button,
      onLongClick = if (choosing != null && !selecting) ({ menu = true }) else null,
      onClick = {
        when {
          !selecting -> open()
          choosable -> choosing!!.pick(key, text)
        }
      },
    )
  Box {
    content(press, chosen)
    if (choosing != null) {
      VerseMenu(
        key,
        VerseCopy.pairs(listOf(key to text)),
        open = menu,
        onClose = { menu = false },
        onText = choosing.onText,
        about = { choosing.about(key) },
        select = if (choosable) ({ choosing.start(key, text) }) else null,
      )
    }
  }
}

/**
 * A result that is not a verse, as the iOS app's: a tap opens it; held, Open, Copy (its title and
 * its words) and, where it lives on the web, Share. Not while choosing verses, when it rests.
 */
@Composable
fun HeldResult(title: String, words: String, url: String?, open: (() -> Unit)?, content: @Composable (Modifier) -> Unit) {
  val context = LocalContext.current
  val selecting = LocalChoosing.current?.selecting == true
  var menu by remember { mutableStateOf(false) }
  val press = Modifier.combinedClickable(enabled = !selecting, role = Role.Button, onLongClick = { menu = true }, onClick = { open?.invoke() })
  Box {
    content(press)
    Popover(menu, onClose = { menu = false }, width = MenuWidth) {
      if (open != null) MenuRow(stringResource(R.string.open), R.drawable.arrow_forward, onClick = { menu = false; open() })
      MenuRow(stringResource(R.string.copy), R.drawable.content_copy, onClick = {
        menu = false
        context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText(title, "$title\n\n${SearchQuery.unmarked(words)}"))
      })
      if (url != null && (url.startsWith("https://") || url.startsWith("http://"))) {
        MenuRow(stringResource(R.string.share), R.drawable.share, onClick = {
          menu = false
          context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, url), null))
        })
      }
    }
  }
}
