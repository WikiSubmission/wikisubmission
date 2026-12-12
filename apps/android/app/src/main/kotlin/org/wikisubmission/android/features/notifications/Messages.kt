package org.wikisubmission.android.features.notifications

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.wikisubmission.android.R
import org.wikisubmission.android.app.MainActivity
import org.wikisubmission.android.app.WikiSubmissionApp
import androidx.compose.ui.graphics.toArgb
import org.wikisubmission.tokens.WSTokens

/**
 * The channels Android sorts notifications by, one a group, as the iOS app threads them: the
 * person turns each on or off in the system's settings too. Prayers and fasts come at once and
 * sound; the rest come as the system's default.
 */
object Channels {
  fun make(context: Context) {
    val manager = context.getSystemService(NotificationManager::class.java) ?: return
    for (group in NotifyGroup.entries) {
      val urgent = group.needsCity
      val channel = NotificationChannel(group.id, context.getString(group.title), if (urgent) NotificationManager.IMPORTANCE_HIGH else NotificationManager.IMPORTANCE_DEFAULT)
      channel.description = context.getString(group.detail)
      manager.createNotificationChannel(channel)
    }
  }
}

/** A notification as the worker sends it (`fcmData` in the notify worker): data alone, drawn here. */
data class Message(val key: String, val title: String, val body: String, val stream: String, val group: String, val path: String?, val action: String?) {
  companion object {
    fun of(data: Map<String, String>): Message? {
      val title = data["title"]?.takeIf { it.isNotBlank() } ?: return null
      return Message(
        key = data["key"] ?: title,
        title = title,
        body = data["body"].orEmpty(),
        stream = data["stream"].orEmpty(),
        group = data["group"]?.takeIf { g -> NotifyGroup.entries.any { it.id == g } } ?: NotifyGroup.Announcements.id,
        path = data["path"]?.takeIf { it.isNotBlank() },
        action = data["action"]?.takeIf { it.isNotBlank() },
      )
    }
  }
}

/**
 * FCM's way in: a new token goes to the device's record, and a message is shown as it would be
 * with the app closed, on its group's channel, a tap opening its path (`MainActivity`).
 */
class MessagingService : FirebaseMessagingService() {
  override fun onNewToken(token: String) {
    (application as WikiSubmissionApp).notifications.received(token)
  }

  override fun onMessageReceived(message: RemoteMessage) {
    val shown = Message.of(message.data) ?: return
    val open =
      Intent(this, MainActivity::class.java)
        .setAction(OPEN)
        .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        .putExtra(PATH, shown.path)
        .putExtra(STREAM, shown.stream)
        .putExtra(TITLE, shown.title)
        .putExtra(BODY, shown.body)
        .putExtra(ACTION, shown.action)
    val tap = PendingIntent.getActivity(this, shown.key.hashCode(), open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    val notification =
      NotificationCompat.Builder(this, shown.group)
        .setSmallIcon(R.drawable.bell_glyph)
        .setColor(WSTokens.Color.accent.light.toArgb())
        .setContentTitle(shown.title)
        .setContentText(shown.body)
        .setStyle(NotificationCompat.BigTextStyle().bigText(shown.body))
        .setAutoCancel(true)
        .setContentIntent(tap)
        .setGroup(shown.group)
        .build()
    // Allowed when the system lets the app notify; otherwise nothing is shown.
    runCatching { NotificationManagerCompat.from(this).notify(shown.key, 0, notification) }
  }

  companion object {
    /** The action a tapped notification opens the app with, and the path it carries. */
    const val OPEN = "org.wikisubmission.notification"
    const val PATH = "path"
    const val STREAM = "stream"
    const val TITLE = "title"
    const val BODY = "body"
    const val ACTION = "action"
  }
}
