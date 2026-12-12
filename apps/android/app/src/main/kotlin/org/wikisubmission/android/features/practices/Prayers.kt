package org.wikisubmission.android.features.practices

import com.batoulapps.adhan.CalculationMethod
import com.batoulapps.adhan.Coordinates
import com.batoulapps.adhan.HighLatitudeRule
import com.batoulapps.adhan.PrayerTimes
import com.batoulapps.adhan.data.DateComponents
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.roundToLong
import kotlin.math.sin
import kotlin.math.tan

/** A place's clock, or none where its zone does not read. */
fun PracticePlace.zone(): ZoneId? = runCatching { ZoneId.of(timeZone) }.getOrNull()

/** The calendar day an instant falls on at a place's clock, as the site counts days (`dateAt`). */
fun dayAt(instant: Instant, zone: ZoneId): LocalDate = instant.atZone(zone).toLocalDate()

/** The day's six moments, in their order; every one but sunrise a prayer. */
enum class PrayerEvent {
  Dawn,
  Sunrise,
  Noon,
  Afternoon,
  Sunset,
  Night;

  val isPrayer: Boolean get() = this != Sunrise

  companion object {
    val prayers: List<PrayerEvent> = entries.filter { it.isPrayer }
  }
}

/**
 * The day's prayers for a place, worked out on the phone with the method of `packages/practices`
 * and the iOS app's `PrayerSchedule`: Karachi's 18 degrees, bounded past 48 degrees north or south
 * by a seventh of the night (`karachi-18-v2`), so the three agree to the minute and the phone needs
 * no network for them. Civil days are aligned at solar noon, so a place across the date line reads
 * right. `midpoint` sets the afternoon halfway between noon and sunset (`MIDPOINT_PREFERENCE`).
 */
class PrayerSchedule private constructor(val day: LocalDate, val times: Map<PrayerEvent, Instant>) {
  companion object {
    fun of(place: PracticePlace, day: LocalDate, midpoint: Boolean): PrayerSchedule? {
      val zone = place.zone() ?: return null
      val coordinates = Coordinates(place.latitude, place.longitude)
      val parameters = CalculationMethod.KARACHI.parameters
      parameters.highLatitudeRule = if (abs(place.latitude) > 48) HighLatitudeRule.SEVENTH_OF_THE_NIGHT else HighLatitudeRule.MIDDLE_OF_THE_NIGHT
      fun calculate(on: LocalDate): PrayerTimes? =
        runCatching { PrayerTimes(coordinates, DateComponents(on.year, on.monthValue, on.dayOfMonth), parameters) }
          .getOrNull()
          ?.takeIf { it.fajr != null && it.sunrise != null && it.dhuhr != null && it.asr != null && it.maghrib != null && it.isha != null }
      var t = calculate(day) ?: return null
      // The zone can cross the geographical date line: solar noon is held to the civil day asked.
      val shift = ChronoUnit.DAYS.between(dayAt(t.dhuhr.toInstant(), zone), day)
      if (shift != 0L) calculate(day.plusDays(shift))?.let { t = it }
      // adhan-java leaves the clock's own milliseconds on each time; the times are whole minutes.
      fun minute(at: java.util.Date): Instant = at.toInstant().truncatedTo(ChronoUnit.MINUTES)
      val noon = minute(t.dhuhr)
      val sunset = minute(t.maghrib)
      // The midpoint to the minute, as the site rounds it. Karachi sets the sunset prayer at sunset.
      val half = (noon.toEpochMilli() + sunset.toEpochMilli()) / 2.0
      val afternoon = if (midpoint) Instant.ofEpochMilli((half / 60_000).roundToLong() * 60_000) else minute(t.asr)
      return PrayerSchedule(
        day,
        mapOf(
          PrayerEvent.Dawn to minute(t.fajr),
          PrayerEvent.Sunrise to minute(t.sunrise),
          PrayerEvent.Noon to noon,
          PrayerEvent.Afternoon to afternoon,
          PrayerEvent.Sunset to sunset,
          PrayerEvent.Night to minute(t.isha),
        ),
      )
    }
  }
}

/** One moment of the day: an event and when. */
data class PrayerMoment(val event: PrayerEvent, val at: Instant)

/**
 * A day's prayers at a place and, when the day is today, where it stands, as the iOS app's
 * `PrayerDay`: the event whose time it is (a prayer, or sunrise until noon; before dawn, last
 * night's prayer) and the next prayer, tomorrow's dawn after the night prayer. `upcoming` is the
 * moment the present one runs to: sunrise while it is dawn, otherwise the next prayer.
 */
class PrayerDay private constructor(
  val day: LocalDate,
  val today: Boolean,
  val times: Map<PrayerEvent, Instant>,
  val current: PrayerMoment?,
  val next: PrayerMoment?,
  val upcoming: PrayerMoment?,
  val zone: ZoneId,
) {
  /** Whether the next prayer falls on another day than the one shown. */
  val nextIsTomorrow: Boolean get() = next != null && dayAt(next.at, zone) != day

  companion object {
    fun of(place: PracticePlace, now: Instant, midpoint: Boolean, on: LocalDate? = null): PrayerDay? {
      val zone = place.zone() ?: return null
      val today = dayAt(now, zone)
      val day = on ?: today
      // From yesterday to tomorrow, so the hours before dawn and after night read right.
      val window = (-1L..1L).mapNotNull { PrayerSchedule.of(place, today.plusDays(it), midpoint) }
      val events = window.flatMap { s -> PrayerEvent.entries.mapNotNull { e -> s.times[e]?.let { PrayerMoment(e, it) } } }.sortedBy { it.at }
      val current = events.lastOrNull { !it.at.isAfter(now) }
      val next = events.firstOrNull { it.event.isPrayer && it.at.isAfter(now) }
      val upcoming = events.firstOrNull { it.at.isAfter(now) }
      val shown = (if (day == today) window.firstOrNull { it.day == today } else PrayerSchedule.of(place, day, midpoint)) ?: return null
      return PrayerDay(day, day == today, shown.times, if (day == today) current else null, next, upcoming, zone)
    }
  }
}

/** The words for time the site and the iOS app use (`Clock`). */
object Clock {
  /** Whether the phone's clock names the half of the day; set from the system's setting. */
  @Volatile var twelveHour = true

  /** "5:04 AM" on a zone's clock, "12 PM" on the hour; on a 24 hour clock always with its minutes. */
  fun time(at: Instant, zone: ZoneId, locale: Locale = Locale.getDefault()): String {
    val local = at.atZone(zone)
    val pattern = if (!twelveHour) "H:mm" else if (local.minute == 0) "h a" else "h:mm a"
    return local.format(DateTimeFormatter.ofPattern(pattern, locale))
  }

  /** "5h 18m", "1h" on the hour, or "18m", never less than a minute. */
  fun span(duration: Duration): String {
    val minutes = maxOf(1L, (abs(duration.toMillis()) / 60_000.0).roundToLong())
    val hours = minutes / 60
    if (hours == 0L) return "${minutes}m"
    return if (minutes % 60 == 0L) "${hours}h" else "${hours}h ${minutes % 60}m"
  }

  /** The zone's short name at a moment: "PDT", or "GMT+03:00" where it has no letters. */
  fun zoneShort(zone: ZoneId, at: Instant, locale: Locale = Locale.getDefault()): String =
    at.atZone(zone).format(DateTimeFormatter.ofPattern("zzz", locale))

  /** The zone as people name it: "Pacific Time". */
  fun zoneName(zone: ZoneId, locale: Locale = Locale.getDefault()): String =
    java.time.format.DateTimeFormatterBuilder().appendGenericZoneText(java.time.format.TextStyle.FULL).toFormatter(locale).format(Instant.now().atZone(zone))
}

/**
 * The month of fasting at a place, counted as Masjid Tucson counts it, as the site
 * (`packages/practices/src/fasting.ts`) and the iOS app's `FastingMonth` work it out: the new moon
 * nearest twelve lunations a year from 2026's opens it; a lunar day begins at sunset, so a new moon
 * born before the place's sunset makes the next day the first fast, and one born after it the day
 * after that; the last fast is the day of the next new moon if it is born before that day's
 * sunset, the day after if not. The Night of Destiny begins at sunset on the 26th fast.
 */
class FastingMonth(val first: LocalDate, val last: LocalDate, val nightOfDestiny: LocalDate, val days: List<Day>) {
  class Day(val date: LocalDate, val dawn: Instant?, val sunset: Instant?) {
    /** Dawn to sunset. */
    val length: Duration? get() = if (dawn != null && sunset != null) Duration.between(dawn, sunset) else null
  }

  /** Where today stands in the month (`fastingNow`). */
  sealed interface Standing {
    data class Before(val days: Long) : Standing

    data class Fasting(val day: Int, val of: Int, val today: Day, val beforeDawn: Boolean) : Standing

    data class Broken(val day: Int, val of: Int, val tomorrow: Day?) : Standing
  }

  fun standing(zone: ZoneId, now: Instant): Standing {
    val today = dayAt(now, zone)
    if (today < first) return Standing.Before(ChronoUnit.DAYS.between(today, first))
    val index = ChronoUnit.DAYS.between(first, today).toInt()
    val day = days.getOrNull(index) ?: return Standing.Before(0)
    if (day.sunset != null && !now.isBefore(day.sunset)) return Standing.Broken(index + 1, days.size, days.getOrNull(index + 1))
    return Standing.Fasting(index + 1, days.size, day, day.dawn?.let { now.isBefore(it) } ?: false)
  }

  companion object {
    /** The new moon that opened the month in 2026: 17 February, 12:01 UTC. */
    private val anchor = Instant.ofEpochSecond(1_771_329_660)

    /** The mean lunation in seconds; twelve make the lunar year. */
    private const val LUNATION = 29.530588853 * 86400

    private val earliest = LocalDate.of(2000, 1, 1)
    private val latest = LocalDate.of(2100, 12, 31)

    /** The month that opens with the new moon `years` lunar years after 2026's; none outside 2000 to 2100. */
    fun of(place: PracticePlace, years: Int, midpoint: Boolean = false): FastingMonth? {
      val zone = place.zone() ?: return null
      val opening = NewMoon.nearest(anchor.plusMillis((years * 12 * LUNATION * 1000).roundToLong()))
      val closing = NewMoon.nearest(opening.plusMillis((LUNATION * 1000).roundToLong()))
      fun bornBeforeSunset(moon: Instant): Pair<LocalDate, Boolean> {
        val date = dayAt(moon, zone)
        val sunset = PrayerSchedule.of(place, date, midpoint)?.times?.get(PrayerEvent.Sunset)
        // Where the sun does not set that day, the new moon counts as before it.
        return date to (sunset?.let { moon.isBefore(it) } ?: true)
      }
      val (startDate, startBefore) = bornBeforeSunset(opening)
      val (endDate, endBefore) = bornBeforeSunset(closing)
      val first = startDate.plusDays(if (startBefore) 1 else 2)
      val last = if (endBefore) endDate else endDate.plusDays(1)
      if (first < earliest || last > latest) return null
      val count = ChronoUnit.DAYS.between(first, last).toInt() + 1
      val days =
        (0 until count).map { i ->
          val date = first.plusDays(i.toLong())
          val schedule = PrayerSchedule.of(place, date, midpoint)
          Day(date, schedule?.times?.get(PrayerEvent.Dawn), schedule?.times?.get(PrayerEvent.Sunset))
        }
      return FastingMonth(first, last, first.plusDays(25), days)
    }

    /**
     * The month under way at a place, or the next once its last fast has passed. Kept for a place,
     * a day and the afternoon's method: finding it builds a schedule for every day of up to four
     * months, and the room asks each minute.
     */
    fun current(place: PracticePlace, now: Instant, midpoint: Boolean): FastingMonth? {
      val zone = place.zone() ?: return null
      val today = dayAt(now, zone)
      val key = "$place|$today|$midpoint"
      memo?.let { (k, month) -> if (k == key) return month }
      val around = Math.floorDiv(Duration.between(anchor, now).seconds, (12 * LUNATION).toLong()).toInt()
      val found = ((around - 1)..(around + 2)).asSequence().mapNotNull { of(place, it, midpoint) }.firstOrNull { it.last >= today }
      memo = key to found
      return found
    }

    @Volatile private var memo: Pair<String, FastingMonth?>? = null
  }
}

/**
 * The instant of a new moon, by Meeus (Astronomical Algorithms, chapter 49), within a minute or two
 * of the ephemeris, which is what the site's `astronomy-engine` gives it; as the iOS app's `NewMoon`.
 */
object NewMoon {
  /** The new moon nearest `estimate`, which is within a day of one. */
  fun nearest(estimate: Instant): Instant {
    val jd = estimate.toEpochMilli() / 86_400_000.0 + 2_440_587.5
    val k = Math.rint((jd - 2_451_550.09766) / 29.530588861)
    return at(k)
  }

  fun at(k: Double): Instant {
    val t = k / 1236.85
    val jde = 2_451_550.09766 + 29.530588861 * k + 0.00015437 * t * t - 0.000000150 * t.pow(3) + 0.00000000073 * t.pow(4)
    val e = 1 - 0.002516 * t - 0.0000074 * t * t
    val rad = Math.PI / 180
    val m = (2.5534 + 29.10535670 * k - 0.0000014 * t * t - 0.00000011 * t.pow(3)) * rad
    val mp = (201.5643 + 385.81693528 * k + 0.0107582 * t * t + 0.00001238 * t.pow(3) - 0.000000058 * t.pow(4)) * rad
    val f = (160.7108 + 390.67050284 * k - 0.0016118 * t * t - 0.00000227 * t.pow(3) + 0.000000011 * t.pow(4)) * rad
    val omega = (124.7746 - 1.56375588 * k + 0.0020672 * t * t + 0.00000215 * t.pow(3)) * rad
    var c = -0.40720 * sin(mp) + 0.17241 * e * sin(m) + 0.01608 * sin(2 * mp) + 0.01039 * sin(2 * f)
    c += 0.00739 * e * sin(mp - m) - 0.00514 * e * sin(mp + m) + 0.00208 * e * e * sin(2 * m)
    c += -0.00111 * sin(mp - 2 * f) - 0.00057 * sin(mp + 2 * f) + 0.00056 * e * sin(2 * mp + m)
    c += -0.00042 * sin(3 * mp) + 0.00042 * e * sin(m + 2 * f) + 0.00038 * e * sin(m - 2 * f)
    c += -0.00024 * e * sin(2 * mp - m) - 0.00017 * sin(omega) - 0.00007 * sin(mp + 2 * m)
    c += 0.00004 * sin(2 * mp - 2 * f) + 0.00004 * sin(3 * m) + 0.00003 * sin(mp + m - 2 * f)
    c += 0.00003 * sin(2 * mp + 2 * f) - 0.00003 * sin(mp + m + 2 * f) + 0.00003 * sin(mp - m + 2 * f)
    c += -0.00002 * sin(mp - m - 2 * f) - 0.00002 * sin(3 * mp + m) + 0.00002 * sin(4 * mp)
    val planetary =
      listOf(
        doubleArrayOf(0.000325, 299.77, 0.107408, -0.009173), doubleArrayOf(0.000165, 251.88, 0.016321, 0.0),
        doubleArrayOf(0.000164, 251.83, 26.651886, 0.0), doubleArrayOf(0.000126, 349.42, 36.412478, 0.0),
        doubleArrayOf(0.000110, 84.66, 18.206239, 0.0), doubleArrayOf(0.000062, 141.74, 53.303771, 0.0),
        doubleArrayOf(0.000060, 207.14, 2.453732, 0.0), doubleArrayOf(0.000056, 154.84, 7.306860, 0.0),
        doubleArrayOf(0.000047, 34.52, 27.261239, 0.0), doubleArrayOf(0.000042, 207.19, 0.121824, 0.0),
        doubleArrayOf(0.000040, 291.34, 1.844379, 0.0), doubleArrayOf(0.000037, 161.72, 24.198154, 0.0),
        doubleArrayOf(0.000035, 239.56, 25.513099, 0.0), doubleArrayOf(0.000023, 331.55, 3.592518, 0.0),
      )
    for ((coefficient, a, b, cc) in planetary.map { listOf(it[0], it[1], it[2], it[3]) }) c += coefficient * sin((a + b * k + cc * t * t) * rad)
    // Terrestrial Time to UTC: about 69 seconds in this century.
    val unix = (jde + c - 2_440_587.5) * 86400 - 69
    return Instant.ofEpochMilli((unix * 1000).roundToLong())
  }
}

/**
 * The way to the Kaaba from a city, as the iOS app's `Qibla`: Worldwide, the great circle's initial
 * bearing, and North America, the old app's own planar angle, kept as it was.
 */
object Qibla {
  const val KAABA_LATITUDE = 21.4225241
  const val KAABA_LONGITUDE = 39.8261818

  /** Worldwide first, as the choice is offered. `id` is the stored value, as on iOS. */
  enum class Method(val id: String) {
    Worldwide("worldwide"),
    NorthAmerica("north_america"),
  }

  /** Degrees clockwise from north toward the Kaaba. */
  fun bearing(latitude: Double, longitude: Double, method: Method): Double =
    when (method) {
      Method.NorthAmerica -> abs(Math.toDegrees(atan2(KAABA_LONGITUDE - longitude, KAABA_LATITUDE - latitude)))
      Method.Worldwide -> {
        val kaabaLat = Math.toRadians(KAABA_LATITUDE)
        val lat = Math.toRadians(latitude)
        val deltaLon = Math.toRadians(KAABA_LONGITUDE) - Math.toRadians(longitude)
        val y = sin(deltaLon)
        val x = cos(lat) * tan(kaabaLat) - sin(lat) * cos(deltaLon)
        (Math.toDegrees(atan2(y, x)) + 360) % 360
      }
    }

  fun bearing(place: PracticePlace, method: Method): Double = bearing(place.latitude, place.longitude, method)

  /** The old app's bounds for North America and the land near it. */
  fun isInNorthAmerica(latitude: Double, longitude: Double): Boolean = latitude in 5.0..83.0 && longitude in -170.0..-50.0

  /** The method picked, else North America for a city there and Worldwide elsewhere. */
  fun method(stored: String?, place: PracticePlace): Method =
    Method.entries.firstOrNull { it.id == stored } ?: if (isInNorthAmerica(place.latitude, place.longitude)) Method.NorthAmerica else Method.Worldwide

  /** Which of the eight points a bearing is nearest: 0 north, 1 northeast, on to 7 northwest. */
  fun point(degrees: Double): Int = ((degrees + 22.5) / 45).toInt() and 7

  /** The smaller angle between where the phone points and the Qibla. */
  fun difference(heading: Double, qibla: Double): Double {
    val d = abs(heading - qibla)
    return minOf(d, 360 - d)
  }

  /** Whether to turn left (a heading clockwise of the Qibla), right, or not at all. */
  fun turnsLeft(heading: Double, qibla: Double): Boolean? {
    val offset = (heading - qibla + 360) % 360
    if (offset == 0.0) return null
    return offset < 180
  }

  /** How near the heading stands, the old app's four zones. */
  enum class Standing { Aligned, VeryClose, Close, Far }

  fun standing(difference: Double): Standing =
    when {
      difference < 5 -> Standing.Aligned
      difference < 15 -> Standing.VeryClose
      difference < 30 -> Standing.Close
      else -> Standing.Far
    }

  /** Off by more than this, the screen says by how much and which way to turn. */
  fun saysTurn(difference: Double): Boolean = difference.toInt() > 10

  /** How near a mark the heading must come to stand on it. */
  private const val MARK_REACH = 4.0

  /** The mark the heading stands on, one every thirty degrees, held until another is reached. */
  fun mark(heading: Double, last: Int?): Int? {
    val rounded = Math.rint(heading / 30)
    if (abs(heading - rounded * 30) > MARK_REACH) return last
    return rounded.toInt() % 12
  }
}

/** Noon of a day in UTC, the instant the site reckons a calendar day by. */
fun LocalDate.noonUtc(): Instant = atTime(12, 0).toInstant(ZoneOffset.UTC)
