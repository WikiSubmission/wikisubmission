package org.wikisubmission.android.features.account

import androidx.annotation.StringRes
import org.wikisubmission.android.R

/**
 * The religions a person may give, in the site's order (`RELIGIONS` in `packages/db`), as the iOS
 * app's `Religion`: the wire value the database's check on `profiles.religion` names, and the
 * words shown. Submitter is first and opens a community.
 */
enum class Religion(val wire: String, @StringRes val label: Int) {
  Submitter("submitter", R.string.religion_submitter),
  Muslim("muslim", R.string.religion_muslim),
  Christian("christian", R.string.religion_christian),
  Jewish("jewish", R.string.religion_jewish),
  Buddhist("buddhist", R.string.religion_buddhist),
  Hindu("hindu", R.string.religion_hindu),
  Bahai("bahai", R.string.religion_bahai),
  Sikh("sikh", R.string.religion_sikh),
  AgnosticAtheist("agnostic_atheist", R.string.religion_agnostic_atheist),
  Undecided("undecided", R.string.religion_undecided),
  Other("other", R.string.religion_other);

  companion object {
    /** A religion as a profile holds it, in snake case or the hyphenated form the keys had before. */
    fun of(stored: String?): Religion? = stored?.replace('-', '_')?.let { wire -> entries.firstOrNull { it.wire == wire } }
  }
}
