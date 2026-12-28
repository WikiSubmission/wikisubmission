import java.util.Properties

plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.kotlin.compose)
  alias(libs.plugins.kotlin.serialization)
}

// The build's addresses, written by `pnpm android env` from the repository .env, as the iOS app
// takes its own from Env.xcconfig. A build keeps its addresses for its whole life.
val envFile = rootProject.file("env.properties")
val env = Properties().apply {
  require(envFile.exists()) { "apps/android/env.properties is missing. Run `pnpm android env`." }
  envFile.inputStream().use(::load)
}
fun env(name: String): String =
  env.getProperty(name)?.takeIf { it.isNotBlank() }
    ?: error("apps/android/env.properties lacks $name. Run `pnpm android env`.")

android {
  namespace = "org.wikisubmission.android"
  compileSdk {
    version = release(37) { minorApiLevel = 1 }
  }

  defaultConfig {
    applicationId = "org.wikisubmission.app"
    minSdk = 26
    targetSdk = 36
    versionCode = env("WS_VERSION_CODE").toInt()
    versionName = "1.4"
    buildConfigField("String", "SUPABASE_URL", "\"${env("WS_SUPABASE_URL")}\"")
    buildConfigField("String", "SUPABASE_ANON_KEY", "\"${env("WS_SUPABASE_ANON_KEY")}\"")
    buildConfigField("String", "SITE_URL", "\"${env("WS_SITE_URL")}\"")
    buildConfigField("String", "AI_URL", "\"${env("WS_AI_URL")}\"")
    buildConfigField("String", "BUILD_ENV", "\"${env("WS_BUILD_ENV")}\"")
    // Google's map, as the iOS app has Apple's: the key is optional, and with none the city is
    // chosen by its name and the phone's location alone (`PlaceMap.available`).
    val mapsKey = env.getProperty("WS_MAPS_KEY").orEmpty()
    manifestPlaceholders["mapsKey"] = mapsKey
    buildConfigField("boolean", "HAS_MAPS", "${mapsKey.isNotBlank()}")
    // Firebase, for notifications: optional, as the map's key is; with none the app makes no
    // device for the notify worker (`Notifications.available`).
    for (name in listOf("PROJECT_ID", "APP_ID", "API_KEY", "SENDER_ID")) {
      buildConfigField("String", "FCM_$name", "\"${env.getProperty("WS_FCM_$name").orEmpty()}\"")
    }
  }

  // Play's upload key, which only `pnpm android bundle` gives, under `pnpm secrets run`. A release
  // built without it is unsigned, and Play refuses it.
  val uploadKey = providers.environmentVariable("ANDROID_KEYSTORE_FILE").orNull
  if (!uploadKey.isNullOrBlank()) {
    signingConfigs.create("upload") {
      storeFile = file(uploadKey)
      storePassword = providers.environmentVariable("ANDROID_KEYSTORE_PASSWORD").get()
      keyAlias = providers.environmentVariable("ANDROID_KEY_ALIAS").get()
      keyPassword = storePassword
    }
  }

  buildTypes {
    release {
      signingConfig = signingConfigs.findByName("upload")
      isMinifyEnabled = true
      isShrinkResources = true
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
    }
    // The release as R8 shrinks it, against the local stack and signed with the debug key, so a
    // shrinker fault shows on the emulator before a release reaches Play: `assembleMinified`.
    create("minified") {
      initWith(getByName("release"))
      signingConfig = signingConfigs.getByName("debug")
      matchingFallbacks += "release"
    }
  }

  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
  }

  buildFeatures {
    compose = true
    buildConfig = true
  }

  sourceSets {
    // The minified build reaches the local stack as the debug build does, over its one plain host.
    getByName("minified") {
      manifest.srcFile("src/debug/AndroidManifest.xml")
      res.directories += "src/debug/res"
    }
    getByName("main") {
      // The design values, generated from packages/tokens/tokens.json, and what draws with them.
      kotlin.directories += "../../../packages/tokens/kotlin"
      // The Quran face the site sets scripture in and its family's for Persian and Urdu, from the web app's fonts, with their license,
      // which the SIL Open Font License asks to travel with the font.
      assets.directories += "../../web/app/fonts"
      // The painted covers the site and the iOS app draw, from their one folder in packages/ui.
      assets.directories += "../../../packages/ui/assets/covers"
    }
  }

  testOptions {
    unitTests.isReturnDefaultValues = true
  }
}

// A release build stops before it compiles when an address is local or not https.
val releaseAddresses = listOf("WS_SUPABASE_URL", "WS_SITE_URL", "WS_AI_URL").associateWith { env.getProperty(it).orEmpty() }
val checkReleaseEnv = tasks.register("checkReleaseEnv") {
  val addresses = releaseAddresses
  doLast {
    for ((name, address) in addresses) {
      val local = listOf("//10.0.2.2", "//127.0.0.1", "//localhost").any { it in address }
      check(address.startsWith("https://") && !local) {
        "$name is \"$address\": a release build needs production's addresses. Run `pnpm android env --production`."
      }
    }
  }
}
tasks.matching { it.name == "preReleaseBuild" }.configureEach { dependsOn(checkReleaseEnv) }

// `pnpm android launch`: the debug build put on the running emulator or device, then started.
tasks.register<Exec>("launchDebug") {
  dependsOn("installDebug")
  executable = androidComponents.sdkComponents.adb.get().asFile.path
  args("shell", "am", "start", "-n", "org.wikisubmission.app/org.wikisubmission.android.app.MainActivity")
}

dependencies {
  implementation(platform(libs.compose.bom))
  implementation(libs.compose.ui)
  implementation(libs.compose.foundation)
  implementation(libs.compose.material3)
  implementation(libs.compose.tooling.preview)
  debugImplementation(libs.compose.tooling)
  implementation(libs.activity.compose)
  implementation(libs.lifecycle.viewmodel.compose)
  implementation(libs.lifecycle.runtime.compose)
  implementation(libs.navigation.compose)
  implementation(libs.coroutines.android)
  implementation(libs.serialization.json)
  implementation(libs.okhttp)
  implementation(libs.media3.exoplayer)
  implementation(libs.media3.session)
  implementation(libs.browser)
  implementation(libs.maps)
  implementation(libs.maps.compose)
  implementation(libs.location)
  implementation(libs.fragment)
  implementation(libs.adhan)
  implementation(libs.glance.appwidget)
  // Glance brings WorkManager 2.7, whose Room database R8 strips in a release; later ones keep it.
  implementation(libs.work.runtime)
  implementation(libs.firebase.messaging)

  testImplementation(libs.junit)
  testImplementation(libs.coroutines.test)
}
