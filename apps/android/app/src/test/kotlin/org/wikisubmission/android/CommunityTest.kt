package org.wikisubmission.android

import java.time.Instant
import java.time.ZoneId
import java.util.Locale
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.wikisubmission.android.features.communities.Community
import org.wikisubmission.android.features.communities.Community.Meetup
import org.wikisubmission.android.features.communities.Contact
import org.wikisubmission.android.features.communities.OnlineCommunity
import org.wikisubmission.android.features.communities.soonest

/** The communities' rules, as the iOS app's tests and the site hold them. */
class CommunityTest {
  @Before fun american() {
    Locale.setDefault(Locale.US)
  }

  private val phoenix = ZoneId.of("America/Phoenix")

  @Test fun schedulesSayHowAGatheringFalls() {
    val today = "2026-12-11"
    assertEquals("Every Friday", Meetup(5, "13:00:00").schedule(today))
    assertEquals("Every day", Meetup(0, "05:00:00", repeats = Meetup.Repeat.Daily).schedule(today))
    assertEquals("Every other Tuesday", Meetup(2, "19:00:00", repeats = Meetup.Repeat.Fortnightly).schedule(today))
    assertEquals("First Saturday of the month", Meetup(6, "10:00:00", repeats = Meetup.Repeat.Monthly, nth = 1).schedule(today))
    assertEquals("Last Sunday of the month", Meetup(0, "10:00:00", repeats = Meetup.Repeat.Monthly, nth = -1).schedule(today))
    assertEquals("Every Sunday from December 20", Meetup(0, "10:00:00", fromDate = "2026-12-20").schedule(today))
    assertEquals("Saturday, December 19", Meetup(6, "10:00:00", onDate = "2026-12-19", repeats = Meetup.Repeat.Once).schedule(today))
    assertEquals("Friday, January 1, 2027", Meetup(5, "10:00:00", onDate = "2027-01-01", repeats = Meetup.Repeat.Once).schedule(today))
  }

  @Test fun timesAndSunWords() {
    assertEquals("1:00 PM to 3:00 PM", Meetup(5, "13:00:00", endsAt = "15:00:00").times.replace('\u202f', ' '))
    assertEquals("At sunset", Meetup.sunWords("sunset", 0))
    assertEquals("1 hour before sunrise", Meetup.sunWords("sunrise", -60))
    assertEquals("1 hour 15 minutes after sunset", Meetup.sunWords("sunset", 75))
    assertEquals("12:00 PM and 1:00 PM", Meetup.listed(listOf("12:00 PM", "1:00 PM")))
  }

  @Test fun fallsByItsRepeat() {
    val fortnight = Meetup(2, "19:00:00", repeats = Meetup.Repeat.Fortnightly, fromDate = "2026-12-01")
    assertTrue(fortnight.falls("2026-12-15"))
    assertFalse(fortnight.falls("2026-12-08"))
    val last = Meetup(0, "10:00:00", repeats = Meetup.Repeat.Monthly, nth = -1)
    assertTrue(last.falls("2026-12-27"))
    assertFalse(last.falls("2026-12-20"))
  }

  @Test fun nextIsTodayUntilItEnds() {
    // Friday, December 11, 2026, 1:30 PM in Phoenix: under way until three.
    val now = Instant.parse("2026-12-11T20:30:00Z")
    val friday = Meetup(5, "13:00:00", endsAt = "15:00:00")
    assertEquals("2026-12-11", friday.nextDate(phoenix, now))
    assertEquals("2026-12-18", Meetup(5, "13:00:00").nextDate(phoenix, now))
    assertNull(Meetup(3, "10:00:00", onDate = "2026-12-09", repeats = Meetup.Repeat.Once).nextDate(phoenix, now))
  }

  @Test fun untilWordsCount() {
    val now = Instant.parse("2026-12-11T20:00:00Z")
    assertEquals("Now", Meetup.untilWords(now, now, phoenix, false))
    assertEquals("In 5 minutes", Meetup.untilWords(now.plusSeconds(300), now, phoenix, false))
    assertEquals("Next in 3 hours", Meetup.untilWords(now.plusSeconds(3 * 3600), now, phoenix, true))
    assertEquals("In 3 days", Meetup.untilWords(now.plusSeconds(3 * 86400), now, phoenix, false))
    assertEquals("In 3 weeks", Meetup.untilWords(now.plusSeconds(21 * 86400), now, phoenix, false))
  }

  @Test fun soonestFirstAndPassedDatesGone() {
    val now = Instant.parse("2026-12-11T20:30:00Z")
    val sunday = listOf(Meetup(0, "10:00:00"))
    val friday = listOf(Meetup(5, "13:00:00", endsAt = "15:00:00"))
    val gone = listOf(Meetup(3, "10:00:00", onDate = "2026-12-09", repeats = Meetup.Repeat.Once))
    assertEquals(listOf(friday, sunday), soonest(listOf(sunday, gone, friday), phoenix, now).map { it.first })
  }

  @Test fun addressesSetLineByLine() {
    assertEquals(listOf("123 Main St", "Van Nuys, CA 91411", "USA"), Community.Location.lines("123 Main St, Van Nuys, CA 91411, USA"))
    assertEquals(listOf("Tucson, AZ"), Community.Location.lines("Tucson, AZ"))
  }

  @Test fun readsAGatheringRow() {
    val row =
      Json.parseToJsonElement(
        """{"weekday":5,"starts_at":"13:00:00","ends_at":null,"notes":"","kind":null,"on_date":null,"name":null,"tags":["Arabic"],"repeat":"weekly","nth":null,"from_date":null,"position":0,"url":null,"sun":"moonrise","sun_offset":5,"locations":{"id":"l1","name":"Hall","address":"1 Way, Tucson, AZ 85701, USA","latitude":32.2,"longitude":-110.9,"approximate":false}}""",
      ).jsonObject
    val m = Meetup.from(row)!!
    assertEquals(listOf("Arabic"), m.tags)
    // An event this build does not know reads as a start on the clock.
    assertNull(m.sun)
    assertEquals("Friday prayer", m.title(emptyList()))
    assertEquals("l1", m.location?.id)
  }

  @Test fun nearAndAlsoNear() {
    val tucson = Community("tucson", "Tucson", "Tucson", "Arizona", "US", "united_states", null, 0, latitude = 32.22, longitude = -110.97)
    val phoenix = Community("phoenix", "Phoenix", "Phoenix", "Arizona", "US", "united_states", null, 1, latitude = 33.45, longitude = -112.07)
    val boston = Community("boston", "Boston", "Boston", "Massachusetts", "US", "united_states", null, 2, latitude = 42.36, longitude = -71.06)
    val toronto = Community("toronto", "Toronto", "Toronto", "Ontario", "CA", "canada", null, 0, latitude = 43.65, longitude = -79.38)
    assertEquals(listOf("tucson", "phoenix"), Community.near(listOf(boston, phoenix, tucson), 32.2 to -110.9).map { it.id })
    assertEquals(listOf("phoenix", "boston"), Community.alsoNear(listOf(tucson), listOf(tucson, boston, phoenix, toronto)).map { it.id })
    // A vicinity's foot is read from the nearest of its places and names none of them.
    assertEquals(listOf("phoenix"), Community.alsoNear(listOf(tucson, boston), listOf(tucson, boston, phoenix, toronto)).map { it.id })
    assertEquals(emptyList<String>(), Community.alsoNear(emptyList(), listOf(tucson)).map { it.id })
  }

  @Test fun vicinityWhere() {
    val la = Community("la", "Los Angeles", "Los Angeles", "California", "US", "united_states", "greater-los-angeles", 0)
    val oc = Community("oc", "Orange County", "Irvine", "California", "US", "united_states", "greater-los-angeles", 0)
    assertEquals("Los Angeles and Orange County, CA", Community.vicinityWhere(listOf(la, oc)))
  }

  @Test fun aVicinityIsToldFromACommunityByTheRows() {
    val greater = Community.Vicinity("greater-los-angeles", "Greater Los Angeles", null)
    val la = Community("la", "Los Angeles", "Los Angeles", "California", "US", "united_states", "greater-los-angeles", 0)
    val upstate = Community("upstate-new-york", "Upstate New York", "", "New York", "US", "united_states", null, 0)
    assertTrue(Community.isVicinity("greater-los-angeles", listOf(greater), emptyList()))
    assertTrue(Community.isVicinity("greater-los-angeles", emptyList(), listOf(la, upstate)))
    assertFalse(Community.isVicinity("upstate-new-york", listOf(greater), listOf(la, upstate)))
  }

  @Test fun requestsGoToThePeopleFirst() {
    val group = OnlineCommunity("g", "Readers", "whatsapp", "", "", "invite", emptyList(), null, emptyList(), true)
    val person = Contact("c", "Sam", "+1 520 555 0100", null, null, null)
    assertTrue(group.requestUrl(listOf(person), "us@example.org").startsWith("https://wa.me/15205550100?text="))
    assertTrue(group.requestUrl(emptyList(), "us@example.org").startsWith("mailto:us@example.org?subject="))
    assertEquals("+1 408 422 4279", Contact.shown("+14084224279"))
  }

  @Test
  fun aStartBySunsetMovesWithTheSunAtThePlace() {
    val zone = java.time.ZoneId.of("America/Phoenix")
    val tucson = 32.2226 to -110.9747
    val meetup = Meetup(5, "17:30:00", repeats = Meetup.Repeat.Daily, sun = "sunset", sunOffset = -30)
    val winter = meetup.sunStart(java.time.LocalDate.of(2026, 12, 21), zone, tucson)!!.atZone(zone)
    val summer = meetup.sunStart(java.time.LocalDate.of(2026, 6, 21), zone, tucson)!!.atZone(zone)
    // Half an hour before sunset: about 4:53 PM in December, about 7:03 PM in June.
    assertEquals(16, winter.hour)
    assertEquals(19, summer.hour)
    val morning = java.time.ZonedDateTime.of(2026, 12, 21, 9, 0, 0, 0, zone).toInstant()
    val (starts, ends) = meetup.next(zone, morning, tucson)!!
    assertEquals(winter.toInstant(), starts)
    assertEquals(null, ends)
    // Without a place, the time kept when it was saved stands.
    assertEquals(17, meetup.next(zone, morning)!!.first.atZone(zone).hour)
    assertEquals(null, Meetup(5, "13:00:00").sunStart(java.time.LocalDate.of(2026, 12, 21), zone, tucson))
  }

  @Test
  fun aPacksTablesReadAsTheNetworkEmbedsThem() {
    fun rows(text: String) = kotlinx.serialization.json.Json.parseToJsonElement(text) as kotlinx.serialization.json.JsonArray
    val communities = rows("""[{"id":"tucson","name":"Tucson","published":true,"time_zone":"America/Phoenix"},{"id":"quiet","name":"Quiet","published":true,"time_zone":""}]""")
    val meetups = rows("""[{"community_id":"tucson","weekday":5,"starts_at":"13:00:00","location_id":"m1"},{"community_id":"tucson","weekday":0,"starts_at":"10:00:00","location_id":null}]""")
    val places = rows("""[{"id":"m1","name":"Masjid","address":"739 E 6th St"}]""")
    val embedded = org.wikisubmission.android.offline.PackedCommunities.embedded(communities, meetups, places)
    val tucson = org.wikisubmission.android.features.communities.Community.from(embedded[0] as kotlinx.serialization.json.JsonObject)
    assertEquals(2, tucson.meetups.size)
    assertEquals("Masjid", tucson.meetups.first { it.weekday == 5 }.location?.name)
    assertEquals(null, tucson.meetups.first { it.weekday == 0 }.location)
    assertTrue(org.wikisubmission.android.features.communities.Community.from(embedded[1] as kotlinx.serialization.json.JsonObject).meetups.isEmpty())
  }
}
