package org.wikisubmission.android.features.assistant

import android.content.ClipData
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.PrimaryAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/** What the share sheet works on: the link already made, making it, and taking it back where that can be done. */
class ChatSharing(
  /** The link already made, if any, read as the sheet opens. */
  val current: suspend () -> String?,
  /** Makes the link, or carries it on to the chat as it stands now. */
  val make: suspend () -> String,
  /** Takes the link away; null where it cannot be (a guest's copy). */
  val stop: (suspend () -> Unit)?,
  /** Who can read it, in a line beneath. */
  val note: Int,
)

/**
 * Sharing a chat, as the iOS app's `ShareChatSheet` and the site's Share this chat: a card with the
 * share glyph in a round fill (the accent's wash once there is a link), what stands (Not shared,
 * or Shared with the link's address beneath) and the one action that leads at its trailing end,
 * Create link and then Copy link. Beneath it, Share (the system's sheet), Open link and, for a kept
 * conversation, Stop sharing; then the line on who can read it. Nothing is shared until asked.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ShareChatSheet(sharing: ChatSharing, onClose: () -> Unit, changed: (String?) -> Unit = {}) {
  val context = LocalContext.current
  val clipboard = LocalClipboard.current
  val scope = rememberCoroutineScope()
  var link by remember { mutableStateOf<String?>(null) }
  var reading by remember { mutableStateOf(true) }
  var busy by remember { mutableStateOf(false) }
  var copied by remember { mutableStateOf(false) }
  var failed by remember { mutableStateOf(false) }
  LaunchedEffect(Unit) {
    link = runCatching { sharing.current() }.getOrNull()
    reading = false
  }

  // One action at a time; a failure says so beneath, and the sheet stays as it was.
  fun run(work: suspend () -> Unit) {
    if (busy) return
    busy = true
    failed = false
    scope.launch {
      try {
        work()
      } catch (cancelled: CancellationException) {
        throw cancelled
      } catch (other: Exception) {
        failed = true
      } finally {
        busy = false
      }
    }
  }
  suspend fun made(): String = sharing.make().also {
    link = it
    changed(it)
  }

  Sheet(onDismiss = onClose, detents = Detents.MediumLarge) {
    Column(Modifier.fillMaxSize()) {
      SheetBar(stringResource(R.string.share_this_chat), leading = { BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose) })
      Column(
        Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.md),
        verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
      ) {
        if (reading) {
          Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        } else {
          val shared = link
          Row(
            Modifier.fillMaxWidth().glassSurface().padding(WSTokens.Space.md),
            horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Box(
              Modifier.size(WSTokens.Space.hit).background((if (shared == null) WSTokens.Color.fill else WSTokens.Color.accentWash).color, CircleShape),
              contentAlignment = Alignment.Center,
            ) {
              Icon(painterResource(R.drawable.share), null, Modifier.size(WSTokens.Icon.md), tint = (if (shared == null) WSTokens.Color.ink2 else WSTokens.Color.accent).color)
            }
            Column(Modifier.weight(1f)) {
              RoleText(stringResource(if (shared == null) R.string.not_shared else R.string.shared), WSTokens.Role.label)
              RoleText(shared?.let(::address) ?: stringResource(R.string.make_a_link), WSTokens.Role.caption, tone = WSTokens.Color.ink3, maxLines = 1)
            }
            if (shared == null) {
              PrimaryAction(stringResource(R.string.create_link), onClick = { run { made() } }, small = true, busy = busy)
            } else {
              PrimaryAction(stringResource(if (copied) R.string.copied else R.string.copy_link), onClick = {
                run {
                  val url = made()
                  clipboard.setClipEntry(ClipEntry(ClipData.newPlainText(url, url)))
                  copied = true
                }
              }, small = true, enabled = !busy)
            }
          }
          if (shared != null) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
              GlassAction(stringResource(R.string.share), R.drawable.share, onClick = {
                run {
                  val url = made()
                  val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, url)
                  context.startActivity(Intent.createChooser(send, null))
                }
              }, enabled = !busy)
              GlassAction(stringResource(R.string.open_link), R.drawable.open_external_glyph, onClick = { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(shared))) }, enabled = !busy)
              sharing.stop?.let { stop ->
                GlassAction(stringResource(R.string.stop_sharing), null, onClick = {
                  run {
                    stop()
                    link = null
                    copied = false
                    changed(null)
                  }
                }, tone = WSTokens.Color.danger, enabled = !busy)
              }
            }
          }
          RoleText(stringResource(sharing.note), WSTokens.Role.caption, tone = WSTokens.Color.ink3)
        }
        if (failed) RoleText(stringResource(R.string.share_failed), WSTokens.Role.subhead, tone = WSTokens.Color.danger)
      }
    }
  }
}

/** A link as the card says it: its host and path, without the scheme. */
private fun address(url: String): String = url.substringAfter("://")
