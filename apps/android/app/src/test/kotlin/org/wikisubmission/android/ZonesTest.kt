package org.wikisubmission.android

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Test
import org.wikisubmission.android.features.practices.Zones

/** The bundled zones give what geo-tz, the site's lookup, gives for the same cities. */
class ZonesTest {
  private val zones = Zones.read(File("src/main/assets/zones.bin").inputStream())

  // Each as geo-tz 8.1.11 answered it, border towns among them (El Paso, Lake Havasu City, Tijuana).
  private val cities =
    listOf(
      Triple(32.2226, -110.9747, "America/Phoenix"),
      Triple(33.4484, -112.074, "America/Phoenix"),
      Triple(31.7619, -106.485, "America/Denver"),
      Triple(39.7392, -104.9903, "America/Denver"),
      Triple(42.3314, -83.0458, "America/Detroit"),
      Triple(43.6532, -79.3832, "America/Toronto"),
      Triple(51.5072, -0.1276, "Europe/London"),
      Triple(41.0082, 28.9784, "Europe/Istanbul"),
      Triple(6.5244, 3.3792, "Africa/Lagos"),
      Triple(24.8607, 67.0011, "Asia/Karachi"),
      Triple(23.8103, 90.4125, "Asia/Dhaka"),
      Triple(3.139, 101.6869, "Asia/Singapore"),
      Triple(-33.8688, 151.2093, "Australia/Sydney"),
      Triple(-31.9523, 115.8613, "Australia/Perth"),
      Triple(-33.4489, -70.6693, "America/Santiago"),
      Triple(21.3069, -157.8583, "Pacific/Honolulu"),
      Triple(39.7684, -86.1581, "America/Indiana/Indianapolis"),
      Triple(34.4839, -114.3225, "America/Phoenix"),
      Triple(32.5149, -117.0382, "America/Tijuana"),
      Triple(50.4501, 30.5234, "Europe/Kyiv"),
      Triple(30.0, -40.0, "Etc/GMT+3"),
    )

  @Test fun citiesTakeTheSiteZone() {
    for ((lat, lng, zone) in cities) assertEquals("$lat, $lng", zone, zones.at(lat, lng))
  }

  @Test fun theSeaIsNamedByItsLongitude() {
    assertEquals("Etc/GMT", Zones.nautical(3.0))
    assertEquals("Etc/GMT-9", Zones.nautical(135.0))
    assertEquals("Etc/GMT+12", Zones.nautical(-179.0))
  }
}
