package org.wikisubmission.android

import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import okio.Buffer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.wikisubmission.android.backend.Auth
import org.wikisubmission.android.backend.AuthException
import org.wikisubmission.android.backend.Vault
import org.wikisubmission.android.features.account.AvatarTone
import org.wikisubmission.android.features.account.Profile
import org.wikisubmission.android.features.account.Role
import org.wikisubmission.android.features.account.monogram
import org.wikisubmission.android.features.settings.shownAddress

class AccountTest {
  private class MemoryVault : Vault {
    val held = mutableMapOf<String, String>()

    override fun read(name: String) = held[name]

    override fun write(name: String, value: String?) {
      if (value == null) held.remove(name) else held[name] = value
    }
  }

  /** Auth as a list of answers by path, recording what was asked. */
  private class FakeAuth(val answer: (path: String, body: String) -> Pair<Int, String>) : Interceptor {
    val asked = mutableListOf<String>()

    override fun intercept(chain: Interceptor.Chain): Response {
      val request = chain.request()
      val body = request.body?.let { Buffer().also(it::writeTo).readUtf8() }.orEmpty()
      val path = request.url.encodedPath + (request.url.query?.let { "?$it" } ?: "")
      asked += "${request.method} $path $body"
      val (status, text) = answer(path, body)
      return Response.Builder().request(request).protocol(Protocol.HTTP_1_1).code(status).message("")
        .body(text.toResponseBody("application/json".toMediaType())).build()
    }
  }

  private fun session(access: String, expiresAt: Long) =
    """{"access_token":"$access","refresh_token":"r-$access","expires_at":$expiresAt,"user":{"id":"u1","email":"a@example.com","app_metadata":{"provider":"google"}}}"""

  private fun auth(vault: Vault, fake: FakeAuth, now: Long = 1_000) =
    Auth("http://auth.test", "anon", vault, OkHttpClient.Builder().addInterceptor(fake).build(), now = { now })

  @Test
  fun `the challenge is the verifier's sha-256, as RFC 7636 gives it`() {
    assertEquals("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM", Auth.challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"))
    val verifier = Auth.verifier()
    assertTrue(verifier.length in 43..128)
    assertTrue(verifier.all { it.isLetterOrDigit() || it == '-' || it == '_' })
  }

  @Test
  fun `a returned code and the kept verifier trade for a session that is kept`() = runTest {
    val vault = MemoryVault()
    val fake = FakeAuth { _, _ -> 200 to session("a1", 5_000) }
    val auth = auth(vault, fake)
    val address = auth.authorizeUrl("google")
    assertTrue(address.contains("redirect_to=org.wikisubmission%3A%2F%2Fauth-callback"))
    val verifier = vault.held["pkce_verifier"]!!
    assertTrue(address.contains("code_challenge=${Auth.challenge(verifier)}"))

    val signedIn = auth.complete(mapOf("code" to "c1"))
    assertEquals("a1", signedIn?.accessToken)
    val sent = Json.parseToJsonElement(fake.asked.single().substringAfter("grant_type=pkce ")).jsonObject
    assertEquals("c1", sent["auth_code"]!!.jsonPrimitive.content)
    assertEquals(verifier, sent["code_verifier"]!!.jsonPrimitive.content)
    assertNull(vault.held["pkce_verifier"])
    assertEquals("google", auth.session.value?.user?.provider)
    // A new start reads the session back from the vault.
    assertEquals("a1", auth(vault, fake).session.value?.accessToken)
  }

  @Test
  fun `a refusal from the provider is said, and nothing is kept`() = runTest {
    val vault = MemoryVault()
    val auth = auth(vault, FakeAuth { _, _ -> error("not asked") })
    auth.authorizeUrl("apple")
    val refused = runCatching { auth.complete(mapOf("error" to "access_denied", "error_description" to "The user cancelled")) }.exceptionOrNull()
    assertEquals("The user cancelled", (refused as AuthException).message)
    assertNull(auth.session.value)
  }

  @Test
  fun `a token near its end is renewed, and a refused renewal signs out`() = runTest {
    val vault = MemoryVault()
    var refuse = false
    val fake = FakeAuth { path, _ -> if (refuse) 400 to """{"error":"invalid_grant"}""" else if (path.contains("refresh_token")) 200 to session("a2", 9_000) else 200 to session("a1", 1_030) }
    val auth = auth(vault, fake)
    auth.authorizeUrl("google")
    auth.complete(mapOf("code" to "c1"))
    assertEquals("a2", auth.accessToken())
    assertEquals("a2", auth.accessToken())
    assertEquals(1, fake.asked.count { it.contains("refresh_token") })

    val stale = auth(vault, fake, now = 9_000)
    refuse = true
    assertNull(stale.accessToken())
    assertNull(stale.session.value)
    assertNull(vault.held["session"])
  }

  @Test
  fun `the app's version goes to the account beside the other platforms', once`() = runTest {
    val vault = MemoryVault()
    val signedIn = """{"access_token":"a1","refresh_token":"r1","expires_at":5000,"user":{"id":"u1","user_metadata":{"app":{"ios":"4.18"}}}}"""
    val updated = """{"id":"u1","user_metadata":{"app":{"ios":"4.18","android":"1.0"}}}"""
    val fake = FakeAuth { path, _ -> 200 to if (path.startsWith("/auth/v1/user")) updated else signedIn }
    val auth = auth(vault, fake)
    auth.authorizeUrl("google")
    auth.complete(mapOf("code" to "c1"))

    auth.reportApp("1.0")
    val sent = fake.asked.single { it.startsWith("PUT /auth/v1/user") }.substringAfter("/auth/v1/user ")
    val app = Json.parseToJsonElement(sent).jsonObject["data"]!!.jsonObject["app"]!!.jsonObject
    assertEquals("4.18", app["ios"]!!.jsonPrimitive.content)
    assertEquals("1.0", app["android"]!!.jsonPrimitive.content)

    // The account now holds this version, so the next launch writes nothing.
    auth.reportApp("1.0")
    assertEquals(1, fake.asked.count { it.startsWith("PUT") })
  }

  @Test
  fun `signing out forgets the session even when auth cannot be reached`() = runTest {
    val vault = MemoryVault()
    var reachable = true
    val fake = FakeAuth { _, _ -> if (reachable) 200 to session("a1", 5_000) else throw java.io.IOException("offline") }
    val auth = auth(vault, fake)
    auth.authorizeUrl("google")
    auth.complete(mapOf("code" to "c1"))
    reachable = false
    auth.signOut()
    assertNull(auth.session.value)
    assertNull(vault.held["session"])
    assertTrue(fake.asked.last().startsWith("POST /auth/v1/logout?scope=local"))
  }

  @Test
  fun `a name picks the same tone as the site and the ios app`() {
    assertEquals(AvatarTone.Plum, AvatarTone.picked("Test Reader"))
    assertEquals(AvatarTone.Sage, AvatarTone.picked("Test Reader Smith"))
    assertEquals("T", monogram("  test reader"))
    assertEquals("Z", monogram("(zainab)"))
    assertEquals("", monogram("  "))
  }

  @Test
  fun `a profile row reads its role, and a relay address is shortened`() {
    val row = Json.parseToJsonElement("""{"display_name":"Ayesha","email":"","role":"admin","created_at":"2026-03-14 10:00:00+00"}""") as JsonObject
    val profile = Profile.from(row)
    assertEquals("Ayesha", profile.displayName)
    assertNull(profile.email)
    assertEquals(Role.Admin, profile.role)
    assertEquals(Role.Member, Role.of("unknown"))
    assertNotNull(profile.createdAt)
    assertEquals("abcd***", shownAddress("abcdef12@privaterelay.appleid.com"))
    assertEquals("a@example.com", shownAddress("a@example.com"))
  }
}
