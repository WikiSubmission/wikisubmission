package org.wikisubmission.android

import org.junit.Assert.assertEquals
import org.junit.Test
import org.wikisubmission.android.features.quran.Quotation

class QuotationTest {
  @Test
  fun `words are set in marks`() {
    assertEquals("“God is One.”", Quotation.marks("God is One."))
  }

  @Test
  fun `words that open on a mark of their own are left as they stand`() {
    assertEquals("\"O my people.\"", Quotation.marks("\"O my people.\""))
    assertEquals("“O my people.”", Quotation.marks("“O my people.”"))
  }

  @Test
  fun `right to left words are embedded as right to left`() {
    assertEquals("‫“xy”‬", Quotation.marks("xy", rightToLeft = true))
  }
}
