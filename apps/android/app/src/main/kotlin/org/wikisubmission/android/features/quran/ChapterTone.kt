package org.wikisubmission.android.features.quran

import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens

/**
 * A sura's tone wherever its tile or its cover's ground shows, in the site's and the iOS app's
 * order (`ChapterTone.swift`), by the sura's place, so Sura 3 is the same color everywhere.
 */
object ChapterTone {
  private val tones: List<Tone> =
    WSTokens.Color.run { listOf(tileTeal, tileRose, tileIndigo, tileAmber, tileSage, tilePlum) }

  fun tone(number: Int): Tone = tones[(maxOf(1, number) - 1) % tones.size]
}
