package org.wikisubmission.android.features.quran

/**
 * A verse's address, "chapter:verse", as `packages/quran/src/keys.ts` writes it. Verse 0 is a
 * sura's unnumbered opening.
 */
data class VerseKey(val chapter: Int, val verse: Int) : Comparable<VerseKey> {
  override fun toString(): String = "$chapter:$verse"

  override fun compareTo(other: VerseKey): Int = compareValuesBy(this, other, { it.chapter }, { it.verse })

  companion object {
    /** The key a text spells, or null: two numbers round one colon, the sura from 1 to 114. */
    fun parse(text: String): VerseKey? {
      val parts = text.split(":")
      if (parts.size != 2) return null
      val chapter = parts[0].toIntOrNull() ?: return null
      val verse = parts[1].toIntOrNull() ?: return null
      return if (chapter in 1..114 && verse >= 0) VerseKey(chapter, verse) else null
    }

    /**
     * How many verses each sura has, by its number less one (`VERSE_COUNTS`), so a key is checked
     * on the phone with nothing loaded.
     */
    val counts: List<Int> =
      listOf(
        7, 286, 200, 176, 120, 165, 206, 75, 127, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135,
        112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53,
        89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12,
        12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26,
        30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6,
      )

    /** The verses sura `chapter` has, or 0 for no such sura. */
    fun count(chapter: Int): Int = if (chapter in 1..counts.size) counts[chapter - 1] else 0
  }
}
