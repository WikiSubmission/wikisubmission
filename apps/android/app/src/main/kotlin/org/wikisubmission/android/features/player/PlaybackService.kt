package org.wikisubmission.android.features.player

import android.app.PendingIntent
import android.content.Intent
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import org.wikisubmission.android.app.MainActivity
import org.wikisubmission.android.app.WikiSubmissionApp

/**
 * The app's player held out to the system, as the iOS app's Now Playing center: the lock screen,
 * the notification and a headset's buttons play, pause and step it, and the sound goes on with the
 * app out of sight. The player is the app's (`WikiSubmissionApp.player`), so the session only
 * lends it, and a tap on the controls opens the app.
 */
class PlaybackService : MediaSessionService() {
  private var session: MediaSession? = null

  override fun onCreate() {
    super.onCreate()
    val player = (application as WikiSubmissionApp).player
    val open =
      PendingIntent.getActivity(
        this,
        0,
        Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
      )
    session = MediaSession.Builder(this, player.engine).setSessionActivity(open).build()
  }

  override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? = session

  /** The app swiped away with nothing playing ends the service; a recitation that plays goes on. */
  override fun onTaskRemoved(rootIntent: Intent?) {
    val player = session?.player
    if (player == null || !player.playWhenReady || player.mediaItemCount == 0) stopSelf()
  }

  override fun onDestroy() {
    // The session goes, the player stays: it is the app's.
    session?.release()
    session = null
    super.onDestroy()
  }
}
