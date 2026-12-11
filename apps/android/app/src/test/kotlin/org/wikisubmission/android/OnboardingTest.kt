package org.wikisubmission.android

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.wikisubmission.android.app.LocalStore
import org.wikisubmission.android.features.onboarding.Onboarding
import org.wikisubmission.android.features.practices.City

class OnboardingTest {
  @get:Rule val folder = TemporaryFolder()

  @Test
  fun aFirstLaunchIsOnboardedOnceAndResetLeavesIt() {
    val file = folder.newFile("local.json")
    val first = Onboarding(LocalStore(file))
    assertFalse(first.done.value)
    first.finish()
    assertTrue(first.done.value)
    // Reset forgets the city and the rest, never the welcome, as on iOS.
    City(LocalStore(file)).reset()
    assertTrue(Onboarding(LocalStore(file)).done.value)
  }
}
