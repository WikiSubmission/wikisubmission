package org.wikisubmission.android

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.wikisubmission.android.features.account.Profile
import org.wikisubmission.android.features.account.Role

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
}
