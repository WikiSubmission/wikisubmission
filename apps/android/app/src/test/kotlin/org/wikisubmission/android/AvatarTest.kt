package org.wikisubmission.android

import org.junit.Assert.assertEquals
import org.junit.Test
import org.wikisubmission.android.features.account.AvatarLetters
import org.wikisubmission.android.features.account.Contribute
import org.wikisubmission.android.features.account.Crop
import org.wikisubmission.android.features.account.monogram

class AvatarTest {
  @Test
  fun takesTheLettersAsked() {
    assertEquals("M", monogram("Maryam bint Imran", AvatarLetters.One))
    assertEquals("MI", monogram("Maryam bint Imran", AvatarLetters.Two))
    // A name of one word gives its one letter, however many are asked.
    assertEquals("M", monogram("Maryam", AvatarLetters.Two))
    assertEquals("", monogram("  ", AvatarLetters.One))
  }

  @Test
  fun keepsTheSquareInsideThePhoto() {
    val crop = Crop(4000f, 3000f)
    // Filling: the short side, centered.
    assertEquals(android.graphics.Rect::class, crop.square(0f, 0f, 1f)::class)
    val (x, y) = crop.clamped(5f, 5f, 1f)
    // A landscape photo moves sideways only as far as it overhangs, and not up or down.
    assertEquals((4000f / 3000f - 1) / 2, x, 0.0001f)
    assertEquals(0f, y, 0.0001f)
    assertEquals(4f, crop.bounded(9f), 0f)
    assertEquals(1f, crop.bounded(0.2f), 0f)
  }

  @Test
  fun summarizesPermissionsShort() {
    assertEquals("All", Contribute.summary(0, 0, everything = true, all = "All", requested = "Requested"))
    assertEquals("2", Contribute.summary(2, 1, everything = false, all = "All", requested = "Requested"))
    assertEquals("Requested", Contribute.summary(0, 1, everything = false, all = "All", requested = "Requested"))
    assertEquals("", Contribute.summary(0, 0, everything = false, all = "All", requested = "Requested"))
  }
}
