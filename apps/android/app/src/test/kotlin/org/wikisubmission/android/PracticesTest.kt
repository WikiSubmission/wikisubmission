package org.wikisubmission.android

import java.io.File
import java.time.Instant
import java.time.LocalDate
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.double
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.wikisubmission.android.features.practices.FastingMonth
import org.wikisubmission.android.features.practices.PracticePlace
import org.wikisubmission.android.features.practices.PrayerDay
import org.wikisubmission.android.features.practices.PrayerEvent
import org.wikisubmission.android.features.practices.PrayerSchedule
import org.wikisubmission.android.features.practices.Qibla

/**
 * The practices held to the site's references (`packages/practices`): the schedules its tests name
 * to the minute, and the first and last fasts of `first-fasts.json`, which the iOS app's tests read too.
 */
class PracticesTest {
  private val mecca = PracticePlace("Mecca", 21.4225, 39.8262, "Asia/Riyadh")
  private val london = PracticePlace("London", 51.5074, -0.1278, "Europe/London")

  private fun times(place: PracticePlace, day: String, midpoint: Boolean = false) =
    PrayerSchedule.of(place, LocalDate.parse(day), midpoint)!!.times.mapValues { it.value.toString() }

  @Test fun meccasDayIsTheSites() {
    assertEquals(
      mapOf(
        PrayerEvent.Dawn to "2026-03-15T02:16:00Z",
        PrayerEvent.Sunrise to "2026-03-15T03:30:00Z",
        PrayerEvent.Noon to "2026-03-15T09:31:00Z",
        PrayerEvent.Afternoon to "2026-03-15T12:54:00Z",
        PrayerEvent.Sunset to "2026-03-15T15:30:00Z",
        PrayerEvent.Night to "2026-03-15T16:44:00Z",
      ),
      times(mecca, "2026-03-15"),
    )
  }

  @Test fun londonsJuneNightKeepsASeventhOfTheNight() {
    assertEquals(
      mapOf(
        PrayerEvent.Dawn to "2026-06-21T02:40:00Z",
        PrayerEvent.Sunrise to "2026-06-21T03:43:00Z",
        PrayerEvent.Noon to "2026-06-21T12:03:00Z",
        PrayerEvent.Afternoon to "2026-06-21T16:25:00Z",
        PrayerEvent.Sunset to "2026-06-21T20:22:00Z",
        PrayerEvent.Night to "2026-06-21T21:25:00Z",
      ),
      times(london, "2026-06-21"),
    )
  }

  @Test fun theMidpointMovesTheAfternoonAlone() {
    val shadow = times(mecca, "2026-03-15")
    val midpoint = PrayerSchedule.of(mecca, LocalDate.parse("2026-03-15"), midpoint = true)!!.times
    val half = (midpoint.getValue(PrayerEvent.Noon).toEpochMilli() + midpoint.getValue(PrayerEvent.Sunset).toEpochMilli()) / 2
    assertTrue(Math.abs(midpoint.getValue(PrayerEvent.Afternoon).toEpochMilli() - half) <= 60_000)
    assertEquals(shadow - PrayerEvent.Afternoon, midpoint.mapValues { it.value.toString() } - PrayerEvent.Afternoon)
  }

  @Test fun theDayStandsAsTheSiteSaysIt() {
    val day = { at: String -> PrayerDay.of(mecca, Instant.parse(at), midpoint = false)!! }
    val beforeDawn = day("2026-03-15T01:00:00Z")
    assertEquals(PrayerEvent.Night, beforeDawn.current?.event)
    assertEquals(PrayerEvent.Dawn, beforeDawn.next?.event)
    val atDawn = day("2026-03-15T02:30:00Z")
    assertEquals(PrayerEvent.Dawn, atDawn.current?.event)
    assertEquals(PrayerEvent.Noon, atDawn.next?.event)
    assertEquals(PrayerEvent.Sunrise, atDawn.upcoming?.event)
    val afterSunrise = day("2026-03-15T05:00:00Z")
    assertEquals(PrayerEvent.Sunrise, afterSunrise.current?.event)
    val evening = day("2026-03-15T20:00:00Z")
    assertEquals(PrayerEvent.Night, evening.current?.event)
    assertEquals(PrayerEvent.Dawn, evening.next?.event)
    assertTrue(evening.nextIsTomorrow)
  }

  @Test fun theFirstAndLastFastsAreTheSites() {
    val fixture = Json.parseToJsonElement(File("../../../packages/practices/src/first-fasts.json").readText()).jsonObject
    val cities =
      fixture.getValue("cities").jsonArray.associate {
        val o = it.jsonObject
        val label = o.getValue("label").jsonPrimitive.content
        label to PracticePlace(label, o.getValue("latitude").jsonPrimitive.double, o.getValue("longitude").jsonPrimitive.double, o.getValue("timeZone").jsonPrimitive.content)
      }
    val cases = fixture.getValue("cases").jsonArray
    assertTrue(cases.isNotEmpty())
    for (each in cases) {
      val o = each.jsonObject
      val city = cities.getValue(o.getValue("city").jsonPrimitive.content)
      val years = o.getValue("years").jsonPrimitive.int
      val month = FastingMonth.of(city, years)!!
      assertEquals("${city.label}, $years: first fast", o.getValue("first").jsonPrimitive.content, month.first.toString())
      assertEquals("${city.label}, $years: last fast", o.getValue("last").jsonPrimitive.content, month.last.toString())
    }
  }

  @Test fun theQiblaPointsAsOnTheSite() {
    val denver = PracticePlace("Denver, CO", 39.7392, -104.9903, "America/Denver")
    assertEquals(Qibla.Method.NorthAmerica, Qibla.method(null, denver))
    assertEquals(Qibla.Method.Worldwide, Qibla.method(null, london))
    assertEquals(Qibla.Method.Worldwide, Qibla.method("worldwide", denver))
    assertEquals(118, Qibla.bearing(london, Qibla.Method.Worldwide).toInt())
    assertEquals(2, Qibla.point(94.0))
  }
}
