package org.wikisubmission.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.wikisubmission.android.features.account.Religion
import org.wikisubmission.android.features.communities.Community

/** The religions read as the database keeps them, and the communities named and ordered as on iOS. */
class ReligionCommunityTest {
  private fun community(id: String, name: String, region: String, country: String, area: String, vicinity: String? = null, position: Int = 0) =
    Community(id, name, name, region, country, area, vicinity, position)

  private val tucson = community("tucson", "Tucson", "Arizona", "US", "us")
  private val la = community("la", "Los Angeles", "California", "US", "us", "greater-la")
  private val oc = community("oc", "Orange County", "California", "US", "us", "greater-la")
  private val sf = community("sf", "San Francisco", "California", "US", "us")
  private val toronto = community("toronto", "Toronto", "Ontario", "CA", "canada")
  private val lagos = community("lagos", "Lagos", "Lagos", "NG", "nowhere")
  private val areas = listOf(Community.Named("canada", "Canada"), Community.Named("us", "United States"))

  @Test fun religionsReadInEitherSpelling() {
    assertEquals(Religion.AgnosticAtheist, Religion.of("agnostic-atheist"))
    assertEquals(Religion.Submitter, Religion.of("submitter"))
    assertNull(Religion.of("pastafarian"))
    assertNull(Religion.of(null))
  }

  @Test fun aCommunityIsNamedAsTheDashboardNamesIt() {
    assertEquals("Tucson, AZ", tucson.titled)
    assertEquals("Lagos", lagos.titled)
    assertEquals("California (Greater LA)", la.listedPlace(listOf(Community.Named("greater-la", "Greater LA"))))
    assertTrue(toronto.matches(listOf("ont", "tor"), "Canada"))
    assertFalse(toronto.matches(listOf("arizona"), "Canada"))
    assertFalse(la.matches(listOf("greater"), "United States"))
    assertTrue(la.matches(listOf("greater"), "United States", "Greater LA"))
  }

  @Test fun areasLeadWithTheOwnCommunityThenTheCountryThenElsewhereLast() {
    val all = listOf(tucson, toronto, lagos)
    assertEquals(listOf("Canada", "United States", "Elsewhere"), Community.byArea(all, areas, "Elsewhere").map { it.first })
    assertEquals(listOf("United States", "Canada", "Elsewhere"), Community.byNearness(all, areas, "Elsewhere", own = null, country = "US").map { it.first })
    assertEquals(listOf("Elsewhere", "United States", "Canada"), Community.byNearness(all, areas, "Elsewhere", own = "lagos", country = "US").map { it.first })
  }

  @Test fun theAreaThatStartsOpenIsTheOneNearestTheCity() {
    val held = listOf(Community.Area("canada", "Canada", listOf("CA")), Community.Area("us", "United States", listOf("US")))
    val all = listOf(tucson.copy(latitude = 32.22, longitude = -110.97), toronto.copy(latitude = 43.65, longitude = -79.38))
    fun home(own: String?, country: String?, place: Pair<Double, Double>?, rows: List<Community> = all) =
      Community.homeArea(Community.byNearness(rows, areas, "Elsewhere", own, country, place), held, own, country, place)
    val inToronto = 43.7 to -79.4
    // The city leads, whatever the phone's country; the person's own community leads both.
    assertEquals("canada", home(null, "US", inToronto))
    assertEquals("us", home("tucson", "CA", inToronto))
    assertEquals("us", home(null, "us", null))
    assertNull(home(null, "FR", null))
    // Communities with no coordinates are near nothing, so the country decides.
    assertEquals("us", home(null, "US", inToronto, listOf(tucson, toronto)))
  }

  @Test fun aVicinityStaysTogetherWithinItsState() {
    // San Francisco sorts between Los Angeles and Orange County by city, but Orange County is
    // filed under Los Angeles, the first city of their vicinity.
    assertEquals(listOf("Tucson", "Los Angeles", "Orange County", "San Francisco"), Community.byState(listOf(sf, oc, tucson, la)).map { it.city })
  }
}
