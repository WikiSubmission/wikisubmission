package org.wikisubmission.android.features.quran

import android.content.ClipData
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color as AndroidColor
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.text.format.Formatter
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.core.content.FileProvider
import java.io.File
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.wikisubmission.android.R
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.ProgressLine
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.TABULAR
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * The Quran as a book over the reader, from the reader menu's Book row, as the iOS app's
 * `EditionSheet`: the edition fetched to the phone with its progress shown, then its pages one
 * under another at the sheet's width, drawn by the system's own PDF renderer; Share hands on the
 * file itself. Until an edition is built, it says so.
 */
@Composable
fun EditionSheet(edition: BookEdition, label: String, onClose: () -> Unit) {
  val context = LocalContext.current
  val quran = LocalQuran.current
  var file by remember { mutableStateOf<File?>(null) }
  var failure by remember { mutableStateOf<Int?>(null) }
  var received by remember { mutableLongStateOf(0L) }
  var expected by remember { mutableLongStateOf(0L) }
  var attempt by remember { mutableIntStateOf(0) }
  LaunchedEffect(edition, attempt) {
    failure = null
    try {
      file = edition.file(context.cacheDir, label, current = { quran?.editionBuild(edition.key) }) { done, all ->
        received = done
        expected = all
      }
    } catch (e: CancellationException) {
      throw e
    } catch (e: BookEdition.NotBuilt) {
      failure = R.string.book_not_ready
    } catch (e: Exception) {
      failure = R.string.book_failed
    }
  }
  Sheet(onDismiss = onClose, detents = Detents.Large, ground = WSTokens.Color.band.color) {
    SheetBar(
      label,
      leading = { BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose) },
      trailing = {
        val shared = file
        if (shared != null) {
          BarGlyph(R.drawable.share, stringResource(R.string.share)) {
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.files", shared)
            // The file rides as the intent's clip as well, so the chooser itself may read it for its preview.
            val send =
              Intent(Intent.ACTION_SEND).setType("application/pdf").putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                .apply { clipData = ClipData.newRawUri(null, uri) }
            context.startActivity(Intent.createChooser(send, null))
          }
        }
      },
    )
    val shown = file
    val failed = failure
    when {
      shown != null -> PdfPages(shown)
      failed != null ->
        Column(
          Modifier.fillMaxSize().padding(WSTokens.Space.pageMargin),
          verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm, Alignment.CenterVertically),
          horizontalAlignment = Alignment.CenterHorizontally,
        ) {
          RoleText(stringResource(failed), WSTokens.Role.body, tone = WSTokens.Color.ink2, align = TextAlign.Center)
          if (failed == R.string.book_failed) {
            TextButton(onClick = { attempt++ }) { RoleText(stringResource(R.string.try_again), WSTokens.Role.labelSm, tone = WSTokens.Color.accent) }
          }
        }
      else -> FetchProgress(received, expected)
    }
  }
}

/** A fetch under way, as the iOS app's `FetchProgress`: the wait, then how far, in sizes, once the whole is known. */
@Composable
private fun FetchProgress(received: Long, expected: Long) {
  val context = LocalContext.current
  Column(
    Modifier.fillMaxSize().padding(horizontal = WSTokens.Space.xl),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md, Alignment.CenterVertically),
    horizontalAlignment = Alignment.CenterHorizontally,
  ) {
    CircularProgressIndicator()
    val size = { bytes: Long -> Formatter.formatShortFileSize(context, bytes) }
    if (expected > 0) {
      ProgressLine(received.coerceAtMost(expected).toFloat() / expected, WSTokens.Color.accent)
      RoleText(stringResource(R.string.fetched_of, size(received), size(expected)), WSTokens.Role.subhead, tone = WSTokens.Color.ink3, features = TABULAR)
    } else if (received > 0) {
      RoleText(size(received), WSTokens.Role.subhead, tone = WSTokens.Color.ink3, features = TABULAR)
    }
  }
}

/**
 * A PDF's pages one under another at the frame's width, as a reader scrolls them: each drawn when
 * it comes near, white as paper is, at the screen's own density. The system's renderer opens one
 * page at a time, so the pages take their turn.
 */
@Composable
private fun PdfPages(file: File) {
  val document by produceState<Pdf?>(null, file) {
    value = withContext(Dispatchers.IO) { runCatching { Pdf(file) }.getOrNull() }
  }
  val pdf = document ?: return Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
  DisposableEffect(pdf) { onDispose { pdf.close() } }
  BoxWithConstraints(Modifier.fillMaxSize()) {
    val width = with(LocalDensity.current) { maxWidth.roundToPx() }
    LazyColumn(
      contentPadding = PaddingValues(WSTokens.Space.sm),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    ) {
      items(pdf.count) { index ->
        val page by produceState<Bitmap?>(null, pdf, index, width) { value = pdf.draw(index, width) }
        val description = stringResource(R.string.page_number, index + 1)
        Box(
          Modifier.fillMaxWidth().aspectRatio(pdf.aspect).background(WSTokens.Color.card.color).semantics { contentDescription = description },
        ) {
          page?.let { Image(it.asImageBitmap(), contentDescription = null, Modifier.fillMaxSize()) }
        }
      }
    }
  }
}

/** A PDF open to draw from: its count of pages and the first's shape, which the others take until drawn. */
private class Pdf(file: File) {
  private val descriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
  private val renderer = PdfRenderer(descriptor)
  private val turn = Mutex()
  val count: Int = renderer.pageCount
  val aspect: Float = if (count == 0) 1f else renderer.openPage(0).use { it.width.toFloat() / it.height }

  suspend fun draw(index: Int, width: Int): Bitmap? =
    withContext(Dispatchers.IO) {
      turn.withLock {
        runCatching {
          renderer.openPage(index).use { page ->
            val height = (width * page.height.toFloat() / page.width).toInt()
            Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888).also {
              it.eraseColor(AndroidColor.WHITE)
              page.render(it, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
            }
          }
        }.getOrNull()
      }
    }

  fun close() {
    runCatching { renderer.close() }
    runCatching { descriptor.close() }
  }
}
