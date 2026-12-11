package org.wikisubmission.android.features.history

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import java.time.Duration
import java.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import org.wikisubmission.android.features.quran.VerseKey

/** Where a reading has got to, as a screen measures it (`Visit.reach`). */
data class Reach(val progress: Double? = null, val reached: String? = null)

/**
 * Counts reading as history counts it, as the iOS app's `VisitTracker` (docs/Features/history.md):
 * every look at a thing, left out only where it passed by. A screen showing one thing
 * (`ReadingVisit`) is open here while it stands, and a clock, running only while something is
 * open, adds a second of active time for each second the app is in front and the reader is with
 * it, within three minutes of their last touch or while its recitation plays. A visit begins once
 * its active time reaches its kind's few seconds, then is kept every 30 seconds of active time
 * after and as the screen goes or the app leaves the front. A verse looked at within a sura is a
 * visit of its own: at once where the reader acts on it (`noteVerse`), and once it has held the
 * place read for 10 seconds. Coming back to the same thing within 30 minutes carries the visit on.
 */
class VisitTracker(
  private val history: History,
  private val scope: CoroutineScope,
  private val now: () -> Instant = Instant::now,
) {
  private inner class Reading(
    val kind: HistoryKind,
    val ref: String,
    carried: Visit?,
    val reach: () -> Reach?,
    val listening: () -> Boolean,
    val focus: () -> String?,
  ) {
    var visit: Visit = carried ?: Visit.fresh(kind, ref, now())
    /** Active seconds, the visit's own carried on included. */
    var active: Double = carried?.seconds?.toDouble() ?: 0.0
    /** Whether the visit has begun, its threshold reached, so it is kept. */
    var begun = carried != null
    /** The active time when it was last kept. */
    var kept = active
    var focused: String? = null
    var held = 0.0
    val noted = mutableSetOf<String>()
  }

  private val readings = mutableMapOf<Any, Reading>()
  private var front = true
  private var touched = now()
  private var clock: Job? = null
  private var ticked = now()

  init {
    history.onRestart = ::restart
  }

  /** A screen showing `kind` and `ref` came, under its own token. */
  fun open(token: Any, kind: HistoryKind, ref: String, reach: () -> Reach?, listening: () -> Boolean, focus: () -> String?) {
    if (!kind.isValid(ref)) return
    close(token)
    touch()
    readings[token] = Reading(kind, ref, history.continuing(kind, ref), reach, listening, focus)
    startClock()
  }

  /** The screen went: what it read is kept, if it was a visit. */
  fun close(token: Any) {
    val reading = readings.remove(token) ?: return
    if (reading.begun) keep(reading)
    if (readings.isEmpty()) {
      clock?.cancel()
      clock = null
    }
  }

  /** The reader moved the page or pressed something on it. */
  fun touch() {
    touched = now()
  }

  /** A verse the reader landed on or acted on: a visit of it at once, however brief. */
  fun noteVerse(key: VerseKey) = note(HistoryKind.Verse, key.toString())

  /** A look at `kind` and `ref` kept now: the reading of it open here, else the recent visit, else a new one. */
  fun note(kind: HistoryKind, ref: String) {
    if (!kind.isValid(ref) || history.paused.value) return
    touch()
    readings.values.firstOrNull { it.kind == kind && it.ref == ref }?.let { reading ->
      reading.visit = reading.visit.copy(lastAt = now())
      reading.begun = true
      keep(reading)
      return
    }
    val visit = history.continuing(kind, ref) ?: Visit.fresh(kind, ref, now())
    history.record(visit.copy(lastAt = now()))
  }

  /** The app came to the front or left it; leaving keeps every visit as it stands. */
  fun scene(active: Boolean) {
    if (active == front) return
    front = active
    ticked = now()
    if (active) touch() else readings.values.filter { it.begun }.forEach(::keep)
  }

  /** History was forgotten or paused: what is open starts over as new visits. */
  fun restart() {
    for ((token, r) in readings.toMap()) readings[token] = Reading(r.kind, r.ref, null, r.reach, r.listening, r.focus)
  }

  private fun startClock() {
    if (clock != null) return
    ticked = now()
    clock =
      scope.launch {
        while (isActive) {
          delay(1000)
          tick()
        }
      }
  }

  private fun tick() {
    val at = now()
    // A second at a time, at most two: a clock held back adds nothing more.
    val step = (Duration.between(ticked, at).toMillis() / 1000.0).coerceIn(0.0, 2.0)
    ticked = at
    if (!front || history.paused.value) return
    for (reading in readings.values.toList()) {
      val listening = reading.listening()
      if (!listening && Duration.between(touched, at).seconds > IDLE) continue
      reading.active += step
      reading.visit = reading.visit.copy(lastAt = at, seconds = minOf(86_400, reading.active.toInt()), listened = reading.visit.listened || listening)
      reading.reach()?.let { reading.visit = reading.visit.reach(it.progress, it.reached) }
      // A verse that holds the place read is a look at it, once while this stands.
      val verse = reading.focus()
      if (verse != null) {
        if (verse == reading.focused) reading.held += step else {
          reading.focused = verse
          reading.held = step
        }
        if (reading.held >= DWELL && reading.noted.add(verse)) note(HistoryKind.Verse, verse)
      } else {
        reading.focused = null
        reading.held = 0.0
      }
      if (!reading.begun && reading.active >= reading.kind.threshold) {
        reading.begun = true
        keep(reading)
      } else if (reading.begun && reading.active - reading.kept >= EVERY) {
        keep(reading)
      }
    }
  }

  private fun keep(reading: Reading) {
    reading.kept = reading.active
    history.record(reading.visit)
  }

  companion object {
    /** Seconds after the last touch the reader still counts as reading. */
    const val IDLE = 3L * 60
    /** Active seconds between one keeping of a visit and the next. */
    const val EVERY = 30.0
    /** Seconds a verse holds the place read before it is a visit of its own. */
    const val DWELL = 10.0
  }
}

/** The app's tracker, which every screen that reads one thing counts itself through. */
val LocalVisits = staticCompositionLocalOf<VisitTracker?> { null }

/**
 * Counts this screen as reading `kind` and `ref` while it stands: `reach` says how far the reader
 * has got, `listening` whether its recitation plays, and `focus` the verse being read (a sura's).
 * The same screen turned to another thing is another reading.
 */
@Composable
fun ReadingVisit(
  kind: HistoryKind,
  ref: String,
  reach: () -> Reach? = { null },
  listening: () -> Boolean = { false },
  focus: () -> String? = { null },
) {
  val tracker = LocalVisits.current ?: return
  val reaching by rememberUpdatedState(reach)
  val playing by rememberUpdatedState(listening)
  val reading by rememberUpdatedState(focus)
  DisposableEffect(tracker, kind, ref) {
    val token = Any()
    tracker.open(token, kind, ref, { reaching() }, { playing() }, { reading() })
    onDispose { tracker.close(token) }
  }
}

/** Any touch within, a scroll among them, says the reader is still with the page. */
fun Modifier.countsReading(tracker: VisitTracker?): Modifier =
  if (tracker == null) this
  else
    pointerInput(tracker) {
      awaitPointerEventScope {
        while (true) {
          awaitPointerEvent(PointerEventPass.Initial)
          tracker.touch()
        }
      }
    }
