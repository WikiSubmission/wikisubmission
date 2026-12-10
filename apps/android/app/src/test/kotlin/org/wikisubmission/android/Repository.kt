package org.wikisubmission.android

import java.io.File

/**
 * The repository's own files, which a test reads where the site and the iOS app read them, so one
 * list is checked on every platform. Gradle runs a module's tests from the module's folder.
 */
object Repository {
  private val root: File = File("../../..").canonicalFile

  fun file(path: String): File = File(root, path).also { check(it.exists()) { "$path is not in the repository" } }

  fun text(path: String): String = file(path).readText()
}
