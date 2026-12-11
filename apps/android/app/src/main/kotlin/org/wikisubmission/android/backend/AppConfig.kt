package org.wikisubmission.android.backend

import org.wikisubmission.android.BuildConfig

/** The build's addresses, which `pnpm android env` writes from the repository .env. */
object AppConfig {
  const val supabaseUrl: String = BuildConfig.SUPABASE_URL
  const val supabaseAnonKey: String = BuildConfig.SUPABASE_ANON_KEY

  /** The site: shared links and the app's own API. */
  const val siteUrl: String = BuildConfig.SITE_URL

  /** Where a reader writes to us, as the iOS app's `contactEmail`. */
  const val contactEmail: String = "contact@wikisubmission.org"
}
