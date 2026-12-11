package org.wikisubmission.android

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.wikisubmission.android.features.quran.Recorded

class RecordedTest {
  @Test fun `a sura's recorded verses read in order, the Basmalah not counted`() {
    val recorded = Recorded.from(Json.parseToJsonElement("""{"chapter_number":2,"verses":[0,1,2,3]}""").jsonObject)!!
    assertEquals(2, recorded.chapter)
    assertEquals(listOf(0, 1, 2, 3), recorded.verses)
    assertEquals(3, recorded.numbered)
  }

  @Test fun `a row without its sura is none`() {
    assertNull(Recorded.from(Json.parseToJsonElement("""{"verses":[1]}""").jsonObject))
  }
}
