package org.wikisubmission.android.backend

import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Environment
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

/**
 * A file saved to Downloads by the system, which shows its progress in the notification shade, under
 * `name` or the name its address ends in. Where the system will not take it, the browser is handed
 * its address, so a press always does something. `bearer` is what the request carries to a site
 * that reads the file as whoever asks (`fileBearer`).
 */
fun Context.download(url: String, title: String, name: String? = null, bearer: String? = null) {
  val address = Uri.parse(url)
  val saved = runCatching {
    val request = DownloadManager.Request(address)
      .apply { if (bearer != null) addRequestHeader("Authorization", bearer) }
      .setTitle(title)
      .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
      .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name ?: address.lastPathSegment ?: title)
    (getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(request)
  }
  if (saved.isFailure) runCatching { startActivity(Intent(Intent.ACTION_VIEW, address).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
}

/**
 * What a request for a file carries to the site that keeps it, as the iOS app's
 * `FileFetch.signed`: the site reads the work as whoever asks, so staff open a work kept from
 * readers only as themselves. Signed out, or for an address elsewhere, it carries nothing.
 */
fun fileBearer(url: String, site: String, token: String?): String? {
  val host = url.toHttpUrlOrNull()?.host ?: return null
  return token?.takeIf { it.isNotEmpty() && host == site.toHttpUrlOrNull()?.host }?.let { "Bearer $it" }
}
