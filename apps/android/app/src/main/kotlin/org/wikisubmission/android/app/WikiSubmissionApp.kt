package org.wikisubmission.android.app

import android.app.Application
import java.io.File
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.backend.Rest
import org.wikisubmission.android.features.quran.Bookmarks
import org.wikisubmission.android.features.quran.Catalog
import org.wikisubmission.android.features.quran.NetworkQuran
import org.wikisubmission.android.features.quran.QuranSource

/** The app's one of each thing every screen shares, made as the process starts. */
class WikiSubmissionApp : Application() {
  lateinit var quran: QuranSource
    private set

  lateinit var catalog: Catalog
    private set

  lateinit var bookmarks: Bookmarks
    private set

  override fun onCreate() {
    super.onCreate()
    quran = NetworkQuran(Rest(AppConfig.supabaseUrl, AppConfig.supabaseAnonKey))
    catalog = Catalog(quran)
    bookmarks = Bookmarks(LocalStore(File(filesDir, "local.json")))
  }
}
