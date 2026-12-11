package org.wikisubmission.android.backend

import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import kotlinx.serialization.json.jsonArray
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request

/** The backend answered, and refused. */
class RestException(val status: Int, body: String) : IOException("The backend answered $status: ${body.take(200)}")

/** The tables as a reader asks for them, so a test can stand where the backend does. */
interface Tables {
  /** A table's rows. `query` is PostgREST's own parameters: `select`, a column's filter, `order`. */
  suspend fun rows(table: String, vararg query: Pair<String, String>): JsonArray

  /** A database function's rows, its arguments sent as JSON, for one that takes a list. */
  suspend fun call(function: String, arguments: JsonObject): JsonArray = throw RestException(501, "$function is not answered here")
}

/**
 * The tables as the public reads them, through PostgREST with the anon key, as `Backend.reader`
 * does on iOS. A guest's reads need nothing more; an account's session and its writes arrive with
 * sign-in.
 */
class Rest(
  private val base: String,
  private val key: String,
  private val http: OkHttpClient = OkHttpClient(),
) : Tables {
  override suspend fun rows(table: String, vararg query: Pair<String, String>): JsonArray =
    withContext(Dispatchers.IO) {
      val url =
        "$base/rest/v1/$table".toHttpUrl().newBuilder()
          .apply { for ((name, value) in query) addQueryParameter(name, value) }
          .build()
      val request =
        Request.Builder().url(url)
          .header("apikey", key)
          .header("Authorization", "Bearer $key")
          .header("Accept", "application/json")
          .build()
      http.newCall(request).execute().use { response ->
        val body = response.body.string()
        if (!response.isSuccessful) throw RestException(response.code, body)
        Json.parseToJsonElement(body).jsonArray
      }
    }

  override suspend fun call(function: String, arguments: JsonObject): JsonArray =
    withContext(Dispatchers.IO) {
      val request =
        Request.Builder().url("$base/rest/v1/rpc/$function")
          .header("apikey", key)
          .header("Authorization", "Bearer $key")
          .header("Accept", "application/json")
          .post(arguments.toString().toRequestBody("application/json".toMediaType()))
          .build()
      http.newCall(request).execute().use { response ->
        val body = response.body.string()
        if (!response.isSuccessful) throw RestException(response.code, body)
        Json.parseToJsonElement(body).jsonArray
      }
    }
}
