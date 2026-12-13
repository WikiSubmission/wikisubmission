package org.wikisubmission.android.features.practices

import androidx.compose.ui.platform.LocalConfiguration
import android.content.res.Resources
import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringArrayResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.Period
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale
import org.wikisubmission.android.R
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/** `PRAYER_LABELS` in the shared contract, as the iOS app names each moment. */
@get:StringRes
val PrayerEvent.label: Int
  get() =
    when (this) {
      PrayerEvent.Dawn -> R.string.pr_dawn
      PrayerEvent.Sunrise -> R.string.pr_sunrise
      PrayerEvent.Noon -> R.string.pr_noon
      PrayerEvent.Afternoon -> R.string.pr_afternoon
      PrayerEvent.Sunset -> R.string.pr_sunset
      PrayerEvent.Night -> R.string.pr_night
    }

/** Each moment's glyph, as the iOS app's symbols mark them. */
@get:DrawableRes
val PrayerEvent.glyph: Int
  get() =
    when (this) {
      PrayerEvent.Dawn, PrayerEvent.Sunrise -> R.drawable.dawn_glyph
      PrayerEvent.Noon -> R.drawable.noon_glyph
      PrayerEvent.Afternoon -> R.drawable.afternoon_glyph
      PrayerEvent.Sunset -> R.drawable.sunset_glyph
      PrayerEvent.Night -> R.drawable.night_glyph
    }

/** A time on a zone's clock, or Unavailable where there is none. */
@Composable
fun timeOf(at: Instant?, zone: ZoneId): String = at?.let { Clock.time(it, zone) } ?: stringResource(R.string.pr_unavailable)

/**
 * Where the day stands and what comes next, as Practices' head and the iOS app's `standing` say it:
 * "It's noon." (or "The sun is up." between sunrise and noon), then "Afternoon in 2h 5m.".
 */
@Composable
fun standingOf(day: PrayerDay, next: PrayerMoment, now: Instant): Pair<String, String> {
  // Read so the words follow a change of the phone's language, as `stringResource` does.
  LocalConfiguration.current
  return standingWords(LocalContext.current.resources, day, next, now)
}

/** The same words outside a screen, for the Prayer times widget (`PrayerWidget`). */
fun standingWords(resources: Resources, day: PrayerDay, next: PrayerMoment, now: Instant): Pair<String, String> {
  val current = day.current
  val lead =
    if (current != null && current.event.isPrayer) resources.getString(R.string.pr_its, resources.getString(current.event.label).lowercase(Locale.getDefault()))
    else resources.getString(R.string.pr_sun_up)
  return lead to resources.getString(R.string.pr_next_in, resources.getString(next.event.label), Clock.span(Duration.between(now, next.at)))
}

/** The eight points of the compass in words: "East" for 98 degrees. */
@Composable
fun pointName(degrees: Double): String = stringArrayResource(R.array.pr_points)[Qibla.point(degrees)]

/** "98° East", as the card, a place's row and the compass say it. */
@Composable
fun directionWords(degrees: Double): String = stringResource(R.string.pr_direction_words, degrees.toInt(), pointName(degrees))

/** "Wednesday, February 18", with its year where asked, or shorter. */
fun dayLabel(day: LocalDate, year: Boolean = false, short: Boolean = false, locale: Locale = Locale.getDefault()): String {
  val pattern = if (short) "EEE, MMM d" else "EEEE, MMMM d"
  return day.format(DateTimeFormatter.ofPattern(if (year) "$pattern, yyyy" else pattern, locale))
}

/**
 * How long from one day to a later one as a person says it, as the iOS app's `CalendarDay.span`:
 * "12 days" within a month, else "3 months, 8 days" or "1 month", counted by the calendar's months.
 */
@Composable
fun daySpan(from: LocalDate, to: LocalDate): String {
  val days = java.time.temporal.ChronoUnit.DAYS.between(from, to).toInt()
  if (days <= 31) return pluralStringResource(R.plurals.pr_days, days, days)
  val period = Period.between(from, to)
  val months = period.years * 12 + period.months
  val monthWords = pluralStringResource(R.plurals.pr_months, months, months)
  if (period.days == 0) return monthWords
  return stringResource(R.string.pr_and, monthWords, pluralStringResource(R.plurals.pr_days, period.days, period.days))
}

/** A prayer begun within ten minutes, and one due within the hour: in the danger ink. */
private fun justBegan(since: Duration) = since < Duration.ofMinutes(10)

private fun dueSoon(until: Duration) = until < Duration.ofHours(1)

/**
 * How far the day stands between the moment it is and the next, as the iOS app's `PrayerProgress`:
 * a thin track, the part run in the accent, and at each end the moment's name over its time.
 */
@Composable
fun PrayerProgress(from: PrayerMoment, to: PrayerMoment, zone: ZoneId, now: Instant) {
  val whole = maxOf(1L, Duration.between(from.at, to.at).seconds).toFloat()
  val run = (Duration.between(from.at, now).seconds / whole).coerceIn(0f, 1f)
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
    BoxWithConstraints(Modifier.fillMaxWidth().height(WSTokens.Space.xs).clip(CircleShape).background(WSTokens.Color.fill2.color)) {
      Box(Modifier.width(maxOf(WSTokens.Space.xs, maxWidth * run)).height(WSTokens.Space.xs).clip(CircleShape).background(WSTokens.Color.accent.color))
    }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
      ProgressEnd(from, zone, Alignment.Start)
      ProgressEnd(to, zone, Alignment.End)
    }
  }
}

@Composable
private fun ProgressEnd(moment: PrayerMoment, zone: ZoneId, alignment: Alignment.Horizontal) {
  Column(horizontalAlignment = alignment) {
    RoleText(stringResource(moment.event.label), WSTokens.Role.labelSm, tone = WSTokens.Color.ink2)
    RoleText(Clock.time(moment.at, zone), WSTokens.Role.caption, tone = WSTokens.Color.ink3, features = "tnum")
  }
}

/**
 * A day's prayers at a place as one card, the kept city's or any place's, as the iOS app's
 * `PrayerDayCard`: its header, with the way to the next 30 days where there is one, then a row a
 * prayer: its glyph and name, a pill for how long since it began (live) or until it (next), and
 * its time. A prayer passed steps back to the third ink; the live one is washed.
 */
@Composable
fun PrayerDayCard(day: PrayerDay, now: Instant, schedule: (() -> Unit)? = null) {
  Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(WSTokens.Radius.card)).glassSurface()) {
    Row(
      Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.sm).heightIn(min = WSTokens.Space.hitSm),
      verticalAlignment = Alignment.CenterVertically,
      horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
    ) {
      Icon(painterResource(R.drawable.calendar_glyph), null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
      RoleText(stringResource(R.string.pr_today).uppercase(Locale.getDefault()), WSTokens.Role.labelSm, Modifier.semantics { heading() }, tone = WSTokens.Color.ink2)
      Spacer(Modifier.weight(1f))
      if (schedule != null) GlassAction(stringResource(R.string.pr_schedule), null, onClick = schedule, description = stringResource(R.string.pr_next_30))
    }
    for (event in PrayerEvent.prayers) {
      HorizontalDivider(Modifier.padding(start = WSTokens.Space.md), thickness = WSTokens.hairline, color = WSTokens.Color.hairline1.color)
      PrayerRow(day, event, now)
    }
  }
}

@Composable
private fun PrayerRow(day: PrayerDay, event: PrayerEvent, now: Instant) {
  val live = day.current?.event == event
  val next = day.next?.event == event
  val at = if (next && day.nextIsTomorrow) day.next?.at else day.times[event]
  val passed = !live && !next && at != null && at.isBefore(now)
  val ink = if (passed) WSTokens.Color.ink3 else WSTokens.Color.ink1
  val pill: Triple<String, Tone, Tone>? =
    when {
      live && day.current != null -> {
        val since = Duration.between(day.current.at, now)
        val fresh = justBegan(since)
        Triple(stringResource(R.string.pr_ago, Clock.span(since)), if (fresh) WSTokens.Color.dangerWash else WSTokens.Color.accentWash, if (fresh) WSTokens.Color.danger else WSTokens.Color.accent)
      }
      next && day.next != null -> {
        val until = Duration.between(now, day.next.at)
        val soon = dueSoon(until)
        Triple(stringResource(R.string.pr_in, Clock.span(until)), if (soon) WSTokens.Color.dangerWash else WSTokens.Color.successWash, if (soon) WSTokens.Color.danger else WSTokens.Color.success)
      }
      else -> null
    }
  val name = stringResource(event.label)
  val time = timeOf(at, day.zone)
  Row(
    Modifier.fillMaxWidth()
      .then(if (live) Modifier.background(WSTokens.Color.accentWash.color) else Modifier)
      .heightIn(min = WSTokens.Space.hit + WSTokens.Space.xs)
      .padding(horizontal = WSTokens.Space.md)
      .clearAndSetSemantics { contentDescription = listOfNotNull(name, pill?.first, time).joinToString(", ") },
    verticalAlignment = Alignment.CenterVertically,
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    Box(Modifier.width(WSTokens.Space.lg), contentAlignment = Alignment.Center) {
      Icon(painterResource(event.glyph), null, Modifier.size(WSTokens.Icon.md), tint = (if (live) WSTokens.Color.accent else ink).color)
    }
    RoleText(name, WSTokens.Role.label, tone = ink, weight = if (live) FontWeight.SemiBold else null)
    if (pill != null) {
      RoleText(
        pill.first.uppercase(Locale.getDefault()),
        WSTokens.Role.caption,
        Modifier.clip(CircleShape).background(pill.second.color).padding(horizontal = WSTokens.Space.xs, vertical = WSTokens.hairline * 2),
        tone = pill.third,
        weight = FontWeight.SemiBold,
        features = "tnum",
      )
    }
    Spacer(Modifier.weight(1f))
    RoleText(time, WSTokens.Role.label, tone = if (live) WSTokens.Color.accent else ink, weight = if (live) FontWeight.SemiBold else null, features = "tnum")
  }
}

/**
 * Where a practice stands, as the iOS app's modules on Weather's: a card headed by its glyph and
 * name in small capitals with a chevron where it opens, its line beneath set large, what it is in
 * the first ink and its turn in the second, and its figure at the trailing end.
 */
@Composable
fun ModuleCard(
  name: String,
  @DrawableRes glyph: Int,
  lead: String,
  rest: String,
  onClick: () -> Unit,
  figure: @Composable () -> Unit,
) {
  val ink2 = WSTokens.Color.ink2.color
  Column(
    Modifier.fillMaxWidth()
      .clip(RoundedCornerShape(WSTokens.Radius.card))
      .clickable(onClickLabel = name, onClick = onClick)
      .glassSurface()
      .padding(WSTokens.Space.md)
      .semantics(mergeDescendants = true) {},
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    ModuleHead(name, glyph, opens = true)
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
      RoleText(
        buildAnnotatedString {
          append(lead)
          append(" ")
          withStyle(SpanStyle(color = ink2)) { append(rest) }
        },
        WSTokens.Role.heading,
        Modifier.weight(1f),
        features = "tnum",
      )
      Box(Modifier.size(WSTokens.Space.hit), contentAlignment = Alignment.Center) { figure() }
    }
  }
}

/** A module's head: its glyph and name in small capitals, the chevron where the card opens. */
@Composable
fun ModuleHead(name: String, @DrawableRes glyph: Int, opens: Boolean) {
  Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
    Icon(painterResource(glyph), null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
    RoleText(name.uppercase(Locale.getDefault()), WSTokens.Role.caption, Modifier.weight(1f), tone = WSTokens.Color.ink3, weight = FontWeight.SemiBold)
    if (opens) Icon(painterResource(R.drawable.chevron_forward), null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
  }
}

/** A module's figure: a glyph at the numeral's size in the second ink, turned where it points. */
@Composable
fun ModuleFigure(@DrawableRes glyph: Int, turned: Float = 0f) {
  Icon(painterResource(glyph), null, Modifier.size(WSTokens.Space.xl).rotate(turned), tint = WSTokens.Color.ink2.color)
}

/** The phone's clock setting, read where a screen first needs a time. */
@Composable
fun rememberClockSetting() {
  Clock.twelveHour = !android.text.format.DateFormat.is24HourFormat(LocalContext.current)
}
