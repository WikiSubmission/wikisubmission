package org.wikisubmission.android

import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.wikisubmission.android.features.notifications.Channels
import org.wikisubmission.android.features.notifications.Choices
import org.wikisubmission.android.features.notifications.Notifications
import org.wikisubmission.android.features.notifications.Message
import org.wikisubmission.android.features.notifications.NotifyGroup

class NotificationsTest {
  @Test
  fun anAccountsGroupsAreOnWhereNothingIsStored() {
    val read = Choices.of(listOf("notify.fasting" to JsonPrimitive(false), "notify.prayer.lead" to JsonPrimitive(15)))
    assertTrue(read.choices[NotifyGroup.Prayer]!!)
    assertFalse(read.choices[NotifyGroup.Fasting]!!)
    assertTrue(read.choices[NotifyGroup.Day]!!)
    assertFalse(read.paused)
    assertEquals(15, read.lead)
  }

  @Test
  fun theMasterSwitchOffIsAPause() {
    assertTrue(Choices.of(listOf("notify.all" to JsonPrimitive(false))).paused)
  }

  @Test
  fun aLeadTheContractDoesNotOfferIsTheDefault() {
    assertEquals(10, Choices.of(listOf("notify.prayer.lead" to JsonPrimitive(7))).lead)
  }

  @Test
  fun aGuestsSettingsGoAsOneWithEachStreamUnderItsGroup() {
    val choices = NotifyGroup.entries.associateWith { it != NotifyGroup.Day }
    val settings = Choices.guestSettings(choices, stream = { it != "notify.announcements" }, paused = true, lead = 5, midpoint = true)
    assertFalse(settings["notify.all"]!!.jsonPrimitive.boolean)
    assertTrue(settings["notify.prayer"]!!.jsonPrimitive.boolean)
    // The group is off, so its stream is too.
    assertFalse(settings["notify.day.verse"]!!.jsonPrimitive.boolean)
    // The group is on but the stream itself was turned off.
    assertFalse(settings["notify.announcements"]!!.jsonPrimitive.boolean)
    assertEquals(5, settings["notify.prayer.lead"]!!.jsonPrimitive.int)
    assertTrue(settings["practice.midpoint"]!!.jsonPrimitive.boolean)
  }

  @Test
  fun aMessageReadsAsTheWorkerSendsIt() {
    val message = Message.of(mapOf("key" to "prayer.noon:2026-10-12", "title" to "Noon prayer", "body" to "10m left", "stream" to "prayer.noon", "group" to "prayer", "path" to "/practices/prayer-times", "test" to "0"))!!
    assertEquals("prayer", message.group)
    assertEquals("/practices/prayer-times", message.path)
    assertNull(message.action)
  }

  @Test
  fun aMessageWithoutWordsIsNotShownAndAnUnknownGroupIsAnAnnouncement() {
    assertNull(Message.of(mapOf("body" to "x")))
    assertEquals("announcements", Message.of(mapOf("title" to "x", "group" to "nope", "path" to ""))!!.group)
    assertNull(Message.of(mapOf("title" to "x", "path" to ""))!!.path)
  }

  @Test
  fun anAccountsSoundIsOneOfTheAppsOrThePhones() {
    assertEquals("oud-reminder", Choices.of(listOf("notify.sound" to JsonPrimitive("oud-reminder"))).sound)
    assertNull(Choices.of(listOf("notify.sound" to JsonPrimitive("default"))).sound)
    assertNull(Choices.of(listOf("notify.sound" to JsonPrimitive("trumpet"))).sound)
    assertNull(Choices.of(emptyList()).sound)
  }

  @Test
  fun aGuestsSettingsCarryTheSoundAndThePhonesIsDefault() {
    val choices = NotifyGroup.entries.associateWith { true }
    assertEquals("gentle-daf", Choices.guestSettings(choices, { true }, false, 10, false, "gentle-daf")["notify.sound"]!!.jsonPrimitive.content)
    assertEquals("default", Choices.guestSettings(choices, { true }, false, 10, false, null)["notify.sound"]!!.jsonPrimitive.content)
  }

  @Test
  fun aSoundHasItsOwnChannelsAndThePhonesKeepsThePlainIds() {
    assertEquals("prayer", Channels.id("prayer", null))
    assertEquals("prayer.brass-chime", Channels.id("prayer", "brass-chime"))
    assertEquals(listOf("brass-chime", "courtyard-bell", "gentle-daf", "lantern-bells", "oud-and-bells", "oud-reminder"), Notifications.SOUNDS.map { it.id })
  }

  @Test
  fun emailsCountAsOnByTheirDefaultsUntilChosen() {
    assertEquals(2, Notifications.emailsOn(emptyMap()))
    assertEquals(3, Notifications.emailsOn(mapOf("email.prayer" to true)))
    assertEquals(0, Notifications.emailsOn(mapOf("email.announcements" to false, "email.account" to false)))
  }
}
