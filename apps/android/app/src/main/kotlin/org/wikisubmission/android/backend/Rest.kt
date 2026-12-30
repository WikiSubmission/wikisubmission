package org.wikisubmission.android.backend

import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import kotlinx.serialization.json.jsonArray
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request

/** The backend answered, and refused. */
class RestException(val status: Int, val body: String) : IOException("The backend answered $status: ${body.take(200)}") {
  /** The database's own words for a refusal, as a function raised them. */
  val refusal: String?
    get() = runCatching { ((Json.parseToJsonElement(body) as JsonObject)["message"] as? kotlinx.serialization.json.JsonPrimitive)?.content }.getOrNull()
}

/** The tables as a reader asks for them, so a test can stand where the backend does. */
interface Tables {
  /** A table's rows. `query` is PostgREST's own parameters: `select`, a column's filter, `order`. */
  suspend fun rows(table: String, vararg query: Pair<String, String>): JsonArray

  /** A database function's rows, its arguments sent as JSON, for one that takes a list. */
  suspend fun call(function: String, arguments: JsonObject): JsonArray = throw RestException(501, "$function is not answered here")

  /** A database function's one value, as one that answers a single JSON object does. */
  suspend fun value(function: String, arguments: JsonObject): JsonElement = throw RestException(501, "$function is not answered here")
}

/**
 * The tables as whoever is signed in reads them, and as the public does for a guest, as the iOS
 * app's `Backend.client` reads: a row's policies answer to the account, so a member is given what
 * the public never sees, a private source in the Library among it. `signed` is the account's own
 * reader now, null for a guest. A token the backend no longer takes (401) reads as the public
 * does, so a page anyone may read never fails on it.
 */
class AccountTables(private val open: Tables, private val signed: suspend () -> Tables?) : Tables {
  private suspend fun <T> read(ask: suspend (Tables) -> T): T {
    val account = signed() ?: return ask(open)
    return try {
      ask(account)
    } catch (refused: RestException) {
      if (refused.status != 401) throw refused
      ask(open)
    }
  }

  override suspend fun rows(table: String, vararg query: Pair<String, String>): JsonArray = read { it.rows(table, *query) }

  override suspend fun call(function: String, arguments: JsonObject): JsonArray = read { it.call(function, arguments) }

  override suspend fun value(function: String, arguments: JsonObject): JsonElement = read { it.value(function, arguments) }
}

/**
 * The tables as the public reads them, through PostgREST with the anon key, as `Backend.reader`
 * does on iOS; `signed` reads and writes as the account whose token it carries, which the rows'
 * policies then answer to.
 */
class Rest(
  private val base: String,
  private val key: String,
  private val http: OkHttpClient = OkHttpClient(),
  private val token: String = key,
  private val link: String? = null,
) : Tables {
  /** The same reads as the account whose access token this is. */
  fun signed(token: String): Rest = Rest(base, key, http, token)

  /**
   * The same reads naming one unlisted item, which the database gives only to a request that
   * names it (`x-ws-link`). Only an address's own letters are ever sent.
   */
  fun naming(link: String): Rest = Rest(base, key, http, token, link.takeIf { it.matches(Regex("[\\w-]+")) })

  /** A database function run for what it does, its answer, if any, set aside. */
  suspend fun perform(function: String, arguments: JsonObject) {
    withContext(Dispatchers.IO) {
      http.newCall(post("$base/rest/v1/rpc/$function", arguments)).execute().use { response ->
        if (!response.isSuccessful) throw RestException(response.code, response.body.string())
      }
    }
  }

  private fun post(url: String, body: JsonObject): Request =
    Request.Builder().url(url)
      .header("apikey", key)
      .header("Authorization", "Bearer $token")
      .header("Accept", "application/json")
      .post(body.toString().toRequestBody("application/json".toMediaType()))
      .build()

  override suspend fun rows(table: String, vararg query: Pair<String, String>): JsonArray =
    withContext(Dispatchers.IO) {
      val url =
        "$base/rest/v1/$table".toHttpUrl().newBuilder()
          .apply { for ((name, value) in query) addQueryParameter(name, value) }
          .build()
      val request =
        Request.Builder().url(url)
          .header("apikey", key)
          .header("Authorization", "Bearer $token")
          .header("Accept", "application/json")
          .apply { if (link != null) header("x-ws-link", link) }
          .build()
      http.newCall(request).execute().use { response ->
        val body = response.body.string()
        if (!response.isSuccessful) throw RestException(response.code, body)
        Json.parseToJsonElement(body).jsonArray
      }
    }

  /**
   * A file put in a Storage bucket at `path`, as the account this carries, which the bucket's
   * policies answer to; kept by browsers a year, since a new picture takes a new path.
   */
  suspend fun upload(bucket: String, path: String, bytes: ByteArray, contentType: String) {
    withContext(Dispatchers.IO) {
      val request =
        Request.Builder().url("$base/storage/v1/object/$bucket/$path")
          .header("apikey", key)
          .header("Authorization", "Bearer $token")
          .header("cache-control", "max-age=31536000")
          .post(bytes.toRequestBody(contentType.toMediaType()))
          .build()
      http.newCall(request).execute().use { response ->
        if (!response.isSuccessful) throw RestException(response.code, response.body.string())
      }
    }
  }

  /** Files taken out of a Storage bucket; one already gone is no failure. */
  suspend fun remove(bucket: String, paths: List<String>) {
    withContext(Dispatchers.IO) {
      val body = JsonObject(mapOf("prefixes" to JsonArray(paths.map { kotlinx.serialization.json.JsonPrimitive(it) })))
      val request =
        Request.Builder().url("$base/storage/v1/object/$bucket")
          .header("apikey", key)
          .header("Authorization", "Bearer $token")
          .delete(body.toString().toRequestBody("application/json".toMediaType()))
          .build()
      http.newCall(request).execute().use { response ->
        if (!response.isSuccessful) throw RestException(response.code, response.body.string())
      }
    }
  }

  override suspend fun call(function: String, arguments: JsonObject): JsonArray = value(function, arguments).jsonArray

  override suspend fun value(function: String, arguments: JsonObject): JsonElement = rpc(function, arguments)

  /**
   * A database function's answer, ordered and cut by `query` as a table's rows are
   * (`order`, `offset`, `limit`), for a function that returns rows.
   */
  suspend fun rpc(function: String, arguments: JsonObject, vararg query: Pair<String, String>): JsonElement =
    withContext(Dispatchers.IO) {
      val url =
        "$base/rest/v1/rpc/$function".toHttpUrl().newBuilder()
          .apply { for ((name, value) in query) addQueryParameter(name, value) }
          .build()
      http.newCall(post(url.toString(), arguments)).execute().use { response ->
        val body = response.body.string()
        if (!response.isSuccessful) throw RestException(response.code, body)
        Json.parseToJsonElement(body)
      }
    }
}
