package org.wikisubmission.android.debug

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import org.wikisubmission.android.app.WikiSubmissionApp

/**
 * A debug build's way to ask the worker for a test notification without an account, which the
 * site's test needs. Release builds hold no such receiver.
 *
 *   adb shell am broadcast -a org.wikisubmission.debug.TEST_NOTIFICATION --es stream verse \
 *     -n org.wikisubmission.app/org.wikisubmission.android.debug.NotificationTest
 *
 * The answer is in logcat under the tag `ws-notify-test`.
 */
class NotificationTest : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val app = context.applicationContext as WikiSubmissionApp
    val stream = intent.getStringExtra("stream") ?: "verse"
    val done = goAsync()
    CoroutineScope(Dispatchers.IO).launch {
      try {
        val failure = app.notifications.requestTest(stream)
        if (failure == null) Log.i(TAG, "asked for a $stream test") else Log.w(TAG, "refused: $failure")
      } finally {
        done.finish()
      }
    }
  }

  private companion object {
    const val TAG = "ws-notify-test"
  }
}
