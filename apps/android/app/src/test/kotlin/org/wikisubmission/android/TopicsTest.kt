package org.wikisubmission.android

import kotlin.random.Random
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.wikisubmission.android.features.topics.ExploreDraw
import org.wikisubmission.android.features.topics.FrontSubjects
import org.wikisubmission.android.features.topics.Subject
import org.wikisubmission.android.features.topics.SubjectKind
import org.wikisubmission.android.features.topics.SubjectRows
import org.wikisubmission.android.features.topics.TopicPage

class TopicsTest {
  private fun subject(slug: String, kind: SubjectKind) = Subject(slug, slug, kind, 1, 0, 0)

  @Test fun theGridDrawsEveryKindTogether() {
    val all = listOf(subject("t1", SubjectKind.Topic), subject("h1", SubjectKind.Theme), subject("f1", SubjectKind.Figure))
    assertEquals(all.toSet(), ExploreDraw.drawn(all, kotlin.random.Random(7)).toSet())
  }

  @Test fun theGridHoldsTwoDozenAtMost() {
    val all = (1..40).map { subject("t$it", SubjectKind.entries[it % 3]) }
    assertEquals(ExploreDraw.COUNT, ExploreDraw.drawn(all, kotlin.random.Random(19)).size)
    assertEquals(ExploreDraw.COUNT, ExploreDraw.drawn(all, kotlin.random.Random(19)).distinct().size)
  }

  private val directory = (0 until 100).map { subject("t$it", SubjectKind.Topic) }

  @Test fun theFrontOpensOnTheDirectorysOrder() {
    val front = FrontSubjects().read(directory, Random(7))
    assertEquals(directory.take(48), front.topics)
    assertEquals(48, front.explore.distinct().size)
    assertEquals(front.explore, front.read(directory, Random(8)).explore)
  }

  @Test fun aShuffleDrawsFourDozenAndNeverOpensOnTheSameSubject() {
    var front = FrontSubjects().read(directory)
    repeat(300) { n ->
      val next = front.shuffled(Random(n))
      assertEquals(48, next.topics.distinct().size)
      assertNotEquals(front.topics.first(), next.topics.first())
      assertEquals(front.explore, next.explore)
      front = next
    }
    assertEquals(front.topics, front.read(directory).topics)
  }

  @Test fun aFullShelfStandsInThreeRowsInOrder() {
    val placed = SubjectRows.placed(directory.take(48))
    assertEquals(directory.take(16), placed.filter { it.row == 0 }.map { it.subject })
    assertEquals(directory.subList(16, 32), placed.filter { it.row == 1 }.map { it.subject })
    assertEquals(directory.subList(32, 48), placed.filter { it.row == 2 }.map { it.subject })
    assertEquals(listOf(0, 16, 32, 1), placed.take(4).map { directory.indexOf(it.subject) })
  }

  @Test fun onlyTheLastColumnIsEverShort() {
    for (count in 1..48) {
      val rows = SubjectRows.rows(count)
      val columns = SubjectRows.placed(directory.take(count)).chunked(rows)
      for ((at, column) in columns.withIndex()) {
        assertEquals(setOf(at), column.map { it.column }.toSet())
        if (at < columns.lastIndex) assertEquals(rows, column.size)
      }
    }
  }

  @Test fun everySubjectHasOnePlaceAndAFewStandInOneRow() {
    for (count in 0..48) assertEquals(directory.take(count).toSet(), SubjectRows.placed(directory.take(count)).map { it.subject }.toSet())
    assertEquals(1, SubjectRows.rows(11))
    assertEquals(2, SubjectRows.rows(12))
    assertEquals(3, SubjectRows.rows(18))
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
     "works":[{"id":"w2","slug":"n","title":"News, March 1990","format":"newsletter","author":"Editors","published_on":"1990-03-01","about":"Moses leads the issue."},
       {"id":"w4","slug":"moses","title":"Moses","format":"article","author":"A blog","published_on":"2017-01-30","about":"God sends Moses."},
       {"id":"w1","slug":"quran","title":"Quran","format":"book","author":"Rashad Khalifa"}]}
    """.trimIndent()

  @Test fun readsATopicsPage() {
    val page = TopicPage.from(Json.parseToJsonElement(answer))!!
    assertEquals(SubjectKind.Figure, page.kind)
    assertEquals(listOf(TopicPage.Part.Overview, TopicPage.Part.Library, TopicPage.Part.Works), page.parts)
    // A statement with no quote is left out; a work's statements stand by their words.
    assertEquals(3, page.statements)
    assertEquals(listOf("Quran", "Talk"), page.works.map { it.title })
    assertEquals(listOf("Aaron", "Zeal"), page.works.first().statements.map { it.statement })
    assertEquals(listOf(TopicPage.Kind("book", 2), TopicPage.Kind("recording", 1)), page.statementKinds)
  }

  @Test fun aFiledWorkSaysWhatItHasToDoWithTheTopic() {
    // As the server orders them, the ones most about the topic first, never by title here.
    val filed = TopicPage.from(Json.parseToJsonElement(answer))!!.filed
    assertEquals(listOf("w2", "w4", "w1"), filed.map { it.id })
    assertEquals(listOf("Moses leads the issue.", "God sends Moses.", ""), filed.map { it.about })
    // An issue's title says whose it is and when; a work with no date says who made it.
    assertEquals(listOf("", "A blog, January 30, 2017", "Rashad Khalifa"), filed.map { it.made })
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
