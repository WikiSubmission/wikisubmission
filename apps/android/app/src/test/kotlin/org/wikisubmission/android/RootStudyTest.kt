package org.wikisubmission.android

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.wikisubmission.android.features.quran.RootStudy
import org.wikisubmission.android.features.quran.RootVerse
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.android.features.quran.Word
import org.wikisubmission.android.features.quran.glossTerms

class RootStudyTest {
  private fun rows(json: String) = Json.parseToJsonElement(json).jsonArray

  @Test fun `senses come once each in their order`() {
    assertEquals(listOf("one", "alone", "sole"), RootStudy.senses("one;  alone ; One; sole;"))
    assertEquals(emptyList<String>(), RootStudy.senses(null))
  }

  @Test fun `a gloss loses its sentence's punctuation but keeps its parentheses`() {
    assertEquals("(the) One", RootStudy.cleanGloss(" (the) One. "))
    assertEquals("anyone", RootStudy.cleanGloss("anyone,"))
  }

  @Test fun `gloss terms drop helpers and a joining word`() {
    assertEquals(listOf("One"), glossTerms("(the) One."))
    assertEquals(listOf("And they said", "they said"), glossTerms("And they said,"))
    assertEquals(emptyList<String>(), glossTerms("in"))
  }

  @Test fun `a root with no forms is none`() {
    assertNull(RootStudy.of("x", emptyList()))
    val study = RootStudy.of("ا ح د", rows("""[{"form":"a","spelling":"b","gloss":"one","words":30,"verses":29,"meanings":"one; alone"},{"form":"c","spelling":"d","gloss":"anyone.","words":20,"verses":20,"meanings":null}]""").map { it.jsonObject })!!
    assertEquals(50, study.words)
    assertEquals(listOf("one", "alone"), study.senses)
  }

  @Test fun `words keep their place, root and gist`() {
    val words = Word.from(rows("""[{"verse_number":1,"arabic":["a","","c"],"transliterated":["x","y","z"],"glosses":["one","two","three"],"roots":["ق و ل","-",null],"root_gists":["to say",null,null]}]"""))
    assertEquals(listOf(1, 3), words.map { it.index })
    assertEquals(listOf("ق و ل", null), words.map { it.root })
    assertEquals("to say", words[0].gist)
  }

  @Test fun `a root's verse reads whole`() {
    val verse = RootVerse.from(Json.parseToJsonElement("""{"chapter_number":112,"verse_number":1,"word_indexes":[4],"glosses":["(the) One."],"body":"Proclaim","total":82,"verse_arabic":["a","b"],"verse_transliterated":["x","y"],"verse_glosses":["Proclaim,","(the) One."],"verse_roots":["ق و ل","ا ح د"],"verse_gists":[null,"one"]}""").jsonObject)!!
    assertEquals(VerseKey(112, 1), verse.key)
    assertEquals(setOf(4), verse.places)
    assertEquals(82, verse.total)
    assertEquals(listOf("Proclaim", "(the) One"), verse.words.map { it.gloss })
    assertEquals(listOf("One"), verse.marks)
  }
}
