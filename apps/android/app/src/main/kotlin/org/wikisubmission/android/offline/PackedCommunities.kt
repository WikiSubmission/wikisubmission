package org.wikisubmission.android.offline

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/**
 * The communities from the phone's copy of the `communities` and `community-reference` packs, in
 * the shapes the network's reads give, as the iOS app's `Community.published` reads its store: each
 * community with its meetups embedded and each meetup with its place. Every column the pack carries
 * is read, not a list, so a copy from before a column came still reads. Null where the pack is not
 * held or the read fails, so the network answers. The people to reach are not in the pack.
 */
class PackedCommunities(private val store: ContentStore, private val packs: Packs) {
  /** The published communities, in the order the network gives them, each with `community_meetups`. */
  suspend fun communities(): JsonArray? =
    read(COMMUNITIES) {
      val communities = store.rows("communities", "select * from communities where published = 1 order by position, name")
      val meetups = store.rows("community_meetups", "select * from community_meetups order by on_date, weekday, starts_at, id")
      val places = store.rows("locations", "select * from locations")
      embedded(communities, meetups, places)
    }

  /** A community's places in its order, each as `{"locations": {...}}`, as the network embeds them. */
  suspend fun places(id: String): JsonArray? =
    read(COMMUNITIES) {
      val links = store.rows("community_locations", "select * from community_locations where community_id = ? order by position", listOf(id))
      val places = store.rows("locations", "select * from locations").associateBy { it.jsonObject["id"]?.jsonPrimitive?.contentOrNull }
      JsonArray(links.map { link -> JsonObject(mapOf("locations" to (places[link.jsonObject["location_id"]?.jsonPrimitive?.contentOrNull] ?: JsonNull))) })
    }

  /** How many places each community lists, by its id. */
  suspend fun placeCounts(): Map<String, Int>? =
    read(COMMUNITIES) {
      store.rows("community_locations", "select community_id from community_locations")
        .mapNotNull { it.jsonObject["community_id"]?.jsonPrimitive?.contentOrNull }
        .groupingBy { it }
        .eachCount()
    }

  /** The published groups online, without the people to ask, which are read online beside them. */
  suspend fun online(): JsonArray? = read(COMMUNITIES) { store.rows("online_communities", "select * from online_communities where published = 1 order by position, name") }

  /** The areas of the world, in their order. */
  suspend fun areas(): JsonArray? = read(REFERENCE) { store.rows("community_areas", "select id, title, position, countries from community_areas order by position, id") }

  /** The kinds of gathering, in their order. */
  suspend fun kinds(): JsonArray? = read(REFERENCE) { store.rows("community_meetup_kinds", "select id, title, position from community_meetup_kinds order by position, id") }

  private suspend fun <T> read(pack: String, run: () -> T): T? =
    withContext(Dispatchers.IO) { if (packs.holds(pack)) runCatching(run).getOrNull() else null }

  companion object {
    const val COMMUNITIES = "communities"
    const val REFERENCE = "community-reference"

    /**
     * Each community with its meetups under `community_meetups`, and each meetup with its place
     * under `locations` (null where it names none), as PostgREST embeds them.
     */
    fun embedded(communities: JsonArray, meetups: JsonArray, places: JsonArray): JsonArray {
      val place = places.associateBy { it.jsonObject["id"]?.jsonPrimitive?.contentOrNull }
      val gathered = mutableMapOf<String, MutableList<JsonObject>>()
      for (row in meetups) {
        val o = row.jsonObject
        val community = o["community_id"]?.jsonPrimitive?.contentOrNull ?: continue
        val at = o["location_id"]?.jsonPrimitive?.contentOrNull?.let { place[it] } ?: JsonNull
        gathered.getOrPut(community) { mutableListOf() } += JsonObject(o + ("locations" to at))
      }
      return JsonArray(
        communities.map { row ->
          val o = row.jsonObject
          JsonObject(o + ("community_meetups" to JsonArray(gathered[o["id"]?.jsonPrimitive?.contentOrNull].orEmpty())))
        },
      )
    }
  }
}
