package org.wikisubmission.android

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.wikisubmission.android.features.search.SearchQuery
import org.wikisubmission.android.features.topics.ExploreDraw
import org.wikisubmission.android.features.topics.Subject
import org.wikisubmission.android.features.topics.SubjectKind
import org.wikisubmission.android.features.topics.TopicPage

class TopicsTest {
  private fun subject(slug: String, kind: SubjectKind) = Subject(slug, slug, kind, 1, 0, 0)

  @Test fun theGridTakesEachKindInTurn() {
    val all = listOf(subject("t1", SubjectKind.Topic), subject("t2", SubjectKind.Topic), subject("t3", SubjectKind.Topic), subject("h1", SubjectKind.Theme), subject("f1", SubjectKind.Figure))
    assertEquals(listOf("t1", "h1", "f1", "t2", "t3"), ExploreDraw.mixed(all).map { it.slug })
  }

  @Test fun theGridHoldsTwoDozenAtMost() {
    val all = (1..40).map { subject("t$it", SubjectKind.entries[it % 3]) }
    assertEquals(ExploreDraw.COUNT, ExploreDraw.drawn(all, kotlin.random.Random(19)).size)
    assertEquals(ExploreDraw.COUNT, ExploreDraw.drawn(all, kotlin.random.Random(19)).distinct().size)
  }

  private val answer =
    """
    {"id":"1","slug":"moses","title":"Moses","kind":"figure","entry":null,
     "account":{"text":"Moses was a messenger (19:51).","sources":[]},
     "passages":["28:7-28","20:9"],
     "statements":[
       {"id":"s2","statement":"Zeal","quotes":[{"quote":"A","location":"Page 4","part":1}],"work":{"id":"w1","slug":"quran","title":"Quran","format":"book","author":"Rashad Khalifa"}},
       {"id":"s1","statement":"Aaron","quotes":[{"quote":"“B”","location":"33:51","part":2}],"work":{"id":"w1","slug":"quran","title":"Quran","format":"book","author":"Rashad Khalifa"}},
       {"id":"s3","statement":"Nothing quoted","quotes":null,"work":{"id":"w2","slug":"n","title":"News","format":"newsletter","author":""}},
       {"id":"s4","statement":"Heard","quotes":[{"quote":"C","location":"","part":3}],"work":{"id":"w3","slug":"talk","title":"Talk","format":"recording","author":""}}
     ],
     "works":[{"id":"w1","slug":"quran","title":"Quran","format":"book","author":"Rashad Khalifa"},{"id":"w2","slug":"n","title":"News","format":"newsletter","author":""}]}
    """.trimIndent()

  @Test fun readsATopicsPage() {
    val page = TopicPage.from(Json.parseToJsonElement(answer))!!
    assertEquals(SubjectKind.Figure, page.kind)
    assertEquals(listOf(TopicPage.Part.Overview, TopicPage.Part.Library, TopicPage.Part.Works), page.parts)
    assertEquals(listOf(SearchQuery.Reference(28, 7, 28), SearchQuery.Reference(20, 9, 9)), page.passages)
    // A statement with no quote is left out; a work's statements stand by their words.
    assertEquals(3, page.statements)
    assertEquals(listOf("Quran", "Talk"), page.works.map { it.title })
    assertEquals(listOf("Aaron", "Zeal"), page.works.first().statements.map { it.statement })
    assertEquals(listOf(TopicPage.Kind("book", 2), TopicPage.Kind("recording", 1)), page.statementKinds)
  }

  @Test fun aQuoteSaysWhereItIs() {
    val page = TopicPage.Quote("A", "Page 4", 1)
    assertEquals(4, page.page)
    assertEquals("/library/work/quran?page=4", page.path("quran"))
    val moment = TopicPage.Quote("“B”", "1:02:03", 2)
    assertEquals(3723, moment.seconds)
    assertEquals("“B”", moment.quoted)
    assertEquals("“C”", TopicPage.Quote("C", "", 3).quoted)
    assertEquals("/library/work/talk", TopicPage.Quote("C", "", 3).path("talk"))
  }

  @Test fun noSuchTopicIsNull() {
    assertNull(TopicPage.from(Json.parseToJsonElement("null")))
  }
}
