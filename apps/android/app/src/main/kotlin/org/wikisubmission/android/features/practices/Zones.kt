package org.wikisubmission.android.features.practices

import java.io.InputStream
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * The time zone at a point, read from `zones.bin`, the quadtree `scripts/zones.mjs` draws from
 * the geo-tz boundaries the site reads a city's zone from, so the phone keeps the zone the site
 * would give the same city. Accurate to a tile about five kilometers across: a city's center a
 * few kilometers from a border may take the neighbor's zone, which the tree trades for its size.
 * At sea it is the nautical zone of the longitude, as geo-tz gives it.
 */
class Zones private constructor(private val names: Array<String>, private val nodes: IntArray, private val end: IntArray) {
  /** The zone at a point, as "America/Phoenix". */
  fun at(latitude: Double, longitude: Double): String {
    var south = -90.0
    var west = -180.0
    var height = 180.0
    var width = 360.0
    val lat = latitude.coerceIn(-90.0, 90.0)
    val lng = (longitude + 180.0).mod(360.0) - 180.0
    var node = 0
    while (nodes[node] == SPLIT) {
      height /= 2
      width /= 2
      val north = lat >= south + height
      val east = lng >= west + width
      if (north) south += height
      if (east) west += width
      // The four children follow the split in order, each after the subtree before it.
      var child = node + 1
      repeat((if (north) 2 else 0) + (if (east) 1 else 0)) { child = end[child] + 1 }
      node = child
    }
    return if (nodes[node] == SEA) nautical(lng) else names[nodes[node] - 2]
  }

  companion object {
    private const val SPLIT = 0
    private const val SEA = 1

    /** geo-tz's zone at sea: a strip fifteen degrees wide, named with POSIX's inverted sign. */
    fun nautical(longitude: Double): String {
      val hours = (longitude / 15).roundToInt()
      return when {
        hours == 0 -> "Etc/GMT"
        hours > 0 -> "Etc/GMT-$hours"
        else -> "Etc/GMT+${abs(hours)}"
      }
    }

    /** Reads the tree, and where each node's subtree ends, so a lookup can step past a sibling. */
    fun read(input: InputStream): Zones {
      val bytes = input.use { it.readBytes() }
      require(bytes.size > 5 && String(bytes, 0, 4, Charsets.US_ASCII) == "WSTZ" && bytes[4].toInt() == 1) { "zones.bin is not a WSTZ 1 file" }
      var at = 5
      fun varint(): Int {
        var value = 0
        var shift = 0
        while (true) {
          val b = bytes[at++].toInt() and 0xff
          value = value or ((b and 0x7f) shl shift)
          if (b < 0x80) return value
          shift += 7
        }
      }
      val names = Array(varint()) {
        val length = varint()
        String(bytes, at, length, Charsets.UTF_8).also { at += length }
      }
      // A varint per node, so there are no more nodes than bytes left.
      var nodes = IntArray(bytes.size - at)
      var count = 0
      while (at < bytes.size) nodes[count++] = varint()
      nodes = nodes.copyOf(count)
      // From the last node back: a leaf ends at itself, a split where its fourth child ends.
      val end = IntArray(count)
      for (i in count - 1 downTo 0) {
        if (nodes[i] != SPLIT) {
          end[i] = i
        } else {
          var child = i + 1
          repeat(3) { child = end[child] + 1 }
          end[i] = end[child]
        }
      }
      return Zones(names, nodes, end)
    }
  }
}
