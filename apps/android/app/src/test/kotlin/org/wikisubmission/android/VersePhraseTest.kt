package org.wikisubmission.android

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test
import org.wikisubmission.android.features.quran.VersePhrase

/** A phrase is found in its verse by its words: the cases the site and the iOS app share. */
class VersePhraseTest {
  @Test fun `every shared case is found by its words`() {
    val cases = Json.parseToJsonElement(Repository.text("packages/reader/src/phrase.json")).jsonObject.getValue("cases").jsonArray
    for (c in cases.map { it.jsonObject }) {
      fun of(name: String) = c.getValue(name).jsonPrimitive.contentOrNull
      val text = of("text")!!
      assertEquals(of("why"), of("found"), VersePhrase.range(of("phrase")!!, text)?.let { text.substring(it) })
    }
  }
}
