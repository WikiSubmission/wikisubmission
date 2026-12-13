package org.wikisubmission.android.features.practices

import org.wikisubmission.android.design.drawnPicture
import org.wikisubmission.android.design.Drawing
import androidx.glance.layout.ContentScale
import android.content.res.Configuration
import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.text.format.DateFormat
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.ColorFilter
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.LocalSize
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.LinearProgressIndicator
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.appWidgetBackground
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.provideContent
import androidx.glance.appwidget.updateAll
import androidx.glance.background
import androidx.glance.color.ColorProvider
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxHeight
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import java.time.Duration
import java.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.app.MainActivity
import org.wikisubmission.android.app.WikiSubmissionApp
import org.wikisubmission.tokens.TextRole
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens

/**
 * The kept city's prayers on the Home screen, as the iOS app's `PrayerTimesWidget`: where the day
 * stands, as Practices' head says it, with the bar from the present prayer's time to the next, and
 * at the medium size the day's six times beside it. Worked out here from the city the app keeps,
 * offline, by Practices' own `PrayerDay`, so the two agree to the minute. A tap opens Practices.
 * Android phones keep no widget on the lock screen, so iOS's three Lock Screen sizes have none here.
 */
class PrayerWidget : GlanceAppWidget() {
  override val sizeMode = SizeMode.Responsive(setOf(SMALL, MEDIUM))

  override suspend fun provideGlance(context: Context, id: GlanceId) {
    val app = context.applicationContext as WikiSubmissionApp
    Clock.twelveHour = !DateFormat.is24HourFormat(context)
    provideContent {
      val place by app.city.place.collectAsState()
      val midpoint by app.city.midpoint.collectAsState()
      // Told again at each minute while the widget is drawn; between, the receiver's tick wakes it.
      var now by remember { mutableStateOf(Instant.now()) }
      LaunchedEffect(Unit) {
        while (true) {
          delay(MINUTE - System.currentTimeMillis() % MINUTE)
          now = Instant.now()
        }
      }
      Content(place, midpoint, now)
    }
  }

  companion object {
    /** Two cells square, and four by two, as Android's launchers size a widget. */
    private val SMALL = DpSize(110.dp, 110.dp) // tokens-allow: a launcher's two cells
    // Four cells, the width of iOS's medium; at three the small layout widens, as no iOS size sits there.
    private val MEDIUM = DpSize(300.dp, 110.dp) // tokens-allow: a launcher's four cells by two

    private const val MINUTE = 60_000L
    const val TICK = "org.wikisubmission.android.PRAYER_WIDGET_TICK"

    /** What a tap opens: Practices, through the app's own link handling, as the iOS widget's. */
    private const val PRACTICES = "https://wikisubmission.org/practices"

    /** Draws every Prayer times widget again, as the city or the afternoon's method changes. */
    suspend fun refresh(context: Context) = PrayerWidget().updateAll(context)

    /** Whether a Prayer times widget is on a Home screen. */
    fun installed(context: Context): Boolean =
      AppWidgetManager.getInstance(context).getAppWidgetIds(ComponentName(context, PrayerWidgetReceiver::class.java)).isNotEmpty()

    /**
     * The next minute's tick, so how long is left reads "2h 5m" as it falls, as the app says it. Not
     * a wake-up: while the phone sleeps no one looks, and the tick comes as it wakes.
     */
    fun schedule(context: Context) {
      val next = (System.currentTimeMillis() / MINUTE + 1) * MINUTE
      context.getSystemService(AlarmManager::class.java)?.set(AlarmManager.RTC, next, tick(context))
    }

    fun cancel(context: Context) {
      context.getSystemService(AlarmManager::class.java)?.cancel(tick(context))
    }

    private fun tick(context: Context): PendingIntent =
      PendingIntent.getBroadcast(
        context,
        0,
        Intent(context, PrayerWidgetReceiver::class.java).setAction(TICK),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
      )

    private val dawns = mutableMapOf<Boolean, android.graphics.Bitmap?>()

    /** Practices' dawn in the amber, drawn once for each appearance at a medium widget's shape. */
    fun dawn(light: Boolean): android.graphics.Bitmap? =
      synchronized(dawns) {
        dawns.getOrPut(light) { drawnPicture(Drawing.Dawn, 640, 200, light, WSTokens.Color.tileAmber, prominence = 1.5f) } // tokens-allow: the picture's pixels, cropped to the widget
      }

    fun opening(context: Context): Intent = Intent(Intent.ACTION_VIEW, Uri.parse(PRACTICES), context, MainActivity::class.java)
  }
}

/** The widget's way in from the launcher, and its minute's tick. */
class PrayerWidgetReceiver : GlanceAppWidgetReceiver() {
  override val glanceAppWidget: GlanceAppWidget = PrayerWidget()

  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    super.onUpdate(context, appWidgetManager, appWidgetIds)
    PrayerWidget.schedule(context)
  }

  override fun onEnabled(context: Context) {
    super.onEnabled(context)
    PrayerWidget.schedule(context)
  }

  override fun onDisabled(context: Context) {
    super.onDisabled(context)
    PrayerWidget.cancel(context)
  }

  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != PrayerWidget.TICK) return super.onReceive(context, intent)
    val pending = goAsync()
    CoroutineScope(Dispatchers.Default).launch {
      try {
        // The last widget taken off stops the ticks.
        if (PrayerWidget.installed(context)) {
          glanceAppWidget.updateAll(context)
          PrayerWidget.schedule(context)
        }
      } finally {
        pending.finish()
      }
    }
  }
}

/** The dawn's band at the top of a medium widget. */
private val DAWN_BAND = 120.dp // tokens-allow: the band above a medium widget's lines

private fun ink(tone: Tone) = ColorProvider(day = tone.light, night = tone.dark)

private fun style(role: TextRole, tone: Tone, bold: Boolean = false) =
  TextStyle(
    color = ink(tone),
    fontSize = role.size.sp,
    fontWeight = if (bold || role.weight.weight >= 600) FontWeight.Bold else if (role.weight.weight >= 500) FontWeight.Medium else FontWeight.Normal,
  )

/**
 * One moment drawn for its size, on the panel (the page's white in light, the band's tone in
 * dark, as the iOS widget stands), or a line asking for a city while none is kept.
 */
@Composable
private fun Content(place: PracticePlace?, midpoint: Boolean, now: Instant) {
  val context = LocalContext.current
  val medium = LocalSize.current.width >= 300.dp // tokens-allow: the medium size's width
  val day = place?.let { PrayerDay.of(it, now, midpoint) }
  val next = day?.next
  val light = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK != Configuration.UI_MODE_NIGHT_YES
  // The medium stands taller than iOS's, so Practices' dawn takes the room above its lines, as the
  // page types its head over the dawn.
  val dawn = if (medium && day != null && next != null) PrayerWidget.dawn(light) else null
  Box(
    GlanceModifier.fillMaxSize()
      .appWidgetBackground()
      .background(ink(WSTokens.Color.panel))
      .cornerRadius(android.R.dimen.system_app_widget_background_radius)
      .clickable(actionStartActivity(PrayerWidget.opening(context))),
  ) {
    // A band across the top, as wide as Practices' own, fading out above the lines.
    if (dawn != null) Image(ImageProvider(dawn), null, GlanceModifier.fillMaxWidth().height(DAWN_BAND), contentScale = ContentScale.Crop)
    Box(GlanceModifier.fillMaxSize().padding(WSTokens.Space.md), contentAlignment = if (dawn != null) Alignment.BottomStart else Alignment.TopStart) {
    when {
      place == null -> Absent(context.getString(R.string.pw_choose_city))
      day == null || next == null -> Absent(context.getString(R.string.pr_cannot, place.label))
      medium ->
        Row(GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) {
          // Each half at its own height, as close as iOS's shorter medium sets them, at the foot.
          Standing(day, day.upcoming ?: next, now, place, GlanceModifier.defaultWeight(), compact = true)
          Spacer(GlanceModifier.width(WSTokens.Space.md))
          // Even halves, as iOS sets them.
          Times(day, now, GlanceModifier.defaultWeight())
        }
      // The head's line and bar run to sunrise while it is dawn (`upcoming`).
      else -> Standing(day, day.upcoming ?: next, now, place, GlanceModifier)
    }
    }
  }
}

/**
 * Where the day stands, as Practices' head says it: the city at the top with its glyph; "It's
 * noon." in the first ink over "Afternoon in 2h 5m." in the second; and the head's bar from the
 * present prayer's time to the next one's, with both times at its ends.
 */
@Composable
private fun Standing(day: PrayerDay, next: PrayerMoment, now: Instant, place: PracticePlace, modifier: GlanceModifier, compact: Boolean = false) {
  val context = LocalContext.current
  val (lead, rest) = standingWords(context.resources, day, next, now)
  val caption = style(WSTokens.Role.caption, WSTokens.Color.ink3)
  Column(if (compact) modifier else modifier.fillMaxHeight()) {
    // The small size spreads over its square, as iOS's does; the medium keeps to its own height.
    val gap = if (compact) GlanceModifier.height(WSTokens.Space.sm) else GlanceModifier.defaultWeight()
    Row(verticalAlignment = Alignment.CenterVertically) {
      Image(ImageProvider(R.drawable.location_glyph), null, GlanceModifier.size(WSTokens.Icon.sm), colorFilter = ColorFilter.tint(ink(WSTokens.Color.ink3)))
      Spacer(GlanceModifier.width(WSTokens.Space.xs))
      Text(place.city, style = caption, maxLines = 1)
    }
    Spacer(gap)
    Text(lead, style = style(WSTokens.Role.heading, WSTokens.Color.ink1), maxLines = 2)
    Text(rest, style = style(WSTokens.Role.heading, WSTokens.Color.ink2), maxLines = 2)
    Spacer(gap)
    day.current?.let { current ->
      val whole = maxOf(1L, Duration.between(current.at, next.at).toMillis())
      val run = (Duration.between(current.at, now).toMillis().toFloat() / whole).coerceIn(0f, 1f)
      LinearProgressIndicator(run, GlanceModifier.fillMaxWidth().height(WSTokens.Space.xs), color = ink(WSTokens.Color.accent), backgroundColor = ink(WSTokens.Color.fill2))
      Spacer(GlanceModifier.height(WSTokens.Space.xs))
      Row(GlanceModifier.fillMaxWidth()) {
        Text(Clock.time(current.at, day.zone), style = caption, maxLines = 1)
        Spacer(GlanceModifier.defaultWeight())
        Text(Clock.time(next.at, day.zone), style = caption, maxLines = 1)
      }
    }
  }
}

/**
 * Today's six times from Dawn to Night as the day card lists them: passed in the third ink, and
 * the one whose time it is washed, as the day card washes it.
 */
@Composable
private fun Times(day: PrayerDay, now: Instant, modifier: GlanceModifier) {
  val context = LocalContext.current
  Column(modifier) {
    PrayerEvent.entries.forEach { event ->
      val at = day.times[event]
      // Each row is today's: the present one is marked only when it is today's time for the row.
      val live = day.current?.let { it.event == event && it.at == at } ?: false
      val passed = !live && at != null && at.isBefore(now)
      val words = style(WSTokens.Role.subhead, if (passed) WSTokens.Color.ink3 else WSTokens.Color.ink1)
      Row(
        GlanceModifier.fillMaxWidth()
          .then(if (live) GlanceModifier.background(ink(WSTokens.Color.accentWash)).cornerRadius(WSTokens.Radius.control) else GlanceModifier)
          .padding(horizontal = WSTokens.Space.xs, vertical = 1.dp), // tokens-allow: iOS's row inset
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Text(context.getString(event.label), style = words, maxLines = 1)
        Spacer(GlanceModifier.defaultWeight())
        Text(at?.let { Clock.time(it, day.zone) }.orEmpty(), style = words, maxLines = 1)
      }
    }
  }
}

/** No city kept yet, or none whose day can be worked out: one quiet line, as the app's empty states say it. */
@Composable
private fun Absent(words: String) {
  Column(GlanceModifier.fillMaxSize()) {
    Image(ImageProvider(R.drawable.place_glyph), null, GlanceModifier.size(WSTokens.Icon.lg), colorFilter = ColorFilter.tint(ink(WSTokens.Color.ink3)))
    Spacer(GlanceModifier.defaultWeight())
    Text(words, style = style(WSTokens.Role.subhead, WSTokens.Color.ink2))
  }
}

/**
 * The way to the Prayer times widget, as the iOS app's `PrayerWidgetTip`, at the foot of Practices
 * for the kept city while no Prayer times widget is on a Home screen: looked for again as the app
 * comes back to the front, so it goes when one is added and comes back when the last is removed.
 * Closing it puts it away for good. Headed as the day card is, a bulb and Tip with the close at the
 * trailing end; then its title and the steps, and the widget's glyph as a module's figure. Where
 * the launcher takes a widget from an app, as Android's own way, Add puts one on the Home screen.
 */
@androidx.compose.runtime.Composable
fun PrayerWidgetTip() {
  val context = androidx.compose.ui.platform.LocalContext.current
  val city = LocalCity.current
  val closed by city.widgetTipClosed.collectAsState()
  var installed by remember { mutableStateOf(PrayerWidget.installed(context)) }
  androidx.lifecycle.compose.LifecycleResumeEffect(Unit) {
    installed = PrayerWidget.installed(context)
    onPauseOrDispose {}
  }
  if (closed || installed) return
  val manager = AppWidgetManager.getInstance(context)
  val pins = manager.isRequestPinAppWidgetSupported
  TipCard(
    pins = pins,
    add = { manager.requestPinAppWidget(ComponentName(context, PrayerWidgetReceiver::class.java), null, null) },
    close = city::closeWidgetTip,
  )
}
