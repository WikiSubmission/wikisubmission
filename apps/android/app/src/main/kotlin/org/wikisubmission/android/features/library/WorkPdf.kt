package org.wikisubmission.android.features.library

import android.content.Context
import android.graphics.Bitmap
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import java.io.File
import java.security.MessageDigest
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.wikisubmission.android.R
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.app.WikiSubmissionApp
import org.wikisubmission.android.backend.fileBearer

/**
 * A file the Library keeps, fetched once into the app's cache and read from there after, as the iOS
 * app's `FileFetch.cached`, with how much has come of how much as it comes.
 */
object FileFetch {
  private val http = OkHttpClient()

  fun cached(context: Context, url: String): File {
    val name = MessageDigest.getInstance("SHA-256").digest(url.toByteArray()).joinToString("") { "%02x".format(it) }.take(32)
    return File(File(context.cacheDir, "library/works").apply { mkdirs() }, "$name.pdf")
  }

  /** What a request for `url` carries for whoever is signed in on this phone now (`fileBearer`). */
  suspend fun bearer(context: Context, url: String): String? =
    fileBearer(url, AppConfig.siteUrl, (context.applicationContext as? WikiSubmissionApp)?.account?.accessToken())

  suspend fun fetch(context: Context, url: String, bearer: String? = null, progress: (Long, Long) -> Unit): File =
    withContext(Dispatchers.IO) {
      val file = cached(context, url)
      if (file.exists() && file.length() > 0) return@withContext file
      val part = File(file.path + ".part")
      val request = Request.Builder().url(url).apply { if (bearer != null) header("Authorization", bearer) }.build()
      http.newCall(request).execute().use { response ->
        if (!response.isSuccessful) throw java.io.IOException("The file answered ${response.code}")
        val total = response.body.contentLength()
        var done = 0L
        response.body.byteStream().use { input ->
          part.outputStream().use { output ->
            val buffer = ByteArray(64 * 1024)
            while (true) {
              val read = input.read(buffer)
              if (read < 0) break
              output.write(buffer, 0, read)
              done += read
              progress(done, total)
            }
          }
        }
      }
      part.renameTo(file)
      file
    }

  /** A count of bytes in steps of 1,024, as the site counts them. */
  fun size(bytes: Long): String = WorkResource("", "", "", null, null, null, bytes, null).size
}

/** An open document's pages, drawn one at a time, since a renderer opens one page at once. */
class PdfPages(file: File) : AutoCloseable {
  private val descriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
  private val renderer = PdfRenderer(descriptor)
  private val lock = Mutex()
  val count: Int = renderer.pageCount

  /** The page's width over its height. */
  val aspects: List<Float> = (0 until count).map { i -> renderer.openPage(i).use { it.width.toFloat() / it.height } }

  suspend fun draw(index: Int, width: Int): Bitmap =
    lock.withLock {
      withContext(Dispatchers.IO) {
        renderer.openPage(index).use { page ->
          val height = (width * page.height.toFloat() / page.width).toInt().coerceAtLeast(1)
          val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
          bitmap.eraseColor(android.graphics.Color.WHITE)
          page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
          bitmap
        }
      }
    }

  override fun close() {
    renderer.close()
    descriptor.close()
  }
}

/**
 * A PDF the Library keeps, read in the work's page as the iOS app's `WorkPDF`: fetched once to the
 * phone, then its pages one under another in a page-shaped frame, opening at the page a citation
 * names. The page in view is told back (`onPage`), and the file once it is here (`onFile`).
 */
@Composable
fun WorkPdf(url: String, page: Int, onPage: (Int) -> Unit, onFile: (File) -> Unit) {
  val context = LocalContext.current
  var received by remember { mutableStateOf(0L to 0L) }
  var tries by remember { mutableStateOf(0) }
  val file by produceState<Result<File>?>(null, url, tries) {
    value = runCatching { FileFetch.fetch(context, url, FileFetch.bearer(context, url)) { done, all -> received = done to all } }
  }
  LaunchedEffect(file) { file?.getOrNull()?.let(onFile) }
  Box(
    Modifier.fillMaxWidth().aspectRatio(WSTokens.Aspect.cover).clip(RoundedCornerShape(WSTokens.Radius.card)).background(WSTokens.Color.band.color),
    contentAlignment = Alignment.Center,
  ) {
    val got = file
    when {
      got == null -> FetchProgress(received.first, received.second)
      got.isFailure -> EmptyState(stringResource(R.string.lib_pdf_failed), action = { GlassAction(stringResource(R.string.try_again), null, { tries++ }) })
      else -> PdfView(got.getOrThrow(), page, onPage)
    }
  }
}

/** A fetch under way: the wait, and how much has come of how much once the server says. */
@Composable
fun FetchProgress(received: Long, expected: Long) {
  Column(Modifier.padding(horizontal = WSTokens.Space.xl), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md), horizontalAlignment = Alignment.CenterHorizontally) {
    CircularProgressIndicator(color = WSTokens.Color.ink3.color)
    if (expected > 0) {
      LinearProgressIndicator(progress = { (received.toFloat() / expected).coerceIn(0f, 1f) }, Modifier.fillMaxWidth())
      RoleText(stringResource(R.string.lib_fetched, FileFetch.size(received), FileFetch.size(expected)), WSTokens.Role.subhead, tone = WSTokens.Color.ink3)
    } else if (received > 0) {
      RoleText(FileFetch.size(received), WSTokens.Role.subhead, tone = WSTokens.Color.ink3)
    }
  }
}

/**
 * A document's pages one under another at the frame's width, as the iOS app's `PDFPages`: `page`
 * (from one) is gone to when it is set from outside, and the page in view is told back.
 */
@Composable
fun PdfView(file: File, page: Int, onPage: (Int) -> Unit, modifier: Modifier = Modifier) {
  val pages = remember(file) { runCatching { PdfPages(file) }.getOrNull() }
  DisposableEffect(pages) { onDispose { pages?.close() } }
  if (pages == null || pages.count == 0) {
    EmptyState(stringResource(R.string.lib_pdf_failed))
    return
  }
  val list: LazyListState = rememberLazyListState(initialFirstVisibleItemIndex = (page - 1).coerceIn(0, pages.count - 1))
  // A page set from outside (an article of an issue) is gone to; the reader's own scroll is told back.
  LaunchedEffect(page) {
    val index = (page - 1).coerceIn(0, pages.count - 1)
    if (list.firstVisibleItemIndex != index) list.scrollToItem(index)
  }
  LaunchedEffect(list) { snapshotFlow { list.firstVisibleItemIndex }.collect { onPage(it + 1) } }
  BoxWithConstraints(modifier.fillMaxSize()) {
    val width = with(LocalDensity.current) { maxWidth.roundToPx() }
    LazyColumn(Modifier.fillMaxSize(), state = list, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      items(pages.count) { index ->
        val bitmap by produceState<Bitmap?>(null, index, width) { value = runCatching { pages.draw(index, width) }.getOrNull() }
        Box(Modifier.fillMaxWidth().aspectRatio(pages.aspects[index]).background(WSTokens.Color.card.color)) {
          bitmap?.let { Image(it.asImageBitmap(), contentDescription = null, Modifier.fillMaxSize(), contentScale = ContentScale.FillWidth) }
        }
      }
    }
  }
}
