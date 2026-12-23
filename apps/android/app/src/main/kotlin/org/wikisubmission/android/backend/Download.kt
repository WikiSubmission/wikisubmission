package org.wikisubmission.android.backend

import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Environment

/**
 * A file saved to Downloads by the system, which shows its progress in the notification shade, under
 * `name` or the name its address ends in. Where the system will not take it, the browser is handed
 * its address, so a press always does something.
 */
fun Context.download(url: String, title: String, name: String? = null) {
  val address = Uri.parse(url)
  val saved = runCatching {
    val request = DownloadManager.Request(address)
      .setTitle(title)
      .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
      .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name ?: address.lastPathSegment ?: title)
    (getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(request)
  }
  if (saved.isFailure) runCatching { startActivity(Intent(Intent.ACTION_VIEW, address).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
}
