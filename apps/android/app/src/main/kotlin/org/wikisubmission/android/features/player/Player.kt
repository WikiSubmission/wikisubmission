package org.wikisubmission.android.features.player

import android.content.ComponentName
import android.content.Context
import androidx.core.net.toUri
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import kotlinx.coroutines.Job
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import org.wikisubmission.android.features.quran.VerseKey
import androidx.media3.common.Player as Engine

/**
 * One thing to play, as the iOS app's `Player.Item`: a verse of a recitation by its key ("2:255"),
 * its title and who recites it, the file, the album the lock screen names ("Sura 2") and the sura's
 * cover. `skipsWhenMissing` marks a verse of a recitation still being recorded, whose missing file
 * is a verse not recorded yet rather than a failure.
 */
data class PlayItem(
  val id: String,
  val title: String,
  val subtitle: String,
  val uri: String,
  val album: String? = null,
  val artwork: String? = null,
  val skipsWhenMissing: Boolean = false,
) {
  /** A verse of a recitation, by its key; null for anything else. */
  val verse: VerseKey? get() = VerseKey.parse(id)
}

/** What plays, for the controls: the list, the place in it, and whether it plays or waits. */
data class PlayState(
  val queue: List<PlayItem> = emptyList(),
  val index: Int = 0,
  val playing: Boolean = false,
  val loading: Boolean = false,
) {
  val current: PlayItem? get() = queue.getOrNull(index)
}

/**
 * The app's one player, as the iOS app's `Player`, on Media3's: a list played item after item,
 * then whatever `then` gives at its end (a recitation's next sura, or the same again), the system's
 * media controls held by `PlaybackService`. A recitation runs on without a gap: the sura after is
 * put in the list once its last verse starts, and the one finished is let go once the next begins,
 * so the list is always the sura that plays, as on iOS.
 */
class Player(private val context: Context) {
  /** Media3's own player, which `PlaybackService` hands the system. */
  val engine: ExoPlayer =
    ExoPlayer.Builder(context)
      .setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_SPEECH).build(), true)
      .setHandleAudioBecomingNoisy(true)
      .build()

  private val scope = MainScope()
  private val state = MutableStateFlow(PlayState())
  val now: StateFlow<PlayState> = state

  /** How far into the item, and how long it is, in seconds, kept four times a second while it plays. */
  private val time = MutableStateFlow(0.0 to 0.0)
  val clock: StateFlow<Pair<Double, Double>> = time

  /** A verse with no file yet, reached in front: the recitation pauses there and the screen says so. */
  private val missed = MutableSharedFlow<PlayItem>(extraBufferCapacity = 1)
  val unrecorded: SharedFlow<PlayItem> = missed

  /** Whether the app is in front, so a verse not recorded yet is said rather than passed over. */
  var inFront: () -> Boolean = { true }

  private var items: List<PlayItem> = emptyList()
  /** What follows the list's end; null where nothing does. */
  private var next: (() -> List<PlayItem>?)? = null
  /** Where the sura put after the list begins, once it has been: the list before it is let go there. */
  private var following: Int? = null
  /** Verses in a row passed over for having no file, out of sight, before the recitation stops. */
  private var misses = 0
  private var ticking: Job? = null
  private var waiting: Job? = null
  private var controller: ListenableFuture<MediaController>? = null

  init {
    engine.addListener(
      object : Engine.Listener {
        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) = moved()

        override fun onEvents(player: Engine, events: Engine.Events) = publish()

        override fun onPlaybackStateChanged(playbackState: Int) {
          if (playbackState == Engine.STATE_READY) misses = 0
          if (playbackState == Engine.STATE_ENDED) stop()
        }

        override fun onPlayerError(error: PlaybackException) = failed()
      },
    )
  }

  /** Plays `list` from `start`, each item after the one before, then whatever `then` gives. */
  fun play(list: List<PlayItem>, start: Int = 0, then: (() -> List<PlayItem>?)? = null) {
    if (list.isEmpty()) return
    connect()
    items = list
    next = then
    following = null
    misses = 0
    engine.setMediaItems(list.map(::media), start.coerceIn(list.indices), 0)
    engine.prepare()
    engine.play()
    moved()
  }

  fun toggle() = if (engine.playWhenReady) pause() else resume()

  /** Plays the item at `index` of the list from its start. */
  fun jump(index: Int) {
    if (index !in items.indices) return
    engine.seekTo(index, 0)
    resume()
  }

  fun pause() {
    engine.pause()
    publish()
  }

  fun resume() {
    if (items.isEmpty()) return
    // After a failure the player stands idle until it is prepared again.
    if (engine.playbackState == Engine.STATE_IDLE) engine.prepare()
    engine.play()
    publish()
  }

  /** Past three seconds in, the item again from its start; else the item before, or the start. */
  fun back() {
    val index = engine.currentMediaItemIndex
    if (engine.currentPosition > RESTART_AFTER_MS || index == 0) engine.seekTo(0) else engine.seekTo(index - 1, 0)
    resume()
  }

  /** The item after, or what follows the list; nothing after, the recitation ends. */
  fun forward() {
    extend()
    if (engine.hasNextMediaItem()) {
      engine.seekToNextMediaItem()
      resume()
    } else {
      stop()
    }
  }

  fun seek(seconds: Double) {
    engine.seekTo((seconds * 1000).toLong().coerceAtLeast(0))
    tick()
  }

  /** Ends what plays and lets the list go, the mini player with it. */
  fun stop() {
    engine.stop()
    engine.clearMediaItems()
    items = emptyList()
    next = null
    following = null
    state.value = PlayState()
    time.value = 0.0 to 0.0
  }

  /** The item that plays changed: the sura before let go once the next begins, the one after put in at the last verse. */
  private fun moved() {
    val begun = following
    if (begun != null && engine.currentMediaItemIndex >= begun) {
      engine.removeMediaItems(0, begun)
      items = items.drop(begun)
      following = null
    }
    if (engine.currentMediaItemIndex == items.lastIndex) extend()
    publish()
  }

  /** Puts what follows the list after it, once. */
  private fun extend() {
    if (following != null || engine.currentMediaItemIndex != items.lastIndex) return
    val more = next?.invoke()?.takeIf { it.isNotEmpty() } ?: return
    following = items.size
    items = items + more
    engine.addMediaItems(more.map(::media))
  }

  /**
   * A file that would not play. A verse not recorded yet is passed over out of sight, three in a
   * row at most, and in front pauses there and is said, as on iOS; anything else pauses.
   */
  private fun failed() {
    val item = items.getOrNull(engine.currentMediaItemIndex)
    if (item?.skipsWhenMissing == true && !inFront() && misses < MAX_MISSES && engine.hasNextMediaItem()) {
      misses++
      engine.seekToNextMediaItem()
      engine.prepare()
      engine.play()
      return
    }
    engine.pause()
    misses = 0
    if (item?.skipsWhenMissing == true) missed.tryEmit(item)
    publish()
  }

  private fun publish() {
    val playing = engine.playWhenReady && items.isNotEmpty()
    val buffering = playing && engine.playbackState == Engine.STATE_BUFFERING
    // The wait is shown only once it has lasted, so the moment between verses never flashes it.
    waiting?.cancel()
    if (buffering && !state.value.loading) {
      waiting = scope.launch {
        delay(WAIT_SHOWN_AFTER_MS)
        state.value = state.value.copy(loading = true)
      }
    }
    state.value = PlayState(items, engine.currentMediaItemIndex.coerceAtLeast(0), playing, buffering && state.value.loading)
    tick()
    if (playing && ticking?.isActive != true) {
      ticking = scope.launch {
        while (isActive) {
          tick()
          delay(TICK_MS)
        }
      }
    } else if (!playing) {
      ticking?.cancel()
    }
  }

  private fun tick() {
    val length = engine.duration.takeIf { it != C.TIME_UNSET }?.div(1000.0) ?: 0.0
    time.value = engine.currentPosition / 1000.0 to length
  }

  /**
   * Binds the media service, which shows the system's controls while something plays and keeps
   * the sound going with the app out of sight.
   */
  private fun connect() {
    if (controller != null) return
    controller = MediaController.Builder(context, SessionToken(context, ComponentName(context, PlaybackService::class.java))).buildAsync()
  }

  private fun media(item: PlayItem): MediaItem =
    MediaItem.Builder()
      .setMediaId(item.id)
      .setUri(item.uri)
      .setMediaMetadata(
        MediaMetadata.Builder()
          .setTitle(item.title)
          .setArtist(item.subtitle)
          .setAlbumTitle(item.album)
          .setArtworkUri(item.artwork?.toUri())
          .build(),
      )
      .build()

  private companion object {
    const val RESTART_AFTER_MS = 3_000L
    const val MAX_MISSES = 3
    const val TICK_MS = 250L
    const val WAIT_SHOWN_AFTER_MS = 400L
  }
}
