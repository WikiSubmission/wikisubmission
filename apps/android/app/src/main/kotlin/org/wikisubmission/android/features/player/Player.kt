package org.wikisubmission.android.features.player

import android.view.TextureView
import android.content.ComponentName
import android.content.Context
import androidx.core.net.toUri
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.common.VideoSize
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
 * is a verse not recorded yet rather than a failure. `video` marks a Library video, whose picture
 * Now Playing shows (`VideoStage`).
 */
data class PlayItem(
  val id: String,
  val title: String,
  val subtitle: String,
  val uri: String,
  val album: String? = null,
  val artwork: String? = null,
  val skipsWhenMissing: Boolean = false,
  val video: Boolean = false,
) {
  /** A verse of a recitation, by its key; null for anything else. */
  val verse: VerseKey? get() = VerseKey.parse(id)
}

/** Music's repeat, as the iOS app's `Player.Repeat`: off, the list round again, or the one track. */
enum class Repeat { Off, All, One }

/**
 * What plays, for the controls: the list, the place in it, whether it plays or waits, and music's
 * shuffle and repeat.
 */
data class PlayState(
  val queue: List<PlayItem> = emptyList(),
  val index: Int = 0,
  val playing: Boolean = false,
  val loading: Boolean = false,
  val shuffle: Boolean = false,
  val repeats: Repeat = Repeat.Off,
) {
  val current: PlayItem? get() = queue.getOrNull(index)

  /** The items after the one playing, as the list holds them. */
  val upcoming: List<PlayItem> get() = if (index + 1 < queue.size) queue.drop(index + 1) else emptyList()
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

  /** A video's width for its height, once it says; null for sound alone. */
  private val shape = MutableStateFlow<Float?>(null)
  val videoAspect: StateFlow<Float?> = shape

  /**
   * The views a video's picture may be drawn in, the last shown on top: Now Playing's stage, full
   * screen over it, picture in picture over both. The engine draws in the top one, and a view let
   * go hands the picture back to the one beneath it.
   */
  private val pictures = mutableListOf<TextureView>()

  /** Draws the picture in `view`, over any shown before it. */
  fun show(view: TextureView) {
    if (pictures.lastOrNull() === view) return
    pictures.remove(view)
    pictures.add(view)
    engine.setVideoTextureView(view)
  }

  /** Lets `view` go, the picture back in the view beneath it, if any. */
  fun hide(view: TextureView) {
    val top = pictures.lastOrNull() === view
    pictures.remove(view)
    if (!top) return
    val under = pictures.lastOrNull()
    if (under != null) engine.setVideoTextureView(under) else engine.clearVideoTextureView(view)
  }

  /** Whether the app is in front, so a verse not recorded yet is said rather than passed over. */
  var inFront: () -> Boolean = { true }
  var onListening: () -> Unit = {}

  private var items: List<PlayItem> = emptyList()
  /** The list in its own order, which shuffle off brings back. */
  private var base: List<PlayItem> = emptyList()
  private var shuffle = false
  private var repeats = Repeat.Off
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

        override fun onIsPlayingChanged(isPlaying: Boolean) {
          if (isPlaying) onListening()
        }

        override fun onEvents(player: Engine, events: Engine.Events) = publish()

        override fun onPlaybackStateChanged(playbackState: Int) {
          if (playbackState == Engine.STATE_READY) misses = 0
          // Music ends where it is, paused at the last track, as on iOS; a recitation lets go.
          if (playbackState == Engine.STATE_ENDED) if (next == null && items.firstOrNull()?.verse == null) ended() else stop()
        }

        override fun onPlayerError(error: PlaybackException) = failed()

        override fun onVideoSizeChanged(videoSize: VideoSize) {
          shape.value = if (videoSize.width > 0 && videoSize.height > 0) videoSize.width * videoSize.pixelWidthHeightRatio / videoSize.height else null
        }
      },
    )
  }

  /**
   * Plays `list` from `start`, each item after the one before, then whatever `then` gives.
   * `shuffle` sets shuffle for the list (a recitation never shuffles); null keeps it as it is.
   */
  fun play(list: List<PlayItem>, start: Int = 0, shuffle: Boolean? = null, then: (() -> List<PlayItem>?)? = null) {
    if (list.isEmpty()) return
    connect()
    val from = start.coerceIn(list.indices)
    shuffle?.let { this.shuffle = it }
    // The song playing, chosen again, goes back to its start in the file it has, with the list it was
    // chosen from now around it, as on iOS.
    val playing = items.getOrNull(engine.currentMediaItemIndex)
    if (then == null && next == null && playing?.id == list[from].id && engine.playbackState != Engine.STATE_IDLE) {
      base = list
      arrange(if (this.shuffle) shuffled(list, playing) else list, playing)
      engine.seekTo(0)
      return resume()
    }
    if (then != null) this.shuffle = false
    base = list
    val order = if (this.shuffle) shuffled(list, list[from]) else list
    items = order
    next = then
    following = null
    misses = 0
    applyRepeat()
    engine.setMediaItems(order.map(::media), if (this.shuffle) 0 else from, 0)
    engine.prepare()
    engine.play()
    moved()
  }

  fun toggle() = if (engine.playWhenReady) pause() else resume()

  /** Shuffle on puts the rest of the list in an order of chance; off brings its own order back. What plays plays on. */
  fun setShuffle(on: Boolean) {
    shuffle = on
    val playing = items.getOrNull(engine.currentMediaItemIndex) ?: return publish()
    if (next != null) return publish()
    arrange(if (on) shuffled(base, playing) else base, playing)
  }

  /** Off, the list, the one track, round again. */
  fun cycleRepeat() {
    repeats = when (repeats) {
      Repeat.Off -> Repeat.All
      Repeat.All -> Repeat.One
      Repeat.One -> Repeat.Off
    }
    applyRepeat()
    publish()
  }

  /**
   * Sets a track to play after the one playing, as Music's Play Next does, taking it from wherever
   * it stood. With nothing playing, or a recitation, which runs on to its next sura, it plays now.
   */
  fun playNext(item: PlayItem) {
    val playing = items.getOrNull(engine.currentMediaItemIndex)
    if (playing == null || next != null || playing.verse != null) return play(listOf(item))
    if (playing.id == item.id) return
    val order = items.filterNot { it.id == item.id }.toMutableList()
    order.add(order.indexOfFirst { it.id == playing.id } + 1, item)
    val own = base.filterNot { it.id == item.id }.toMutableList()
    own.add((own.indexOfFirst { it.id == playing.id } + 1).coerceIn(0, own.size), item)
    base = own
    arrange(order, playing)
  }

  /** The list in a new order around the item playing, which plays on without a break. */
  private fun arrange(order: List<PlayItem>, playing: PlayItem) {
    val at = engine.currentMediaItemIndex
    if (at + 1 < engine.mediaItemCount) engine.removeMediaItems(at + 1, engine.mediaItemCount)
    if (at > 0) engine.removeMediaItems(0, at)
    val there = order.indexOfFirst { it.id == playing.id }.coerceAtLeast(0)
    engine.addMediaItems(0, order.take(there).map(::media))
    engine.addMediaItems(order.drop(there + 1).map(::media))
    items = order
    publish()
  }

  /** Music's repeat in the engine's terms; a recitation's own repeat is its next sura. */
  private fun applyRepeat() {
    engine.repeatMode =
      if (next != null) {
        Engine.REPEAT_MODE_OFF
      } else {
        when (repeats) {
          Repeat.Off -> Engine.REPEAT_MODE_OFF
          Repeat.All -> Engine.REPEAT_MODE_ALL
          Repeat.One -> Engine.REPEAT_MODE_ONE
        }
      }
  }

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

  private fun ended() {
    engine.pause()
    engine.seekTo(engine.currentMediaItemIndex, 0)
    publish()
  }

  /** Ends what plays and lets the list go, the mini player with it. */
  fun stop() {
    engine.stop()
    engine.clearMediaItems()
    items = emptyList()
    base = emptyList()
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
    state.value = PlayState(items, engine.currentMediaItemIndex.coerceAtLeast(0), playing, buffering && state.value.loading, shuffle, repeats)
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

  /** A list in a new order of chance, the item playing first. */
  private fun shuffled(list: List<PlayItem>, first: PlayItem): List<PlayItem> = listOf(first) + list.filterNot { it.id == first.id }.shuffled()

  companion object {
    private const val RESTART_AFTER_MS = 3_000L
    private const val MAX_MISSES = 3

    /** How often the place in what plays is read from the engine. */
    const val TICK_MS = 250L
    private const val WAIT_SHOWN_AFTER_MS = 400L
  }
}
