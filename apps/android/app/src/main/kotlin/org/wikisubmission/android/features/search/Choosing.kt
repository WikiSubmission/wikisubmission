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
 * Results chosen among a search's, as the iOS app's Select in Search: from any set, any kind, each
 * as it was found (`ChosenResult`), in the order chosen, acted on together from the foot.
 * `selecting` while choosing; `start` begins it with one result, from a long press's Select;
 * `about` opens a verse's sheet; `onText` shows words as text.
 */
class Choosing(
  val selecting: Boolean,
  val chosen: List<ChosenResult>,
  val pick: (ChosenResult) -> Unit,
  val start: (ChosenResult) -> Unit,
  val about: (VerseKey) -> Unit,
  val onText: (Pair<String, String>) -> Unit,
) {
  fun isChosen(choice: ChosenResult): Boolean = chosen.any { it.id == choice.id }
}

val LocalChoosing = compositionLocalOf<Choosing?> { null }

/**
 * A verse, or a subtitle or footnote found at one, among the results, as the iOS app's: a tap
 * opens it, or while choosing chooses it (`choice`, the verse itself unless given); held, it offers
 * the verse's menu (`VerseMenu`), whose Select starts the choosing with that choice. `content`
 * takes the press and whether it is chosen (null while not choosing).
 */
@Composable
fun HeldVerse(key: VerseKey, text: String, open: () -> Unit, choice: ChosenResult = ChosenResult.verse(key, text), content: @Composable (Modifier, Boolean?) -> Unit) {
  val choosing = LocalChoosing.current
  var menu by remember { mutableStateOf(false) }
  val selecting = choosing?.selecting == true
  val chosen = if (selecting) choosing!!.isChosen(choice) else null
  val press =
    Modifier.combinedClickable(
      role = Role.Button,
      onLongClick = if (choosing != null && !selecting) ({ menu = true }) else null,
      onClick = { if (selecting) choosing!!.pick(choice) else open() },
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
        select = { choosing.start(choice) },
      )
    }
  }
}

/**
 * A result that is not a verse, as the iOS app's: a tap opens it, or while choosing chooses it
 * where it can be chosen (`choice`); held, Open, Copy (its title and its words), Share where it
 * lives on the web, and Select, which starts the choosing with it. `content` takes the press and
 * whether it is chosen (null while not choosing).
 */
@Composable
fun HeldResult(title: String, words: String, url: String?, choice: ChosenResult?, open: (() -> Unit)?, content: @Composable (Modifier, Boolean?) -> Unit) {
  val context = LocalContext.current
  val choosing = LocalChoosing.current
  val selecting = choosing?.selecting == true
  var menu by remember { mutableStateOf(false) }
  val chosen = if (selecting && choice != null) choosing!!.isChosen(choice) else null
  val press =
    Modifier.combinedClickable(
      enabled = !selecting || choice != null,
      role = Role.Button,
      onLongClick = if (!selecting) ({ menu = true }) else null,
      onClick = {
        when {
          !selecting -> open?.invoke()
          choice != null -> choosing!!.pick(choice)
        }
      },
    )
  Box {
    content(press, chosen)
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
      if (choice != null && choosing != null) {
        MenuRow(stringResource(R.string.select), R.drawable.select_glyph, onClick = { menu = false; choosing.start(choice) })
      }
    }
  }
}
