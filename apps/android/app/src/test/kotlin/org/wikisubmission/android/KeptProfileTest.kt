package org.wikisubmission.android

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.wikisubmission.android.features.account.Profile
import org.wikisubmission.android.features.account.Role
import org.wikisubmission.android.features.account.firstName
import org.wikisubmission.android.backend.AuthUser
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.JsonObject

/** The profile's copy on the phone shows for its own account alone. */
class KeptProfileTest {
  private val row = Json.parseToJsonElement("""{"display_name":"Test Reader","email":"t@example.com","role":"contributor","created_at":"2026-03-14T00:00:00+00:00"}""").jsonObject

  @Test fun theCopyReadsBackForItsOwner() {
    val profile = Profile.fromKept("u1", Profile.kept("u1", row))
    assertEquals("Test Reader", profile?.displayName)
    assertEquals(Role.Contributor, profile?.role)
  }

  @Test fun anotherAccountsCopyOrABrokenOneIsNone() {
    assertNull(Profile.fromKept("u2", Profile.kept("u1", row)))
    assertNull(Profile.fromKept("u1", "not json"))
    assertNull(Profile.fromKept("u1", null))
  }

  @Test fun theGreetingTakesAFirstNameButNeverAnAddress() {
    val named = Profile.from(row)
    assertEquals("Test", firstName(named, null))
    // A profile named from the email's own part, as one is when a provider sent no name.
    val unnamed = Profile.from(Json.parseToJsonElement("""{"display_name":"t","email":"t@example.com","role":"member"}""").jsonObject)
    assertNull(firstName(unnamed, AuthUser("u1", "t@example.com")))
    val google = AuthUser("u1", "t@example.com", userMetadata = JsonObject(mapOf("full_name" to JsonPrimitive("Amina Yusuf"))))
    assertEquals("Amina", firstName(unnamed, google))
  }
}
