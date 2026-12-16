package org.wikisubmission.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.wikisubmission.android.app.LocalStore
import org.wikisubmission.android.features.practices.City
import org.wikisubmission.android.features.practices.PracticePlace

class CityTest {
  @get:Rule val folder = TemporaryFolder()

  private val tucson = PracticePlace("Tucson, AZ", 32.2226, -110.9747, "America/Phoenix")

  @Test
  fun namesAPlaceAsTheSiteAndIosDo() {
    assertEquals("Tucson, AZ", PracticePlace.name("Tucson", "Pima County", "Arizona", "United States", "US"))
    assertEquals("Toronto, ON", PracticePlace.name("Toronto", null, "Ontario", "Canada", "CA"))
    // A region with no code keeps its name; a place with no town is named by its district.
    assertEquals("Lahore, Punjab", PracticePlace.name("Lahore", null, "Punjab", "Pakistan", "PK"))
    assertEquals("Pima County, AZ", PracticePlace.name(null, "Pima County", "Arizona", "United States", "US"))
    // Only a region: the country stands beside it so the name is not bare.
    assertEquals("Arizona, United States", PracticePlace.name(null, null, "Arizona", "United States", "XX"))
    assertNull(PracticePlace.name(null, null, null, null, null))
  }

  @Test
  fun sameAsMeansTheSameNameWithinAKilometer() {
    assertTrue(tucson.sameAs(tucson.copy(latitude = 32.226)))
    assertFalse(tucson.sameAs(tucson.copy(latitude = 32.4)))
    assertFalse(tucson.sameAs(tucson.copy(label = "Tucson, Arizona")))
  }

  /** A first launch asks for the city unless the one kept follows this phone and still may. */
  @Test
  fun asksForTheCityAnAccountBroughtBack() {
    val city = City(LocalStore(folder.newFile("asked.json")))
    assertTrue(city.asked(allowed = true))
    city.keep(tucson)
    assertTrue(city.asked(allowed = false))
    city.keep(tucson, follows = true)
    assertTrue(city.asked(allowed = false))
    assertFalse(city.asked(allowed = true))
  }

  @Test
  fun keepsThePlaceAcrossLaunchesAndResetForgetsIt() {
    val file = folder.newFile("local.json")
    val city = City(LocalStore(file))
    city.keep(tucson, follows = true)
    assertNotNull(city.locatedAt.value)

    val again = City(LocalStore(file))
    assertEquals(tucson, again.place.value)
    assertTrue(again.follows.value)

    // Kept by hand: no longer following, and no time of a look.
    again.keep(tucson.copy(label = "Phoenix, AZ"), follows = false)
    assertFalse(again.follows.value)
    assertNull(again.locatedAt.value)

    // A place kept with follows left out keeps how it came.
    again.keep(tucson)
    assertFalse(again.follows.value)

    again.pending = true
    again.reset()
    val fresh = City(LocalStore(file))
    assertNull(fresh.place.value)
    assertFalse(fresh.follows.value)
    assertFalse(fresh.pending)
  }
}
