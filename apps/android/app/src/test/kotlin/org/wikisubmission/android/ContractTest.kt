package org.wikisubmission.android

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test
import org.wikisubmission.android.features.assistant.AiText
import org.wikisubmission.android.features.assistant.AssistantClient
import org.wikisubmission.android.features.notifications.Notifications
import org.wikisubmission.android.features.quran.Translation
import org.wikisubmission.android.offline.Packs

/**
 * The values the app copies from the shared contract, held to `contract.gen.json`, which
 * `scripts/contract.mjs` writes from the contract's own source, as the iOS app's `ContractTests`
 * read it: a change there the app has not taken fails here.
 */
class ContractTest {
  private val contract =
    Json.parseToJsonElement(Repository.text("packages/db/supabase/functions/_shared/contract/contract.gen.json")).jsonObject

  private fun JsonObject.strings(key: String) = getValue(key).jsonArray.map { it.jsonPrimitive.content }

  @Test fun `the packs, their order and the tables each carries`() {
    val packs = contract.getValue("packs").jsonObject
    assertEquals(packs.getValue("format").jsonPrimitive.int, Packs.FORMAT)
    assertEquals(packs.strings("ids"), Packs.TAKEN)
    val tables = packs.getValue("tables").jsonObject.mapValues { (_, list) -> list.jsonArray.map { it.jsonPrimitive.content }.toSet() }
    assertEquals(tables, Packs.TABLES)
  }

  @Test fun `the notification keys, leads, sounds and the streams off by default`() {
    val n = contract.getValue("notifications").jsonObject
    assertEquals(n.getValue("master").jsonPrimitive.content, Notifications.MASTER)
    assertEquals(n.getValue("lead").jsonPrimitive.content, Notifications.LEAD)
    assertEquals(n.getValue("sound").jsonPrimitive.content, Notifications.SOUND)
    assertEquals(n.getValue("leads").jsonArray.map { it.jsonPrimitive.int }, Notifications.LEADS)
    assertEquals(n.getValue("sounds").jsonArray.map { it.jsonObject.getValue("id").jsonPrimitive.content }, Notifications.SOUNDS.map { it.id })
    val off = n.getValue("streams").jsonArray.map { it.jsonObject }
      .filter { !it.getValue("default").jsonPrimitive.boolean }
      .map { "notify.${it.getValue("key").jsonPrimitive.content}" }
      .toSet()
    assertEquals(off, Notifications.OFF_BY_DEFAULT)
  }

  @Test fun `a guest's chat sends the turns the service reads`() {
    val chat = contract.getValue("chat").jsonObject
    assertEquals(chat.getValue("maxTurns").jsonPrimitive.int, AssistantClient.MAX_TURNS)
    assertEquals(chat.getValue("maxTurnChars").jsonPrimitive.int, AssistantClient.MAX_TURN_CHARS)
    assertEquals(chat.getValue("maxVerseCards").jsonPrimitive.int, AiText.MAX_VERSE_CARDS)
    assertEquals(chat.strings("verseLanguages").toSet(), Translation.entries.map { it.column }.toSet())
  }
}
