package org.wikisubmission.android.features.communities

import java.text.Collator
import java.util.Locale
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.wikisubmission.android.backend.Tables

/**
 * A published row of `communities`, the fields a chooser needs, named as the iOS app's
 * `Community` names them.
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
) {
  /** What it is called: its own name, the locality only where it has none. */
  val city: String get() = name.ifEmpty { locality }

  /** The state beneath the city, or nothing where it only names the city again. */
  val state: String get() = if (region.equals(city, ignoreCase = true)) "" else region

  val countryName: String get() = Locale("", country).displayCountry.ifEmpty { country }

  /** The region's postal code in its country ("OH" for Ohio), or "" where it has none. */
  val regionCode: String get() = codeOf(country, region)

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

  /** Whether every word typed is in its name, city, region, country or its area's title. */
  fun matches(words: List<String>, area: String): Boolean {
    val text = listOf(name, city, region, countryName, country, area).joinToString(" ")
    return words.all { text.contains(it, ignoreCase = true) }
  }

  /** An area of `community_areas` or a vicinity of `community_vicinities`: its id and its title. */
  data class Named(val id: String, val title: String)

  /** The published communities with the areas and vicinities that group and name them. */
  data class Directory(val communities: List<Community>, val areas: List<Named>, val vicinities: List<Named>)

  companion object {
    private fun JsonObject.text(name: String) = this[name]?.let { runCatching { it.jsonPrimitive.contentOrNull }.getOrNull() }.orEmpty()

    fun from(row: JsonObject) =
      Community(
        id = row.text("id"),
        name = row.text("name"),
        locality = row.text("locality"),
        region = row.text("region"),
        country = row.text("country"),
        area = row.text("area"),
        vicinity = row.text("vicinity").ifEmpty { null },
        position = row["position"]?.let { runCatching { it.jsonPrimitive.intOrNull }.getOrNull() } ?: 0,
      )

    /** The directory as the iOS app's chooser reads it: published communities, the areas and the vicinities. */
    suspend fun directory(tables: Tables): Directory {
      fun named(rows: kotlinx.serialization.json.JsonArray) = rows.map { it.jsonObject }.map { Named(it.text("id"), it.text("title")) }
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
     * The areas as the chooser orders them with no city to measure from, as the iOS app's
     * `byNearness` does without one: the area holding the person's own community, then the area
     * holding `country` (the phone's region), then the areas' own order.
     */
    fun byNearness(all: List<Community>, areas: List<Named>, elsewhere: String, own: String?, country: String?): List<Pair<String, List<Community>>> =
      byArea(all, areas, elsewhere).withIndex().sortedWith(
        compareBy(
          { (_, group) -> if (group.second.any { it.id == own }) 0 else 1 },
          { (_, group) -> if (group.second.any { it.country.equals(country, ignoreCase = true) }) 0 else 1 },
          { (index, _) -> index },
        ),
      ).map { it.value }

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

    /** The postal codes people say after a city, as the site holds them (`apps/web/lib/communities/regions.ts`). */
    /** A state's or province's postal code in the countries that write one after a city ("AZ"), else empty. */
    fun codeOf(country: String, region: String): String = REGION_CODES[country.uppercase()]?.get(region.trim()).orEmpty()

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
