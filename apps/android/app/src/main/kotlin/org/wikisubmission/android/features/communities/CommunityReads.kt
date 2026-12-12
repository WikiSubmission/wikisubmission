package org.wikisubmission.android.features.communities

import java.time.ZoneId
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.wikisubmission.android.backend.Tables
import org.wikisubmission.android.offline.PackedCommunities

/**
 * The communities as the public reads them: the published communities with their gatherings and
 * places, the areas, kinds and vicinities that group and name them, the counts a card shows, the
 * people to reach and the groups online. The communities, their places, the groups and the areas
 * and kinds come from the phone's copy of the packs where it is held (`packed`), as on iOS, and
 * from the network where it is not; the people to reach and the vicinities are read online alone.
 * What it reads last is held for the session, so a screen opened again draws at once.
 */
class CommunityReads(
  private val tables: Tables,
  private val packed: PackedCommunities? = null,
  private val zoneAt: suspend (Double, Double) -> String,
) {
  /** The areas, kinds, vicinities and counts, as last read. */
  data class Reference(
    val areas: List<Community.Area> = emptyList(),
    val kinds: List<Community.Named> = emptyList(),
    val vicinities: List<Community.Vicinity> = emptyList(),
    val contactCounts: Map<String, Int> = emptyMap(),
    val locationCounts: Map<String, Int> = emptyMap(),
  ) {
    val named: List<Community.Named> get() = areas.map { Community.Named(it.id, it.title) }
  }

  private val held = MutableStateFlow(Reference())
  val reference: StateFlow<Reference> = held

  /** The published communities and the groups online, as last read. */
  var communities: List<Community>? = null
    private set
  var online: List<OnlineCommunity>? = null
    private set

  /** Every published community, with the reference read beside it. */
  suspend fun published(): List<Community> = coroutineScope {
    val reference = async { runCatching { readReference() } }
    val rows =
      packed?.communities()?.map { Community.from(it.jsonObject) } ?: tables.rows(
        "communities",
        "select" to Community.COLUMNS,
        "published" to "eq.true",
        "order" to "position,name",
        "community_meetups.order" to "on_date.asc.nullsfirst,weekday,starts_at",
      ).map { Community.from(it.jsonObject) }
    reference.await()
    rows.also { communities = it }
  }

  /** The groups online, each with the people to ask. */
  suspend fun groups(): List<OnlineCommunity> {
    val held = packed?.online()
    if (held != null) {
      // The people to ask are not in the pack: read online beside it, and left out with no connection.
      val asks =
        runCatching { tables.rows("online_community_contacts", "select" to "online_id,position,contacts(${Contact.COLUMNS})", "order" to "position") }.getOrDefault(JsonArray(emptyList()))
      val by = asks.groupBy { it.jsonObject["online_id"]?.jsonPrimitive?.contentOrNull }
      return held.map { row ->
        val o = row.jsonObject
        OnlineCommunity.from(JsonObject(o + ("online_community_contacts" to JsonArray(by[o["id"]?.jsonPrimitive?.contentOrNull].orEmpty()))))
      }.also { online = it }
    }
    return tables.rows("online_communities", "select" to OnlineCommunity.COLUMNS, "published" to "eq.true", "order" to "position,name")
      .map { OnlineCommunity.from(it.jsonObject) }
      .also { online = it }
  }

  /** One published community as the database holds it now; null where it is not published. */
  suspend fun one(id: String): Community? =
    tables.rows(
      "communities",
      "select" to Community.COLUMNS,
      "id" to "eq.$id",
      "published" to "eq.true",
      "community_meetups.order" to "on_date.asc.nullsfirst,weekday,starts_at",
    ).firstOrNull()?.jsonObject?.let(Community::from)

  /** The id of the published community that answers to `id`: its own, else the one holding it among its other ids. */
  fun own(id: String, all: List<Community>): String =
    if (all.any { it.id == id }) id else all.firstOrNull { id in it.aliases }?.id ?: id

  /** The places a community gathers, in its order; from the database itself where `fresh`, as after an edit. */
  suspend fun places(id: String, fresh: Boolean = false): List<Community.Location> =
    ((if (fresh) null else packed?.places(id)) ?: tables.rows("community_locations", "select" to "position,locations(${Community.Location.COLUMNS})", "community_id" to "eq.$id", "order" to "position"))
      .mapNotNull { (it.jsonObject["locations"] as? JsonObject)?.let(Community.Location::from) }

  /** The people to reach in the communities named, in each one's order, with the community each answers for. */
  suspend fun contacts(ids: List<String>): List<Pair<String, Contact>> {
    if (ids.isEmpty()) return emptyList()
    return tables.rows(
      "community_contacts",
      "select" to "community_id,position,contacts(${Contact.COLUMNS})",
      "community_id" to "in.(${ids.joinToString(",")})",
      "order" to "position,contact_id",
    ).mapNotNull { row ->
      val o = row.jsonObject
      val contact = (o["contacts"] as? JsonObject)?.let(Contact::from) ?: return@mapNotNull null
      (o["community_id"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null) to contact
    }
  }

  /** The people to ask of a group online, as they stand now. */
  suspend fun groupPeople(id: String): List<Contact> =
    tables.rows("online_community_contacts", "select" to "position,contacts(${Contact.COLUMNS})", "online_id" to "eq.$id", "order" to "position")
      .mapNotNull { (it.jsonObject["contacts"] as? JsonObject)?.let(Contact::from) }
      .filter { it.reachable }

  /** The community a group is based in: its city and picture. */
  suspend fun based(id: String): Pair<String, String?>? =
    tables.rows("communities", "select" to "name,locality,image_url", "id" to "eq.$id", "limit" to "1").firstOrNull()?.jsonObject?.let { o ->
      fun text(name: String) = o[name]?.jsonPrimitive?.contentOrNull.orEmpty()
      text("name").ifEmpty { text("locality") } to text("image_url").ifEmpty { null }
    }

  /** A community's clock: the one kept, else the one its coordinates fall in. */
  suspend fun clock(community: Community): ZoneId? {
    community.timeZone.ifEmpty { null }?.let { kept -> runCatching { ZoneId.of(kept) }.getOrNull()?.let { return it } }
    val lat = community.latitude ?: return null
    val lon = community.longitude ?: return null
    return runCatching { ZoneId.of(zoneAt(lat, lon)) }.getOrNull()
  }

  /** Reads the areas, kinds, vicinities and counts, keeping what it held for any that fails. */
  private suspend fun readReference() = coroutineScope {
    val areas = async {
      runCatching {
        (packed?.areas() ?: tables.rows("community_areas", "select" to "id,title,position,countries", "order" to "position,id")).map { row ->
          val o = row.jsonObject
          Community.Area(
            o["id"]?.jsonPrimitive?.contentOrNull.orEmpty(),
            o["title"]?.jsonPrimitive?.contentOrNull.orEmpty(),
            runCatching { o["countries"]?.jsonArray?.mapNotNull { it.jsonPrimitive.contentOrNull } }.getOrNull(),
          )
        }
      }.getOrNull()
    }
    val kinds = async {
      runCatching {
        (packed?.kinds() ?: tables.rows("community_meetup_kinds", "select" to "id,title", "order" to "position,id")).map { row ->
          val o = row.jsonObject
          Community.Named(o["id"]?.jsonPrimitive?.contentOrNull.orEmpty(), o["title"]?.jsonPrimitive?.contentOrNull.orEmpty())
        }
      }.getOrNull()
    }
    val vicinities = async {
      runCatching {
        tables.rows("community_vicinities", "select" to "id,title,position,image_url", "order" to "position,id").map { row ->
          val o = row.jsonObject
          Community.Vicinity(o["id"]?.jsonPrimitive?.contentOrNull.orEmpty(), o["title"]?.jsonPrimitive?.contentOrNull.orEmpty(), o["image_url"]?.jsonPrimitive?.contentOrNull)
        }
      }.getOrNull()
    }
    val people = async {
      runCatching {
        tables.rows("community_contacts", "select" to "community_id,contacts(phone,email,instagram,discord)").mapNotNull { row ->
          val o = row.jsonObject
          val ways = o["contacts"] as? JsonObject ?: return@mapNotNull null
          val reachable = listOf("phone", "email", "instagram", "discord").any { !ways[it]?.jsonPrimitive?.contentOrNull.isNullOrEmpty() }
          if (reachable) o["community_id"]?.jsonPrimitive?.contentOrNull else null
        }.groupingBy { it }.eachCount()
      }.getOrNull()
    }
    val places = async {
      packed?.placeCounts() ?: runCatching {
        tables.rows("community_locations", "select" to "community_id").mapNotNull { it.jsonObject["community_id"]?.jsonPrimitive?.contentOrNull }.groupingBy { it }.eachCount()
      }.getOrNull()
    }
    val was = held.value
    held.value =
      Reference(
        areas.await() ?: was.areas,
        kinds.await() ?: was.kinds,
        vicinities.await() ?: was.vicinities,
        people.await() ?: was.contactCounts,
        places.await() ?: was.locationCounts,
      )
  }
}
