package org.wikisubmission.android.features.communities

import org.wikisubmission.android.features.practices.PracticePlace
import org.wikisubmission.android.features.practices.PrayerEvent
import org.wikisubmission.android.features.practices.PrayerSchedule
import java.text.Collator
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.time.temporal.ChronoUnit
import java.util.Locale
import kotlin.math.abs
import kotlin.math.asin
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.wikisubmission.android.backend.Tables

/**
 * A published row of `communities` with its gatherings and their places, as the iOS app's
 * `Community` reads it. The chooser reads only the fields it needs; the rest keep their defaults.
 */
data class Community(
  val id: String,
  val name: String,
  val locality: String,
  val region: String,
  val country: String,
  val area: String,
  val vicinity: String?,
  val position: Int,
  val description: String = "",
  val imageUrl: String = "",
  val latitude: Double? = null,
  val longitude: Double? = null,
  val meetups: List<Meetup> = emptyList(),
  /** Whether its page says the listing is its organizers'. */
  val disclaimer: Boolean = true,
  /** Its clock, where one is kept; empty where it is worked out from the coordinates. */
  val timeZone: String = "",
  /** The other ids its address answers to, so a link made to an old address still opens it. */
  val aliases: List<String> = emptyList(),
) {
  /** What it is called: its own name, the locality only where it has none. */
  val city: String get() = name.ifEmpty { locality }

  /** The state beneath the city, or nothing where it only names the city again. */
  val state: String get() = if (region.equals(city, ignoreCase = true)) "" else region

  val countryName: String get() = Locale("", country).getDisplayCountry(Locale.US).ifEmpty { country }

  /** "Arizona, United States". */
  val place: String get() = listOf(state, countryName).filter { it.isNotEmpty() }.joinToString(", ")

  /**
   * Where it is in full, as its own page says it beneath its name (`located`): the locality where
   * the name is not it, then the region, then the country; a part repeating the one before left out.
   */
  val located: String
    get() {
      val parts = mutableListOf<String>()
      fun add(part: String) {
        if (part.isNotEmpty() && !part.equals(parts.lastOrNull().orEmpty(), ignoreCase = true)) parts += part
      }
      if (locality.isNotEmpty() && !locality.equals(name, ignoreCase = true)) add(locality)
      if (region.isNotEmpty() && (parts.isNotEmpty() || !region.equals(name, ignoreCase = true))) add(region)
      return (parts + countryName).filter { it.isNotEmpty() }.joinToString(", ")
    }

  val picture: String? get() = imageUrl.ifEmpty { null }

  /** Its country's flag, as the site draws it. */
  val flag: String? get() = flag(country)

  /** The region's postal code in its country ("OH" for Ohio), or "" where it has none. */
  val regionCode: String get() = codeOf(country, region)

  /** Its state as a line says it after its city: its postal code, else its name in full. */
  val stateShort: String get() = regionCode.ifEmpty { state }

  /** As the dashboard's table names it: the city with its state's code, else its state in full ("Columbus, OH"). */
  val titled: String
    get() {
      val after = regionCode.ifEmpty { state }
      return if (after.isEmpty()) city else "$city, $after"
    }

  /** Its state in full, or its country where it has none, with its vicinity after it: "California (Greater Los Angeles)". */
  fun listedPlace(vicinities: List<Named>): String {
    val named = region.ifEmpty { countryName }
    val near = vicinities.firstOrNull { it.id == vicinity } ?: return named
    return "$named (${near.title})"
  }

  /** Whether every word typed is in its name, city, region, country, its area's title or `near`, its vicinity's. */
  fun matches(words: List<String>, area: String, near: String = ""): Boolean {
    val text = listOf(name, city, region, countryName, country, area, near).joinToString(" ")
    return words.all { text.contains(it, ignoreCase = true) }
  }

  /** The gatherings a reader is shown, in the community's order: every one but a single date that has passed. */
  fun gatherings(today: String = Meetup.today()): List<Meetup> = Meetup.ordered(meetups.filter { !it.isPast(today) })

  /** Where the sun is read for a gathering that starts by it, as the iOS app's `sunPlace`: the community's own coordinates. */
  val sunPlace: Pair<Double, Double>? get() = if (latitude != null && longitude != null) latitude to longitude else null

  /** Where it stands: its first gathering's place, else its own coordinates. */
  val point: Pair<Double, Double>?
    get() {
      gatherings().firstOrNull()?.location?.point?.let { return it }
      val lat = latitude ?: return null
      val lon = longitude ?: return null
      return lat to lon
    }

  /**
   * When it meets, in a line for a row (`meets`): its first repeating gathering's schedule with its
   * times, or with every start where others fall the same way; null where it only gathers on dates.
   */
  val meets: String?
    get() {
      val repeating = gatherings().filter { it.repeats != Meetup.Repeat.Once }
      val first = repeating.firstOrNull() ?: return null
      val words = first.schedule()
      return Meetup.whenOf(repeating.filter { it.schedule() == words })
    }

  /** An area of `community_areas` or a vicinity of `community_vicinities`: its id and its title. */
  data class Named(val id: String, val title: String)

  /** The published communities with the areas and vicinities that group and name them. */
  data class Directory(val communities: List<Community>, val areas: List<Named>, val vicinities: List<Named>)

  /** A place a community gathers (`locations`), as the iOS app's `Community.Location`. */
  data class Location(
    val id: String,
    val name: String,
    val address: String,
    val notes: String? = null,
    val latitude: Double? = null,
    val longitude: Double? = null,
    val placeId: String? = null,
    val website: String? = null,
    val email: String? = null,
    val phone: String? = null,
    val instagram: String? = null,
    /** Placed no finer than an area, a city or a postal code: the address is not the door. */
    val approximate: Boolean = false,
  ) {
    /** Whether it has a way to be reached: a site, a mail, a number or an Instagram. */
    val reachable: Boolean get() = listOf(website, email, phone, instagram).any { !it.isNullOrEmpty() }

    /** What it is called: its address's first line, its label only where it has no address yet. */
    val title: String get() = addressLines.firstOrNull() ?: name

    val addressLines: List<String> get() = lines(address)

    val point: Pair<Double, Double>? get() = if (latitude != null && longitude != null) latitude to longitude else null

    /** The place in Google Maps, by its id where Google gave one, else its coordinates (`googleMapsUrl`). */
    val googleMaps: String?
      get() {
        val (lat, lon) = point ?: return null
        val id = placeId?.ifEmpty { null }?.let { "&query_place_id=$it" }.orEmpty()
        return "https://www.google.com/maps/search/?api=1&query=$lat,$lon$id"
      }

    companion object {
      const val COLUMNS = "id,name,address,notes,latitude,longitude,place_id,website,email,phone,instagram,approximate"

      fun from(row: JsonObject) =
        Location(
          row.text("id"), row.text("name"), row.text("address"), row.textOrNull("notes"), row.double("latitude"), row.double("longitude"),
          row.textOrNull("place_id"), row.textOrNull("website"), row.textOrNull("email"), row.textOrNull("phone"), row.textOrNull("instagram"),
          row.flag("approximate") ?: false,
        )

      /**
       * An address as Google formats it on one line set line by line: the street, then the locality
       * with its region and postcode, then the country. One with too few parts stays one line.
       */
      fun lines(address: String): List<String> {
        val whole = address.trim()
        val parts = address.split(',').map { it.trim() }.filter { it.isNotEmpty() }
        val last = parts.lastOrNull()
        if (parts.size < 3 || last == null) return if (whole.isEmpty()) emptyList() else listOf(whole)
        // The country is the last part where it carries no number; a postcode there means none is given.
        val country = if (last.any { it in '0'..'9' }) "" else last
        val body = if (country.isEmpty()) parts else parts.dropLast(1)
        val region = body.lastOrNull()
        if (body.size < 2 || region == null) return listOf(whole)
        // A region and postcode ("CA 91411") belong on the line of the city before them.
        val joined = Regex("^[A-Z]{2,3}(\\s+[A-Z0-9][A-Z0-9 -]*)?$").matches(region)
        val locality = if (joined) "${body[body.size - 2]}, $region" else region
        val street = body.dropLast(if (joined) 2 else 1).joinToString(", ")
        return listOf(street, locality, country).filter { it.isNotEmpty() }
      }
    }
  }

  /** A gathering (`community_meetups`), as the iOS app's `Community.Meetup`, with how it repeats and when it next meets. */
  data class Meetup(
    val weekday: Int,
    val startsAt: String,
    val endsAt: String? = null,
    val notes: String = "",
    val location: Location? = null,
    val kind: String? = null,
    val onDate: String? = null,
    val name: String? = null,
    val tags: List<String> = emptyList(),
    val repeats: Repeat = Repeat.Weekly,
    val nth: Int? = null,
    val fromDate: String? = null,
    val position: Int = 0,
    val url: String? = null,
    /** The event of the sun its start is counted from, "sunrise" or "sunset"; null for a start on the clock. */
    val sun: String? = null,
    val sunOffset: Int? = null,
  ) {
    enum class Repeat(val wire: String) { Once("once"), Daily("daily"), Weekly("weekly"), Fortnightly("fortnightly"), Monthly("monthly") }

    val day: String get() = WEEKDAYS.getOrElse(weekday) { "" }

    /** What it is called: its own name, else its kind's, as the site's `gatheringName`. */
    fun title(kinds: List<Named>): String {
      if (!name.isNullOrEmpty()) return name
      return when (kind) {
        "gathering" -> "$day gathering"
        null -> if (day == "Friday") "Friday prayer" else "$day gathering"
        else -> kinds.firstOrNull { it.id == kind }?.title ?: kind.replace('_', ' ').split(' ').joinToString(" ") { w -> w.replaceFirstChar { it.uppercase() } }
      }
    }

    /** Whether it is a single date that has passed, which no list shows. */
    fun isPast(today: String = today()): Boolean = repeats == Repeat.Once && (onDate ?: today) < today

    /**
     * When it falls, in words (`scheduleWords`): "Saturday, December 5" for one date, "Every day",
     * "Every Friday", "Every other Tuesday", "First Saturday of the month"; a repeat that begins
     * after today says so. A year only where it is not this one.
     */
    fun schedule(today: String = today()): String {
      if (repeats == Repeat.Once && onDate != null) return dateWords(onDate, weekday = true, today = today)
      val words =
        when (repeats) {
          Repeat.Daily -> "Every day"
          Repeat.Fortnightly -> "Every other $day"
          Repeat.Monthly -> "${ordinal(nth)} $day of the month"
          else -> "Every $day"
        }
      val from = fromDate ?: return words
      return if (from > today) "$words from ${dateWords(from, weekday = false, today = today)}" else words
    }

    /** When it starts: its time on the clock, or its place by the sun. */
    val startWords: String get() = sun?.let { sunWords(it, sunOffset ?: 0) } ?: clock(startsAt)

    /** The times it runs: "12:00 PM", or "12:00 PM to 1:00 PM"; a start by the sun says that alone. */
    val times: String
      get() {
        if (sun != null) return startWords
        val end = endsAt?.ifEmpty { null } ?: return clock(startsAt)
        return "${clock(startsAt)} to ${clock(end)}"
      }

    /** When, in a line for a row: "Every Friday, 1:00 PM to 3:00 PM". */
    val whenWords: String get() = "${schedule()}, $times"

    /** Whether it falls on a date, by its repeat (`fallsOn`). */
    fun falls(on: String): Boolean {
      if (repeats == Repeat.Once) return onDate == on
      fromDate?.let { if (on < it) return false }
      if (repeats == Repeat.Daily) return true
      val date = parse(on) ?: return false
      if (date.dayOfWeek.value % 7 != weekday) return false
      return when (repeats) {
        Repeat.Fortnightly -> {
          val from = fromDate?.let(::parse) ?: return true
          ChronoUnit.DAYS.between(from, date) % 14 == 0L
        }
        Repeat.Monthly -> {
          val dom = date.dayOfMonth
          if (nth == -1) dom + 7 > date.lengthOfMonth() else ceil(dom / 7.0).toInt() == nth
        }
        else -> true
      }
    }

    /**
     * The day it next falls on its community's clock (`nextGathering`): today's while it is still
     * under way, until its end or its start without one, else the next ahead by its repeat; null
     * for a date that has passed, or a repeat that falls on no day in the year ahead. A start by
     * the sun is read at `place`, and without one stands at the time kept when it was saved.
     */
    fun nextDate(zone: ZoneId, now: Instant = Instant.now(), place: Pair<Double, Double>? = null): String? {
      val here = now.atZone(zone)
      val today = here.toLocalDate().toString()
      val nowTime = "%02d:%02d:00".format(here.hour, here.minute)
      val until = if (sun == null && !endsAt.isNullOrEmpty()) endsAt else startsAt
      val over = place?.let { sunStart(here.toLocalDate(), zone, it) }?.let { !it.isAfter(now) } ?: (until <= nowTime)
      if (repeats == Repeat.Once) {
        val date = onDate ?: return null
        if (date < today || (date == today && over)) return null
        return date
      }
      val from = fromDate?.let { if (it > today) it else today } ?: today
      val start = parse(from) ?: return null
      for (i in 0 until 400) {
        val date = start.plusDays(i.toLong()).toString()
        if (date == today && over) continue
        if (falls(date)) return date
      }
      return null
    }

    /**
     * The instant a start by the sun falls on a date at a place (`sunStart` on the site), as the
     * prayer times there are worked out; null where it is no such start, or the sun gives none
     * that day.
     */
    fun sunStart(date: LocalDate, zone: ZoneId, place: Pair<Double, Double>): Instant? {
      val event =
        when (sun) {
          "sunrise" -> PrayerEvent.Sunrise
          "sunset" -> PrayerEvent.Sunset
          else -> return null
        }
      val at = PracticePlace("", place.first, place.second, zone.id)
      val time = PrayerSchedule.of(at, date, midpoint = false)?.times?.get(event) ?: return null
      return time.plusSeconds((sunOffset ?: 0) * 60L)
    }

    /**
     * When it next meets on its community's clock, as instants: its start, and its end where it has
     * one. A start by the sun is worked out for that day at `place`, and has no end.
     */
    fun next(zone: ZoneId, now: Instant = Instant.now(), place: Pair<Double, Double>? = null): Pair<Instant, Instant?>? {
      val date = parse(nextDate(zone, now, place) ?: return null) ?: return null
      if (place != null) sunStart(date, zone, place)?.let { return it to null }
      fun at(time: String): Instant? = runCatching { ZonedDateTime.of(date, LocalTime.parse(time.take(8).padTime()), zone).toInstant() }.getOrNull()
      val starts = at(startsAt) ?: return null
      return starts to (if (sun != null) null else endsAt?.ifEmpty { null }?.let(::at))
    }

    companion object {
      val WEEKDAYS = listOf("Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday")

      const val COLUMNS = "weekday,starts_at,ends_at,notes,kind,on_date,name,tags,repeat,nth,from_date,position,url,sun,sun_offset"

      fun from(row: JsonObject): Meetup? {
        val weekday = row.int("weekday") ?: return null
        val starts = row.textOrNull("starts_at") ?: return null
        val onDate = row.textOrNull("on_date")
        // An event this build does not know reads as a start on the clock, at the time kept.
        val sun = row.textOrNull("sun")?.takeIf { it == "sunrise" || it == "sunset" }
        return Meetup(
          weekday = weekday,
          startsAt = starts,
          endsAt = row.textOrNull("ends_at"),
          notes = row.text("notes"),
          location = (row["locations"] as? JsonObject)?.let(Location::from),
          kind = row.textOrNull("kind"),
          onDate = onDate,
          name = row.textOrNull("name"),
          tags = row.strings("tags"),
          repeats = Repeat.entries.firstOrNull { it.wire == row.textOrNull("repeat") } ?: if (onDate != null) Repeat.Once else Repeat.Weekly,
          nth = row.int("nth"),
          fromDate = row.textOrNull("from_date"),
          position = row.int("position") ?: 0,
          url = row.textOrNull("url")?.ifEmpty { null },
          sun = sun,
          sunOffset = if (sun == null) null else row.int("sun_offset") ?: 0,
        )
      }

      /**
       * Gatherings in the order their community set (`position`), and among those never placed the
       * daily first, then weekly, every other week, monthly, then single dates, each as it came.
       */
      fun ordered(all: List<Meetup>): List<Meetup> =
        all.withIndex().sortedWith(compareBy({ it.value.position }, { RANK.getValue(it.value.repeats) }, { it.index })).map { it.value }

      private val RANK = mapOf(Repeat.Daily to 0, Repeat.Weekly to 1, Repeat.Fortnightly to 2, Repeat.Monthly to 3, Repeat.Once to 4)

      /** A group's when in one line: the one's own, or the schedule with every start listed (`meetsAll`). */
      fun whenOf(group: List<Meetup>): String {
        val first = group.firstOrNull() ?: return ""
        if (group.size == 1) return first.whenWords
        return "${first.schedule()}, ${listed(group.map { it.startWords })}"
      }

      /** Words joined as a list: "12:00 PM and 1:00 PM". */
      fun listed(words: List<String>): String {
        if (words.size < 2) return words.firstOrNull().orEmpty()
        return words.dropLast(1).joinToString(", ") + " and " + words.last()
      }

      /** The gatherings as a page sets them (`gatheringGroups`): those with one name that fall the same way as one group, in the order they come. */
      fun groups(all: List<Meetup>): List<List<Meetup>> {
        val groups = mutableListOf<MutableList<Meetup>>()
        val index = mutableMapOf<String, Int>()
        for (m in all) {
          val named = (if (!m.name.isNullOrEmpty()) m.name else m.kind).orEmpty()
          // A daily gathering falls on no one day, so its sittings are one whatever day each keeps.
          val key = listOf(named.lowercase(), m.repeats.wire, if (m.repeats == Repeat.Daily) "" else m.weekday.toString(), m.onDate.orEmpty(), m.nth?.toString().orEmpty(), m.fromDate.orEmpty()).joinToString("|")
          val at = index[key]
          if (at != null) groups[at] += m else {
            index[key] = groups.size
            groups += mutableListOf(m)
          }
        }
        return groups
      }

      /** Today on the phone's calendar as the database writes a date. */
      fun today(zone: ZoneId = ZoneId.systemDefault()): String = LocalDate.now(zone).toString()

      /** A start counted from the sun, in words (`sunWords`): "1 hour before sunrise", "At sunset". */
      fun sunWords(sun: String, offset: Int): String {
        val event = if (sun == "sunset") "sunset" else "sunrise"
        if (offset == 0) return "At $event"
        val minutes = abs(offset)
        val parts = mutableListOf<String>()
        if (minutes >= 60) parts += if (minutes / 60 == 1) "1 hour" else "${minutes / 60} hours"
        if (minutes % 60 != 0) parts += if (minutes % 60 == 1) "1 minute" else "${minutes % 60} minutes"
        val span = parts.joinToString(" ")
        return if (offset < 0) "$span before $event" else "$span after $event"
      }

      /**
       * How long until it meets (`untilWords`): "In 3 days" for a single date, "Next in 3 days" for
       * one that repeats, Now while under way; minutes within the hour, hours within the day, then
       * days, weeks past a fortnight and months past two, the days counted on `zone`'s calendar.
       */
      fun untilWords(starts: Instant, now: Instant, zone: ZoneId, repeats: Boolean): String {
        val seconds = Duration.between(now, starts).seconds
        if (seconds <= 0) return "Now"
        val minutes = maxOf(1, (seconds / 60.0).roundToInt())
        val hours = (seconds / 3600.0).roundToInt()
        val days = maxOf(1, ChronoUnit.DAYS.between(now.atZone(zone).toLocalDate(), starts.atZone(zone).toLocalDate()).toInt())
        val span =
          when {
            minutes < 60 -> if (minutes == 1) "1 minute" else "$minutes minutes"
            hours < 24 -> if (hours == 1) "1 hour" else "$hours hours"
            days < 14 -> if (days == 1) "1 day" else "$days days"
            days < 60 -> "${(days / 7.0).roundToInt()} weeks"
            else -> "${(days / 30.0).roundToInt()} months"
          }
        return if (repeats) "Next in $span" else "In $span"
      }

      /** A date as the database keeps it said as a day, "Saturday, December 5", or without its weekday; its year where it is not today's. */
      fun dateWords(date: String, weekday: Boolean, today: String): String {
        val day = parse(date) ?: return date
        val year = if (date.take(4) != today.take(4)) ", yyyy" else ""
        return day.format(DateTimeFormatter.ofPattern((if (weekday) "EEEE, " else "") + "MMMM d" + year, Locale.US))
      }

      private fun ordinal(nth: Int?): String =
        when (nth) {
          1 -> "First"
          2 -> "Second"
          3 -> "Third"
          4 -> "Fourth"
          -1 -> "Last"
          else -> "Every"
        }

      /** A time of day as the database keeps it ("13:00:00") on the phone's clock, "1:00 PM". */
      fun clock(time: String): String =
        runCatching { LocalTime.parse(time.take(8).padTime()).format(DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT).withLocale(Locale.getDefault())) }.getOrDefault(time)

      private fun String.padTime(): String = if (length == 5) "$this:00" else this

      private fun parse(date: String): LocalDate? = runCatching { LocalDate.parse(date.take(10)) }.getOrNull()
    }
  }

  /** A wider place two or more communities share (`community_vicinities`); its id always holds a hyphen, and is no community's. */
  data class Vicinity(val id: String, val title: String, val imageUrl: String?) {
    val picture: String? get() = imageUrl?.ifEmpty { null }
  }

  /** An area of the world (`community_areas`): its countries place a person whose country has no community yet. */
  data class Area(val id: String, val title: String, val countries: List<String>?) {
    /** Whether it is one country's own, rather than a part of the world that holds many (`areaIsCountry`). */
    val isCountry: Boolean
      get() {
        val held = countries ?: return true
        if (held.size <= 1) return true
        return held.any { Locale("", it).getDisplayCountry(Locale.US) == title }
      }

    /** The country it is the own area of, by code; none for an area of many. */
    val flagCountry: String?
      get() {
        if (!isCountry) return null
        val held = countries ?: return null
        if (held.size == 1) return held[0]
        return held.firstOrNull { Locale("", it).getDisplayCountry(Locale.US) == title }
      }
  }

  /** A place as a list shows it: a community by itself, or a vicinity with the ones it holds. */
  sealed interface Listed {
    val id: String

    data class One(val community: Community) : Listed {
      override val id: String get() = community.id
    }

    data class Several(val vicinity: Vicinity, val members: List<Community>) : Listed {
      override val id: String get() = vicinity.id
    }
  }

  companion object {
    const val COLUMNS =
      "id,name,locality,region,country,area,description,image_url,latitude,longitude,disclaimer,vicinity,time_zone,position,aliases," +
        "community_meetups(${Meetup.COLUMNS},locations(${Location.COLUMNS}))"

    /** How far a drive reaches, as the site's `NEAR_KM`. */
    const val DRIVE_METERS = 200_000.0

    fun from(row: JsonObject) =
      Community(
        id = row.text("id"),
        name = row.text("name"),
        locality = row.text("locality"),
        region = row.text("region"),
        country = row.text("country"),
        area = row.text("area"),
        vicinity = row.text("vicinity").ifEmpty { null },
        position = row.int("position") ?: 0,
        description = row.text("description"),
        imageUrl = row.text("image_url"),
        latitude = row.double("latitude"),
        longitude = row.double("longitude"),
        meetups = (row["community_meetups"] as? JsonArray)?.mapNotNull { (it as? JsonObject)?.let(Meetup::from) }.orEmpty(),
        disclaimer = row.flag("disclaimer") ?: true,
        timeZone = row.text("time_zone"),
        aliases = row.strings("aliases"),
      )

    /** A country's flag as the site draws it: flagcdn's picture by its two-letter code. */
    fun flag(country: String): String? {
      val code = country.lowercase()
      if (code.length != 2 || !code.all { it in 'a'..'z' }) return null
      return "https://flagcdn.com/w80/$code.png"
    }

    /** The directory as the iOS app's chooser reads it: published communities, the areas and the vicinities. */
    suspend fun directory(tables: Tables): Directory {
      fun named(rows: JsonArray) = rows.map { it.jsonObject }.map { Named(it.text("id"), it.text("title")) }
      val communities =
        tables.rows(
          "communities",
          "select" to "id,name,locality,region,country,area,vicinity,position",
          "published" to "eq.true",
          "order" to "position,name",
        ).map { from(it.jsonObject) }
      val areas = named(tables.rows("community_areas", "select" to "id,title", "order" to "position,id"))
      // The vicinities only name a row's place; a directory without them still chooses.
      val vicinities = runCatching { named(tables.rows("community_vicinities", "select" to "id,title", "order" to "position,id")) }.getOrDefault(emptyList())
      return Directory(communities, areas, vicinities)
    }

    /** Words compared as the site's `localeCompare` does, where İstanbul sorts as Istanbul. */
    private val words: Comparator<String> = Collator.getInstance().apply { strength = Collator.SECONDARY }.let { c -> Comparator { a, b -> c.compare(a, b) } }

    /**
     * Each area in the areas' order with its communities, then what is in no area as `elsewhere`,
     * as the iOS app's `byArea`; within an area by country, the keeper's order, region, and name.
     */
    fun byArea(all: List<Community>, areas: List<Named>, elsewhere: String): List<Pair<String, List<Community>>> {
      val together =
        compareBy<Community, String>(words) { it.countryName }.thenBy { it.position }.thenBy(words) { it.region }.thenBy(words) { it.name }
      val known = areas.map { it.id }.toSet()
      val grouped = areas.mapNotNull { area -> all.filter { it.area == area.id }.sortedWith(together).takeIf { it.isNotEmpty() }?.let { area.title to it } }
      val rest = all.filter { it.area !in known }.sortedWith(together)
      return if (rest.isEmpty()) grouped else grouped + (elsewhere to rest)
    }

    /**
     * The areas ordered for a row that shows one at a time, as the iOS app's `byNearness`: the area
     * holding the person's own community, then by how near each area's nearest community stands to
     * `place`, then the area holding `country`, then the areas' own order. Within an area their
     * community leads, then those within a drive nearest first, then those in `country` nearest
     * first, then the rest in the keeper's order.
     */
    fun byNearness(
      all: List<Community>,
      areas: List<Named>,
      elsewhere: String,
      own: String?,
      country: String?,
      place: Pair<Double, Double>? = null,
    ): List<Pair<String, List<Community>>> {
      fun distance(c: Community): Double {
        val here = place ?: return Double.POSITIVE_INFINITY
        val at = c.point ?: return Double.POSITIVE_INFINITY
        return meters(here, at)
      }
      fun tier(c: Community, d: Double): Int =
        when {
          d <= DRIVE_METERS -> 0
          c.country.equals(country.orEmpty(), ignoreCase = true) -> 1
          else -> 2
        }
      data class Ranked(val title: String, val items: List<Community>, val own: Int, val near: Double, val country: Int, val order: Int)
      return byArea(all, areas, elsewhere).withIndex().map { (index, group) ->
        val items =
          group.second.withIndex().sortedWith { a, b ->
            val ao = a.value.id == own
            val bo = b.value.id == own
            if (ao != bo) return@sortedWith if (ao) -1 else 1
            val da = distance(a.value)
            val db = distance(b.value)
            val ta = tier(a.value, da)
            val tb = tier(b.value, db)
            when {
              ta != tb -> ta.compareTo(tb)
              ta < 2 && da != db -> da.compareTo(db)
              else -> a.index.compareTo(b.index)
            }
          }.map { it.value }
        Ranked(
          group.first,
          items,
          if (items.any { it.id == own }) 0 else 1,
          items.minOfOrNull(::distance) ?: Double.POSITIVE_INFINITY,
          if (items.any { it.country.equals(country.orEmpty(), ignoreCase = true) }) 0 else 1,
          index,
        )
      }.sortedWith(compareBy({ it.own }, { it.near }, { it.country }, { it.order })).map { it.title to it.items }
    }

    /**
     * The area Explore starts open, by id, of those `byNearness` ordered, as the iOS app's
     * `homeArea`: the one holding the person's own community, else the one nearest `place`, which
     * leads the order. Only where no city places them, the one whose countries hold `country`, else
     * the one with a community there; null where nothing does.
     */
    fun homeArea(
      ordered: List<Pair<String, List<Community>>>,
      areas: List<Area>,
      own: String?,
      country: String?,
      place: Pair<Double, Double>? = null,
    ): String? {
      if (own != null) ordered.firstOrNull { (_, items) -> items.any { it.id == own } }?.let { return areaId(it.second, areas) }
      if (place != null) ordered.firstOrNull()?.takeIf { (_, items) -> items.any { it.point != null } }?.let { return areaId(it.second, areas) }
      val code = country?.uppercase() ?: return null
      val held = ordered.map { areaId(it.second, areas) }.toSet()
      areas.firstOrNull { code in it.countries.orEmpty() && it.id in held }?.let { return it.id }
      return ordered.firstOrNull { (_, items) -> items.any { it.country.uppercase() == code } }?.let { areaId(it.second, areas) }
    }

    /**
     * By state, then city, a vicinity's places kept together under the first of their cities, so
     * Los Angeles and Orange County stand side by side, as the iOS app's chooser orders a region.
     */
    fun byState(rows: List<Community>): List<Community> {
      val anchor = mutableMapOf<String, String>()
      for (c in rows) {
        val v = c.vicinity ?: continue
        val was = anchor[v]
        if (was == null || words.compare(c.city, was) < 0) anchor[v] = c.city
      }
      fun filed(c: Community) = c.vicinity?.let(anchor::get) ?: c.city
      return rows.sortedWith(compareBy<Community, String>(words) { it.state }.thenBy(words) { filed(it) }.thenBy(words) { it.city })
    }

    /** The area a group of `byArea` holds, by id, as a route names it: "" for Elsewhere. */
    fun areaId(items: List<Community>, areas: List<Area>): String {
      val area = items.firstOrNull()?.area ?: return ""
      return if (areas.any { it.id == area }) area else ""
    }

    /** Whether a group of `byArea` is one country's own area; Elsewhere is no country's. */
    fun isCountryArea(items: List<Community>, areas: List<Area>): Boolean {
      val id = areaId(items, areas)
      return areas.firstOrNull { it.id == id }?.isCountry ?: false
    }

    /** The country whose flag stands beside a group's title: its own area's, else the one country its communities share. */
    fun flagCountry(items: List<Community>, areas: List<Area>): String? {
      val id = areaId(items, areas)
      areas.firstOrNull { it.id == id }?.let { area ->
        if (!area.isCountry) return null
        area.flagCountry?.let { return it }
      }
      val codes = items.map { it.country.uppercase() }.toSet()
      return codes.singleOrNull()
    }

    /**
     * The communities as a list shows them (`listedPlaces`): those that name one vicinity stand
     * together as one entry where the first of them stood; a vicinity no row names leaves it alone.
     */
    fun listed(items: List<Community>, vicinities: List<Vicinity>): List<Listed> {
      val out = mutableListOf<Listed>()
      val seen = mutableSetOf<String>()
      for (c in items) {
        val v = vicinities.firstOrNull { it.id == c.vicinity }
        if (v == null) {
          out += Listed.One(c)
          continue
        }
        if (seen.add(v.id)) out += Listed.Several(v, members(v.id, items))
      }
      return out
    }

    /**
     * Whether an id is a vicinity's rather than a community's, which may hold a hyphen too: a row
     * holds it, or a community names it, as the phone's own copy tells where the vicinities could
     * not be read.
     */
    fun isVicinity(id: String, vicinities: List<Vicinity>, items: List<Community>): Boolean =
      vicinities.any { it.id == id } || members(id, items).isNotEmpty()

    /** The communities that name a vicinity, in the order given. */
    fun members(vicinity: String, items: List<Community>): List<Community> = if (vicinity.isEmpty()) emptyList() else items.filter { it.vicinity == vicinity }

    /** Where a vicinity's places are: "Toronto and Mississauga, ON", or each with its state where they differ. */
    fun vicinityWhere(members: List<Community>): String {
      val states = members.map { it.stateShort }.distinct()
      if (states.size > 1) return Meetup.listed(members.map { if (it.stateShort.isEmpty()) it.city else "${it.city}, ${it.stateShort}" })
      val cities = Meetup.listed(members.map { it.city })
      val state = states.firstOrNull()?.ifEmpty { null } ?: return cities
      return "$cities, $state"
    }

    /** The communities within a drive of a point, nearest first. */
    fun near(all: List<Community>, to: Pair<Double, Double>, within: Double = DRIVE_METERS): List<Community> =
      all.mapNotNull { c -> c.point?.let { c to meters(to, it) } }.filter { it.second <= within }.sortedBy { it.second }.map { it.first }

    /**
     * The others at the foot of a community's page, or of a vicinity's, whose places are all given
     * (`own`) and none named again (`alsoNear`): those within a drive of any of them, then the rest
     * of their country, each nearest first.
     */
    fun alsoNear(own: List<Community>, all: List<Community>, max: Int = 8): List<Community> {
      val here = own.mapNotNull { it.point }
      val ids = own.map { it.id }.toSet()
      return all.mapNotNull { c ->
        if (c.id in ids) return@mapNotNull null
        val there = c.point ?: return@mapNotNull null
        val d = here.minOfOrNull { meters(it, there) } ?: return@mapNotNull null
        if (d <= DRIVE_METERS || own.any { c.country.equals(it.country, ignoreCase = true) }) c to d else null
      }.sortedWith(compareBy({ if (it.second <= DRIVE_METERS) 0 else 1 }, { it.second })).take(max).map { it.first }
    }

    /** The great-circle distance between two points, in meters. */
    fun meters(a: Pair<Double, Double>, b: Pair<Double, Double>): Double {
      val r = 6_371_000.0
      val dLat = Math.toRadians(b.first - a.first)
      val dLon = Math.toRadians(b.second - a.second)
      val h = sin(dLat / 2) * sin(dLat / 2) + cos(Math.toRadians(a.first)) * cos(Math.toRadians(b.first)) * sin(dLon / 2) * sin(dLon / 2)
      return 2 * r * asin(sqrt(h))
    }

    /** A state's or province's postal code in the countries that write one after a city ("AZ"), else empty. */
    fun codeOf(country: String, region: String): String = REGION_CODES[country.uppercase()]?.get(region.trim()).orEmpty()

    /** The postal codes people say after a city, as the site holds them (`apps/web/lib/communities/regions.ts`). */
    private val REGION_CODES: Map<String, Map<String, String>> =
      mapOf(
        "US" to
          mapOf(
            "Alabama" to "AL", "Alaska" to "AK", "Arizona" to "AZ", "Arkansas" to "AR", "California" to "CA", "Colorado" to "CO",
            "Connecticut" to "CT", "Delaware" to "DE", "District of Columbia" to "DC", "Florida" to "FL", "Georgia" to "GA",
            "Hawaii" to "HI", "Idaho" to "ID", "Illinois" to "IL", "Indiana" to "IN", "Iowa" to "IA", "Kansas" to "KS",
            "Kentucky" to "KY", "Louisiana" to "LA", "Maine" to "ME", "Maryland" to "MD", "Massachusetts" to "MA",
            "Michigan" to "MI", "Minnesota" to "MN", "Mississippi" to "MS", "Missouri" to "MO", "Montana" to "MT",
            "Nebraska" to "NE", "Nevada" to "NV", "New Hampshire" to "NH", "New Jersey" to "NJ", "New Mexico" to "NM",
            "New York" to "NY", "North Carolina" to "NC", "North Dakota" to "ND", "Ohio" to "OH", "Oklahoma" to "OK",
            "Oregon" to "OR", "Pennsylvania" to "PA", "Rhode Island" to "RI", "South Carolina" to "SC", "South Dakota" to "SD",
            "Tennessee" to "TN", "Texas" to "TX", "Utah" to "UT", "Vermont" to "VT", "Virginia" to "VA", "Washington" to "WA",
            "West Virginia" to "WV", "Wisconsin" to "WI", "Wyoming" to "WY",
          ),
        "CA" to
          mapOf(
            "Alberta" to "AB", "British Columbia" to "BC", "Manitoba" to "MB", "New Brunswick" to "NB",
            "Newfoundland and Labrador" to "NL", "Northwest Territories" to "NT", "Nova Scotia" to "NS", "Nunavut" to "NU",
            "Ontario" to "ON", "Prince Edward Island" to "PE", "Quebec" to "QC", "Québec" to "QC", "Saskatchewan" to "SK",
            "Yukon" to "YT",
          ),
        "AU" to
          mapOf(
            "Australian Capital Territory" to "ACT", "New South Wales" to "NSW", "Northern Territory" to "NT",
            "Queensland" to "QLD", "South Australia" to "SA", "Tasmania" to "TAS", "Victoria" to "VIC", "Western Australia" to "WA",
          ),
      )
  }
}

/** A person to reach, as the public page may show them: the short name and the public ways. */
data class Contact(val id: String, val shortName: String, val phone: String?, val email: String?, val instagram: String?, val discord: String?) {
  val reachable: Boolean get() = listOf(phone, email, instagram, discord).any { !it.isNullOrEmpty() }

  companion object {
    const val COLUMNS = "id,short_name,phone,email,instagram,discord"

    fun from(row: JsonObject) =
      Contact(row.text("id"), row.text("short_name"), row.textOrNull("phone"), row.textOrNull("email"), row.textOrNull("instagram"), row.textOrNull("discord"))

    /**
     * A stored number as it is read: shown as it was kept, but a North American number an older
     * build stored as bare digits ("+14084224279"), which is spaced.
     */
    fun shown(raw: String): String {
      val number = raw.trim()
      if (!number.startsWith("+1") || number.length != 12 || !number.drop(1).all(Char::isDigit)) return number
      val d = number.drop(2)
      return "+1 ${d.substring(0, 3)} ${d.substring(3, 6)} ${d.substring(6, 10)}"
    }
  }
}

/** `online_communities`, published, each with the people to ask where it is by invite. */
data class OnlineCommunity(
  val id: String,
  val name: String,
  val platform: String,
  val description: String,
  val url: String,
  val access: String,
  val tags: List<String>,
  val communityId: String?,
  val people: List<Contact>,
  val disclaimer: Boolean,
) {
  val isOpen: Boolean get() = access == "public"

  /** The platform as a reader knows it. */
  val platformName: String
    get() =
      when (platform) {
        "discord" -> "Discord"
        "whatsapp" -> "WhatsApp"
        "facebook" -> "Facebook"
        "reddit" -> "Reddit"
        else -> platform.replaceFirstChar { it.uppercase() }
      }

  /** What a request to join says, written for the reader to send as their own. */
  val requestWords: String get() = "Hello, I found $name on WikiSubmission and would like to join."

  /**
   * Where a request to join goes (`requestHref`): a message to the first of its people who can take
   * one, by WhatsApp for a WhatsApp group and by text otherwise, then by email, then on Instagram;
   * with none of them, the request comes to `contact`.
   */
  fun requestUrl(people: List<Contact>, contact: String): String {
    val words = java.net.URLEncoder.encode(requestWords, "UTF-8").replace("+", "%20")
    val subject = java.net.URLEncoder.encode("Joining $name", "UTF-8").replace("+", "%20")
    people.mapNotNull { it.phone }.firstOrNull { it.isNotEmpty() }?.let { phone ->
      return if (platform == "whatsapp") "https://wa.me/${phone.filter(Char::isDigit)}?text=$words"
      else "sms:${phone.filter { it.isDigit() || it == '+' }}?body=$words"
    }
    people.mapNotNull { it.email }.firstOrNull { it.isNotEmpty() }?.let { return "mailto:$it?subject=$subject&body=$words" }
    people.mapNotNull { it.instagram }.firstOrNull { it.isNotEmpty() }?.let { return "https://ig.me/m/${it.removePrefix("@")}" }
    return "mailto:$contact?subject=$subject&body=$words"
  }

  companion object {
    const val COLUMNS = "id,name,platform,description,url,access,tags,community_id,disclaimer,online_community_contacts(position,contacts(${Contact.COLUMNS}))"

    fun from(row: JsonObject): OnlineCommunity {
      val asks = (row["online_community_contacts"] as? JsonArray)?.mapNotNull { it as? JsonObject }.orEmpty()
      return OnlineCommunity(
        row.text("id"), row.text("name"), row.text("platform"), row.text("description"), row.text("url"), row.text("access"), row.strings("tags"),
        row.textOrNull("community_id"),
        asks.sortedBy { it.int("position") ?: 0 }.mapNotNull { (it["contacts"] as? JsonObject)?.let(Contact::from) }.filter { it.reachable },
        row.flag("disclaimer") ?: true,
      )
    }
  }
}

private fun JsonObject.value(name: String): JsonPrimitive? = this[name]?.takeIf { it !is JsonNull } as? JsonPrimitive

private fun JsonObject.text(name: String): String = value(name)?.contentOrNull.orEmpty()

private fun JsonObject.textOrNull(name: String): String? = value(name)?.contentOrNull

private fun JsonObject.int(name: String): Int? = value(name)?.intOrNull

private fun JsonObject.double(name: String): Double? = value(name)?.doubleOrNull

private fun JsonObject.flag(name: String): Boolean? = value(name)?.booleanOrNull

private fun JsonObject.strings(name: String): List<String> =
  when (val v: JsonElement? = this[name]) {
    is JsonArray -> v.mapNotNull { (it as? JsonPrimitive)?.contentOrNull }
    is JsonPrimitive -> v.contentOrNull?.let { runCatching { kotlinx.serialization.json.Json.parseToJsonElement(it).jsonArray.mapNotNull { e -> e.jsonPrimitive.contentOrNull } }.getOrNull() }.orEmpty()
    else -> emptyList()
  }
