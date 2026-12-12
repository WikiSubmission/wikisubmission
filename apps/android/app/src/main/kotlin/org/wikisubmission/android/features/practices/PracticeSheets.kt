package org.wikisubmission.android.features.practices

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.calculateEndPadding
import androidx.compose.foundation.layout.calculateStartPadding
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import android.net.Uri
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.features.communities.shareLink
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import org.wikisubmission.android.R
import org.wikisubmission.android.design.Backdrop
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.Drawing
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.GroupedSection
import org.wikisubmission.android.design.PrimaryAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.SearchField
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.android.design.groundOfGroups
import org.wikisubmission.android.features.account.LocalAccount
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * The next 30 days of prayers at a place, from today, as the iOS app's `ScheduleSheet`: a row a
 * day, the day named over its six times, today washed with its name in the accent. The days are
 * worked out once as the sheet opens, by the day card's own `PrayerDay`.
 */
@Composable
fun ScheduleSheet(place: PracticePlace, midpoint: Boolean, onClose: () -> Unit) {
  val now = remember { Instant.now() }
  val zone = place.zone()
  val days = remember(place, midpoint) { zone?.let { z -> (0L until 30L).mapNotNull { PrayerDay.of(place, now, midpoint, dayAt(now, z).plusDays(it)) } }.orEmpty() }
  Sheet(onDismiss = onClose, detents = Detents.MediumLarge, ground = groundOfGroups) {
    SheetBar(stringResource(R.string.pr_schedule), subtitle = place.label, leading = { BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose) })
    if (days.isEmpty() || zone == null) {
      EmptyState(stringResource(R.string.pr_cannot, place.label), Modifier.padding(WSTokens.Space.lg))
      return@Sheet
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(vertical = WSTokens.Space.sm)) {
      item {
        GroupedSection(
          footer = stringResource(R.string.pr_times_on, place.label, Clock.zoneName(zone)),
          rows = days.mapIndexed { index, day -> { ScheduleDay(day, index) } },
        )
      }
    }
  }
}

/** A day of the schedule: its name and date on one line, then its six times, each its name small over its time. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ScheduleDay(day: PrayerDay, offset: Int) {
  val locale = Locale.getDefault()
  val name =
    when (offset) {
      0 -> stringResource(R.string.pr_today)
      1 -> stringResource(R.string.pr_tomorrow)
      else -> day.day.format(DateTimeFormatter.ofPattern("EEEE", locale))
    }
  val date = day.day.format(DateTimeFormatter.ofPattern("MMMM d", locale))
  val times = PrayerEvent.entries.map { stringResource(it.label) to timeOf(day.times[it], day.zone) }
  val spoken = (listOf("$name, $date") + times.map { "${it.first}, ${it.second}" }).joinToString(". ") + "."
  Column(
    Modifier.fillMaxWidth().then(if (day.today) Modifier.background(WSTokens.Color.accentWash.color) else Modifier)
      .padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.sm).clearAndSetSemantics { contentDescription = spoken },
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    Row(verticalAlignment = Alignment.CenterVertically) {
      RoleText(name, WSTokens.Role.label, Modifier.weight(1f), tone = if (day.today) WSTokens.Color.accent else WSTokens.Color.ink1, weight = FontWeight.SemiBold)
      RoleText(date, WSTokens.Role.subhead, tone = WSTokens.Color.ink3)
    }
    // Three to a row while they fit, fewer as the type grows, so nothing clips.
    FlowRow(Modifier.fillMaxWidth(), maxItemsInEachRow = 3, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
      for ((label, time) in times) {
        Column(Modifier.weight(1f).widthIn(min = WSTokens.Figure.card)) {
          RoleText(label, WSTokens.Role.caption, tone = WSTokens.Color.ink3)
          RoleText(time, WSTokens.Role.subhead, features = "tnum")
        }
      }
    }
  }
}

/**
 * The month of fasting at the city, the one under way or the next, as the iOS app's `FastingView`:
 * where today stands at its head, the month's facts, and every day from dawn to sunset with today
 * marked. The word is Fasting, never Ramadan.
 */
@Composable
fun FastingScreen(onBack: () -> Unit) {
  val city = LocalCity.current
  val place by city.place.collectAsStateWithLifecycle()
  val midpoint by city.midpoint.collectAsStateWithLifecycle()
  val now = rememberMinute()
  RoomScaffold(bar = { StackBar(onBack, title = { RoleText(stringResource(R.string.pr_fasting), WSTokens.Role.label, Modifier.semantics { heading() }, maxLines = 1) }) }) { bars ->
    val kept = place ?: return@RoomScaffold
    val zone = kept.zone()
    val month = remember(kept, dayAt(now, zone ?: ZoneId.systemDefault()), midpoint) { FastingMonth.current(kept, now, midpoint) }
    val direction = LocalLayoutDirection.current
    Box(Modifier.fillMaxSize().background(groundOfGroups)) {
      if (month == null || zone == null) {
        EmptyState(stringResource(R.string.pr_fasting_cannot), Modifier.padding(bars).padding(WSTokens.Space.lg))
        return@Box
      }
      val standing = month.standing(zone, now)
      val today = dayAt(now, zone)
      LazyColumn(
        contentPadding =
          PaddingValues(
            start = bars.calculateStartPadding(direction),
            top = bars.calculateTopPadding() + WSTokens.Space.xs,
            end = bars.calculateEndPadding(direction),
            bottom = bars.calculateBottomPadding() + WSTokens.Space.xl,
          ),
        verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
      ) {
        item {
          Column(Modifier.padding(horizontal = WSTokens.Space.lg), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
            RoleText(fastingTitle(standing, month), WSTokens.Role.title, Modifier.semantics { heading() })
            fastingLine(standing, zone, now)?.let { RoleText(it, WSTokens.Role.body, tone = WSTokens.Color.ink2) }
          }
        }
        item {
          GroupedSection(
            rows =
              listOf(
                { Fact(stringResource(R.string.pr_first_fast), dayLabel(month.first, year = true)) },
                { Fact(stringResource(R.string.pr_last_fast), dayLabel(month.last, year = true)) },
                { Fact(stringResource(R.string.pr_destiny), stringResource(R.string.pr_from_sunset, dayLabel(month.nightOfDestiny, year = true))) },
              ),
          )
        }
        item {
          GroupedSection(
            header = stringResource(R.string.pr_each_day),
            footer = stringResource(R.string.pr_fasting_footer, kept.label, Clock.zoneName(zone)),
            rows = month.days.mapIndexed { index, day -> { FastingDay(index + 1, day, day.date == today, zone) } },
          )
        }
      }
    }
  }
}

@Composable
private fun Fact(label: String, value: String) {
  Row(Modifier.fillMaxWidth().heightIn(min = WSTokens.Space.hit).padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.xs), verticalAlignment = Alignment.CenterVertically) {
    RoleText(label, WSTokens.Role.body, Modifier.weight(1f))
    RoleText(value, WSTokens.Role.body, tone = WSTokens.Color.ink3)
  }
}

@Composable
private fun FastingDay(number: Int, day: FastingMonth.Day, today: Boolean, zone: ZoneId) {
  Row(
    Modifier.fillMaxWidth().then(if (today) Modifier.background(WSTokens.Color.accentWash.color) else Modifier)
      .padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.sm).semantics(mergeDescendants = true) {},
    verticalAlignment = Alignment.CenterVertically,
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
  ) {
    RoleText("$number", WSTokens.Role.subhead, Modifier.widthIn(min = WSTokens.Space.lg), tone = WSTokens.Color.ink3, features = "tnum")
    RoleText(dayLabel(day.date, short = true), WSTokens.Role.label, Modifier.weight(1f), tone = if (today) WSTokens.Color.accent else WSTokens.Color.ink1, weight = if (today) FontWeight.SemiBold else null)
    Column(horizontalAlignment = Alignment.End) {
      RoleText(stringResource(R.string.pr_dawn_to_sunset, timeOf(day.dawn, zone), timeOf(day.sunset, zone)), WSTokens.Role.subhead, features = "tnum")
      RoleText(day.length?.let { Clock.span(it) } ?: stringResource(R.string.pr_unavailable), WSTokens.Role.caption, tone = WSTokens.Color.ink3, features = "tnum")
    }
  }
}

/** The month's standing as a title; a wait past a month in months and days. */
@Composable
private fun fastingTitle(standing: FastingMonth.Standing, month: FastingMonth): String =
  when (standing) {
    is FastingMonth.Standing.Before ->
      if (standing.days == 1L) stringResource(R.string.pr_f_title_tomorrow) else stringResource(R.string.pr_f_title_in, daySpan(month.first.minusDays(standing.days), month.first))
    is FastingMonth.Standing.Fasting -> stringResource(R.string.pr_f_title_day, standing.day, standing.of)
    is FastingMonth.Standing.Broken -> stringResource(R.string.pr_f_title_day, standing.day, standing.of)
  }

@Composable
private fun fastingLine(standing: FastingMonth.Standing, zone: ZoneId, now: Instant): String? =
  when (standing) {
    is FastingMonth.Standing.Before -> null
    is FastingMonth.Standing.Fasting -> {
      val dawn = standing.today.dawn
      val sunset = standing.today.sunset
      when {
        standing.beforeDawn && dawn != null -> stringResource(R.string.pr_f_line_dawn, Clock.time(dawn, zone), Clock.span(Duration.between(now, dawn)))
        sunset != null -> stringResource(R.string.pr_f_line_sunset, Clock.time(sunset, zone), Clock.span(Duration.between(now, sunset)))
        else -> stringResource(R.string.pr_f_line_holds)
      }
    }
    is FastingMonth.Standing.Broken -> standing.tomorrow?.dawn?.let { stringResource(R.string.pr_f_line_complete, Clock.time(it, zone)) } ?: stringResource(R.string.pr_f_line_last)
  }

/**
 * The midpoint method, as the iOS app's `MidpointSheet`: on the dawn in Practices' amber, the name
 * and a line, how it works each said beside a glyph, then the choice, the one that changes it leading.
 */
@Composable
fun MidpointSheet(onClose: () -> Unit) {
  val account = LocalAccount.current
  val city = LocalCity.current
  // The method as the sheet opened on it, held while it closes.
  val on = remember { city.midpoint.value }
  val points =
    listOf(
      Triple(R.drawable.afternoon_glyph, R.string.pr_mid_1, R.string.pr_mid_1_detail),
      Triple(R.drawable.ruler_glyph, R.string.pr_mid_2, R.string.pr_mid_2_detail),
      Triple(R.drawable.clock_glyph, R.string.pr_mid_3, R.string.pr_mid_3_detail),
    )
  fun choose(value: Boolean) {
    account.setMidpoint(value)
    onClose()
  }
  Sheet(onDismiss = onClose, detents = Detents.Large) {
    Box(Modifier.fillMaxSize()) {
      Backdrop(Drawing.Dawn, Modifier.fillMaxWidth().fillMaxSize(0.6f), hue = WSTokens.Color.tileAmber, prominence = 1.3f)
      Column(Modifier.fillMaxSize().padding(horizontal = WSTokens.Space.xl)) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(top = WSTokens.Space.xl, bottom = WSTokens.Space.md), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
          Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
            RoleText(stringResource(R.string.pr_midpoint_method), WSTokens.Role.display, Modifier.semantics { heading() })
            RoleText(stringResource(R.string.pr_midpoint_lead), WSTokens.Role.lead, tone = WSTokens.Color.ink2)
          }
          Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
            for ((glyph, title, detail) in points) {
              Row(Modifier.heightIn(min = WSTokens.Space.hit).semantics(mergeDescendants = true) {}, horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
                Box(Modifier.size(WSTokens.Space.xl), contentAlignment = Alignment.TopCenter) { Icon(painterResource(glyph), null, Modifier.size(WSTokens.Icon.lg), tint = WSTokens.Color.ink1.color) }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(WSTokens.hairline * 2)) {
                  RoleText(stringResource(title), WSTokens.Role.label)
                  RoleText(stringResource(detail), WSTokens.Role.subhead, tone = WSTokens.Color.ink2)
                }
              }
            }
          }
        }
        Column(Modifier.padding(vertical = WSTokens.Space.md), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
          // The choice that changes leads, whichever method is in use; the other keeps it as it is.
          if (on) {
            PrimaryAction(stringResource(R.string.pr_use_standard), onClick = { choose(false) })
            GlassAction(stringResource(R.string.pr_keep_midpoint), null, onClick = onClose, Modifier.fillMaxWidth(), large = true)
          } else {
            PrimaryAction(stringResource(R.string.pr_use_midpoint), onClick = { choose(true) })
            GlassAction(stringResource(R.string.not_now), null, onClick = onClose, Modifier.fillMaxWidth(), large = true)
          }
        }
      }
    }
  }
}

/**
 * Prayer times for any place without keeping it, as the iOS app's `AnyPlaceSheet`: the field finds
 * cities as they are typed, and the place found is told as Practices tells the kept city, quieter:
 * its city and region, the time there and how it stands to the reader's clock, where its day stands,
 * its prayers, the prayer direction from there, and Use as your city. Nothing is kept unless asked.
 */
@Composable
fun AnyPlaceSheet(onClose: () -> Unit) {
  val account = LocalAccount.current
  val city = LocalCity.current
  val places = LocalPlaces.current
  val kept by city.place.collectAsStateWithLifecycle()
  var query by rememberSaveable { mutableStateOf("") }
  var place by remember { mutableStateOf<PracticePlace?>(null) }
  val focus = LocalFocusManager.current
  Sheet(onDismiss = onClose, detents = Detents.Large) {
    val context = LocalContext.current
    val keyboard = LocalSoftwareKeyboardController.current
    val shown = place
    SheetBar(
      stringResource(R.string.pr_any_place),
      leading = { BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose) },
      // The place shown, as the site's prayer times open on it.
      trailing = {
        if (shown != null && query.isBlank()) BarGlyph(R.drawable.share, stringResource(R.string.share)) { context.shareLink(AppConfig.siteUrl.trimEnd('/') + "/practices/prayer-times?q=" + Uri.encode(shown.label), shown.label) }
      },
    )
    SearchField(query, onValue = { query = it }, prompt = stringResource(R.string.city), onSubmit = { focus.clearFocus() }, modifier = Modifier.padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.xs))
    when {
      query.isNotBlank() ->
        Matches(places, query, Modifier.weight(1f)) {
          query = ""
          focus.clearFocus()
          keyboard?.hide()
          place = it
        }
      shown != null -> Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.md)) { PlaceDay(shown, kept, keep = { account.keepPlace(shown, follows = false) }) }
      else -> {
        EmptyState(stringResource(R.string.pr_any_empty), Modifier.padding(WSTokens.Space.md))
        Spacer(Modifier.weight(1f))
      }
    }
  }
}

@Composable
private fun PlaceDay(place: PracticePlace, kept: PracticePlace?, keep: () -> Unit) {
  val city = LocalCity.current
  val midpoint by city.midpoint.collectAsStateWithLifecycle()
  val stored by city.qiblaMethod.collectAsStateWithLifecycle()
  val now = rememberMinute()
  val day = remember(place, now, midpoint) { PrayerDay.of(place, now, midpoint) }
  val isYours = kept?.sameAs(place) == true
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
    Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
      Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
        Names(place)
        if (day != null) {
          val time = "${Clock.time(now, day.zone)}, ${Clock.zoneName(day.zone)}"
          val yours = kept?.zone() ?: ZoneId.systemDefault()
          RoleText(if (isYours) time else stringResource(R.string.pr_clock_relation, time, relation(day.zone, yours, now)), WSTokens.Role.subhead, tone = WSTokens.Color.ink3, features = "tnum")
        }
      }
      if (day != null) {
        val next = day.upcoming ?: day.next
        if (next != null) {
          val (lead, rest) = standingOf(day, next, now)
          RoleText("$lead $rest", WSTokens.Role.body)
          day.current?.let { PrayerProgress(it, next, day.zone, now) }
        }
      }
    }
    if (day != null) {
      Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
        PrayerDayCard(day, now)
        val qibla = Qibla.bearing(place, Qibla.method(stored, place))
        Row(Modifier.padding(horizontal = WSTokens.Space.xs).semantics(mergeDescendants = true) {}, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
          Icon(painterResource(R.drawable.qibla_arrow_glyph), null, Modifier.size(WSTokens.Icon.sm).rotate(qibla.toFloat()), tint = WSTokens.Color.ink3.color)
          RoleText(stringResource(R.string.pr_direction), WSTokens.Role.subhead, Modifier.weight(1f), tone = WSTokens.Color.ink2)
          RoleText(directionWords(qibla), WSTokens.Role.subhead, features = "tnum")
        }
      }
    } else {
      EmptyState(stringResource(R.string.pr_cannot, place.label))
    }
    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
      if (isYours) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
          Icon(painterResource(R.drawable.place_glyph), null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
          RoleText(stringResource(R.string.pr_your_city).uppercase(Locale.getDefault()), WSTokens.Role.caption, tone = WSTokens.Color.ink3, weight = FontWeight.SemiBold)
        }
      } else {
        GlassAction(stringResource(R.string.pr_use_as_city), R.drawable.place_glyph, onClick = keep)
      }
    }
  }
}

/** The city at the heading role, its region and country beneath in the second ink. */
@Composable
private fun Names(place: PracticePlace) {
  val region = place.label.substringAfter(", ", "").trim()
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.hairline * 2)) {
    RoleText(place.city, WSTokens.Role.heading, Modifier.semantics { heading() })
    if (region.isNotEmpty()) RoleText(region, WSTokens.Role.subhead, tone = WSTokens.Color.ink2)
  }
}

/** How a zone stands to the reader's now: "Same time as you", "2 hours behind you", "5h 30m ahead of you". */
@Composable
private fun relation(zone: ZoneId, yours: ZoneId, at: Instant): String {
  val minutes = (zone.rules.getOffset(at).totalSeconds - yours.rules.getOffset(at).totalSeconds) / 60
  if (minutes == 0) return stringResource(R.string.pr_same_time)
  val hours = kotlin.math.abs(minutes) / 60
  val rest = kotlin.math.abs(minutes) % 60
  val span = if (rest > 0) (if (hours > 0) "${hours}h ${rest}m" else "${rest}m") else pluralStringResource(R.plurals.pr_hours, hours, hours)
  return stringResource(if (minutes > 0) R.string.pr_ahead else R.string.pr_behind, span)
}
