package org.wikisubmission.android.design

import android.graphics.RuntimeShader
import android.os.Build
import android.provider.Settings
import androidx.annotation.RequiresApi
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.runtime.withFrameNanos
import kotlin.math.pow
import org.wikisubmission.tokens.LocalDarkAppearance
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/*
 * The drawn things, ported from the iOS app's `TileField.metal` and `Drawing.metal`, which are the
 * site's: the drifting dots where a tile has no picture, and a room's backdrop. They are runtime
 * shaders, which Android draws from version 13; before it a tile keeps its plain tone and a room
 * opens without its drawing. The site's hashes use unsigned bit arithmetic, which these shaders
 * lack, so a field's dots fall where they will rather than where the site's do; the look is the
 * same.
 */

/** The dots, lit by a slow tide in the order a printed halftone lights them. */
private const val TILE_FIELD = """
uniform float2 view;
uniform float time;
uniform float3 dots;
uniform float4 look;

float h2(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }

float field(float2 p) {
  float2 b = floor(p);
  float2 f = p - b;
  float2 e = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(h2(b), h2(b + float2(1.0, 0.0)), e.x), mix(h2(b + float2(0.0, 1.0)), h2(b + float2(1.0, 1.0)), e.x), e.y);
}

float turnOf(float2 cell) {
  float x = mod(cell.x, 4.0);
  float y = mod(cell.y, 4.0);
  float x0 = mod(x, 2.0);
  float y0 = mod(y, 2.0);
  float x1 = floor(x / 2.0);
  float y1 = floor(y / 2.0);
  float order = mod(x0 + y0, 2.0) * 8.0 + y0 * 4.0 + mod(x1 + y1, 2.0) * 2.0 + y1;
  return (order + 0.5) / 16.0;
}

half4 main(float2 position) {
  float size = look.x;
  float2 at = position / size;
  float2 cell = floor(at);
  float2 within = fract(at) - 0.5;
  float2 p = cell * size / view.y * look.y;
  float drift = time * 0.05;
  float tide = field(p + float2(drift, -drift * 0.6)) * 0.65 + field(p * 2.3 - float2(drift * 0.8, drift * 0.3) + 7.1) * 0.35;
  float reach = clamp((tide - 0.56) * look.z * 1.5 + 0.3, 0.0, 0.85);
  float lit = step(turnOf(cell), reach);
  float disc = 1.0 - smoothstep(0.3, 0.42, length(within));
  float cover = lit * disc * look.w;
  return half4(half3(dots * cover), half(cover));
}
"""

/** A room's drawing: the echo, sound moving in waves, Music's, with its light and its color. */
private const val DRAWING = """
uniform float2 view;
uniform float4 look;
uniform float3 accent;
uniform float3 amber;
uniform float rtl;

float sq(float x) { return x * x; }

float speck(float2 p) { return fract(sin(dot(floor(p), float2(12.9898, 78.233))) * 43758.5453) - 0.5; }

float2 fittedStage(float2 v, float2 pixel, float2 center, float2 size) {
  float wide = smoothstep(0.9, 1.6, v.x / v.y);
  float2 room = v * float2(mix(0.58, 0.48, wide), mix(0.64, 0.80, wide));
  float unit = min(room.x / size.x, room.y / size.y);
  float trailing = v.x * 0.95 - size.x * unit * 0.5;
  float2 anchor = float2(min(v.x * mix(0.64, 0.80, wide), trailing), v.y * mix(0.61, 0.54, wide));
  return center + (pixel - anchor) / unit;
}

float4 soundWaves(float t, float2 p) {
  float x = p.x;
  float taper = exp(-sq(x / 0.51));
  float phase = x * 5.8 - t * 0.39;
  float center = x * 0.17 + 0.084 * sin(phase) + 0.037 * sin(phase * 1.57 + 0.72);
  float spread = 0.038 + 0.057 * sq(sin(x * 3.6 + t * 0.14 + 0.5));
  float strands = 0.0;
  float crest = 0.0;
  for (int i = -1; i <= 1; i++) {
    float voice = float(i);
    float d = p.y - center - voice * (spread + 0.021 * sin(phase + voice * 0.72));
    float width = 0.031 + 0.010 * abs(voice) + 0.012 * (1.0 - taper);
    float strand = exp(-sq(d / width)) * (1.0 - 0.23 * abs(voice));
    strands += strand;
    crest = max(crest, strand);
  }
  float waves = strands * sq(taper);
  float spill = exp(-sq((p.y - center) / 0.16)) * taper;
  return float4(waves * 0.205 + spill * 0.11, 0.0, waves * 0.15 + spill * 0.11, crest * sq(taper) * 0.43);
}

half4 main(float2 position) {
  float t = look.x;
  float presence = look.y;
  float gain = look.z;
  bool lightPage = look.w > 0.5;
  float2 pixel = float2(position.x, view.y - position.y);
  if (rtl > 0.5) pixel.x = view.x - pixel.x;
  float4 lit = soundWaves(t, fittedStage(view, pixel, float2(0.0), float2(1.18, 0.68)));

  const float ceiling = 0.66;
  float light = max(lit.x, 0.0);
  float dither = speck(position) / 255.0;
  float3 hot = amber / max(max(max(amber.r, amber.g), amber.b), 0.001);
  if (lightPage) {
    float level = 1.0 - exp(-lit.b * gain * 0.61);
    float core = smoothstep(0.04, 1.02, lit.a);
    float warmMix = smoothstep(0.12, 0.46, lit.y);
    float3 full = accent / max(max(accent.r, accent.g), max(accent.b, 0.001));
    float3 tint = mix(accent, full, 0.33);
    float3 lightTint = mix(float3(1.0), (hot + (1.0 - hot) * 0.12), warmMix * 0.36);
    float3 color = pow(mix(tint, lightTint, core * 0.90), float3(1.0 / 2.2));
    float cover = clamp(level * 0.78 * presence + dither, 0.0, 1.0);
    return half4(half3(color * cover), half(cover));
  }
  float warmth = clamp(lit.y, 0.0, 1.0) * 0.7;
  float3 base = mix(accent, hot + (1.0 - hot) * 0.35, warmth);
  float3 highlight = accent + (1.0 - accent) * 0.85;
  float level = 1.0 - exp(-light * gain * 0.45);
  float3 tint = mix(base, highlight, 0.02 + 0.42 * smoothstep(0.6, 1.0, level));
  float3 glow = pow(tint * level, float3(1.0 / 2.2));
  float peak = max(max(glow.r, glow.g), glow.b);
  glow *= ceiling * (1.0 - exp(-peak / ceiling)) / max(peak, 0.0001);
  float cover = clamp(level * 1.7, 0.0, 1.0) * presence;
  return half4(half3(max(glow + dither, float3(0.0)) * cover), half(cover));
}
"""

/** Whether the system asks for no decorative motion: animations turned off. */
@Composable
fun motionReduced(): Boolean {
  val context = LocalContext.current
  return remember { Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }
}

/**
 * A drawing's own time in seconds, from `start`, at `fps` frames a second while `moving`; still
 * where motion is reduced. The frames stop with the window out of sight, as Compose's clock does.
 */
@Composable
fun drawnTime(start: Float, moving: Boolean, fps: Int = 30): State<Float> {
  val time = remember { mutableFloatStateOf(start) }
  val still = motionReduced()
  LaunchedEffect(moving, still) {
    if (!moving || still) return@LaunchedEffect
    val step = 1_000_000_000L / fps
    var origin = -1L
    var last = 0L
    while (true) {
      withFrameNanos { now ->
        if (origin < 0) origin = now - ((time.floatValue - start) * 1e9f).toLong()
        if (now - last >= step) {
          last = now
          time.floatValue = start + (now - origin) / 1e9f
        }
      }
    }
  }
  return time
}

/** Where in the field a seed looks, as the site's `seedOf` hashes it (FNV-1a), from 1 to 1000. */
private fun offset(seed: String): Float {
  var hash = 2_166_136_261u
  for (unit in seed) {
    hash = hash xor unit.code.toUInt()
    hash *= 16_777_619u
  }
  return (hash % 1000u + 1u).toFloat()
}

/**
 * A tile's ground where it has no picture, as the iOS app's `TileField`: its tone, the dots in the
 * tone lightened toward white drifting over it. `moving` where the tile is large enough to show it.
 */
@Composable
fun TileField(tone: Tone, seed: String, modifier: Modifier = Modifier, moving: Boolean = true) {
  val ground = tone.color
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
    Box(modifier.drawWithCache { onDrawBehind { drawRect(ground) } })
    return
  }
  val time = drawnTime(offset(seed), moving, fps = 24)
  Box(modifier.tileField(ground, time))
}

@RequiresApi(Build.VERSION_CODES.TIRAMISU)
private fun Modifier.tileField(ground: Color, time: State<Float>): Modifier =
  drawWithCache {
    val shader = RuntimeShader(TILE_FIELD)
    val brush = ShaderBrush(shader)
    // The tone lightened toward white, as the site's `dotsOf` does.
    fun lighten(v: Float) = v + (1 - v) * 0.6f
    shader.setFloatUniform("dots", lighten(ground.red), lighten(ground.green), lighten(ground.blue))
    shader.setFloatUniform("view", size.width, size.height)
    // The site's look: a dot's size, the pattern's scale, its density and strength.
    shader.setFloatUniform("look", DOT * density, 3f, 1.6f, 0.5f)
    onDrawBehind {
      drawRect(ground)
      shader.setFloatUniform("time", time.value)
      drawRect(brush)
    }
  }

/** The drawings by the site's names; Music's is the echo, the one Android draws so far. */
enum class Drawing { Echo }

/**
 * A room's drawing behind its opening, as the iOS app's `Backdrop`: forming in once over the
 * tokens' `form`, in the room's hue, fading into the page at its foot. `prominence` is how strongly
 * the hue reads, 1 the site's header.
 */
@Composable
fun Backdrop(hue: Tone, modifier: Modifier = Modifier, prominence: Float = 1f, @Suppress("UNUSED_PARAMETER") drawing: Drawing = Drawing.Echo) {
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
  val accent = hue.color
  val amber = WSTokens.Color.tileAmber.color
  val light = !LocalDarkAppearance.current
  val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
  val still = motionReduced()
  val time = drawnTime(if (still) SETTLED else 0f, moving = true)
  Box(modifier.drawing(accent, amber, light, rtl, prominence, time, still))
}

@RequiresApi(Build.VERSION_CODES.TIRAMISU)
private fun Modifier.drawing(accent: Color, amber: Color, light: Boolean, rtl: Boolean, prominence: Float, time: State<Float>, still: Boolean): Modifier =
  graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
    .drawWithContent {
      drawContent()
      // Fades the foot into the page, as the site's title band does.
      drawRect(Brush.verticalGradient(0f to Color.Black, 0.55f to Color.Black, 1f to Color.Transparent), blendMode = BlendMode.DstIn)
    }
    .drawWithCache {
      val shader = RuntimeShader(DRAWING)
      val brush = ShaderBrush(shader)
      shader.setFloatUniform("view", size.width, size.height)
      shader.setFloatUniform("accent", linear(accent.red), linear(accent.green), linear(accent.blue))
      shader.setFloatUniform("amber", linear(amber.red), linear(amber.green), linear(amber.blue))
      shader.setFloatUniform("rtl", if (rtl) 1f else 0f)
      onDrawBehind {
        val t = time.value
        val ramp = if (still) 1f else (t * 1000f / WSTokens.Motion.Duration.form).coerceIn(0f, 1f)
        val presence = ramp * ramp * (3 - 2 * ramp)
        shader.setFloatUniform("look", t, presence, 6f * prominence, if (light) 1f else 0f)
        drawRect(brush)
      }
    }

/** A channel in the linear light the shaders mix in. */
private fun linear(c: Float): Float = if (c <= 0.04045f) c / 12.92f else ((c + 0.055f) / 1.055f).pow(2.4f)

/** A dot's side in points, the site's `LOOK`. */
private const val DOT = 4f

/** The moment a still drawing shows, settled, as the iOS app's Reduce Motion frame. */
private const val SETTLED = 8f
