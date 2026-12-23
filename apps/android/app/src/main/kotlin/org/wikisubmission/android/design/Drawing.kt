package org.wikisubmission.android.design

import androidx.compose.runtime.rememberUpdatedState
import kotlin.math.sin
import kotlin.math.cos
import kotlin.math.asin
import kotlin.math.PI
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.foundation.lazy.LazyListState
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

/**
 * What every drawing shares: its uniforms, the scenes more than one drawing shows, and the pass
 * that turns a scene's light into color on either page. `look` is the time, the presence of the
 * fade in, the gain and whether the page is light. A drawing adds its own `main`: the rooms' below,
 * and the onboarding's (`OnboardingBackdrop`).
 */
internal const val SCENES = """
uniform float2 view;
uniform float4 look;
uniform float3 accent;
uniform float3 amber;
uniform float rtl;

float sq(float x) { return x * x; }

float speck(float2 p) { return fract(sin(dot(floor(p), float2(12.9898, 78.233))) * 43758.5453) - 0.5; }

float h2(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }

float noise(float2 p) {
  float2 i = floor(p);
  float2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + float2(1.0, 0.0)), f.x), mix(h2(i + float2(0.0, 1.0)), h2(i + float2(1.0, 1.0)), f.x), f.y);
}

float fbm(float2 p) {
  float sum = 0.0;
  float weight = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += weight * noise(p);
    p = float2(0.8 * p.x + 0.6 * p.y, -0.6 * p.x + 0.8 * p.y) * 2.02 + float2(3.1, 1.7);
    weight *= 0.5;
  }
  return sum;
}

float box(float2 q, float2 half_, float soft) {
  float2 d = abs(q) - half_;
  return 1.0 - smoothstep(-soft, soft, max(d.x, d.y));
}

float2 stage(float2 v, float2 pixel, float2 focus) {
  float wide = smoothstep(0.9, 1.6, v.x / v.y);
  float unit = mix(max(v.x * 1.1, v.y * 0.6), max(v.y * 1.15, 260.0), wide);
  float x = (pixel.x - mix(0.56, 0.80, wide) * v.x) / unit + focus.x;
  float hung = 1.0 - (v.y - pixel.y) / unit;
  float centered = focus.y + (pixel.y - 0.5 * v.y) / unit;
  return float2(x, mix(hung, centered, wide));
}

float4 window(float t, float2 p) {
  float2 q = p - float2(0.60, 0.70);
  q.x += q.y * 0.42;
  float soft = 0.030;
  float pane = box(q, float2(0.27, 0.22), soft);
  float bars = box(q, float2(0.011, 0.30), soft * 0.6) + box(float2(q.x, q.y - 0.075), float2(0.30, 0.009), soft * 0.6) + box(float2(q.x, q.y + 0.075), float2(0.30, 0.009), soft * 0.6);
  float2 sway = float2(sin(t * 0.3) * 0.03, cos(t * 0.22) * 0.02);
  float leaves = smoothstep(0.46, 0.60, fbm(p * 4.0 + sway + 2.0)) * 0.75;
  float boughs = smoothstep(0.42, 0.66, fbm(p * 2.0 - sway + 7.0)) * 0.4;
  float light = pane * (1.0 - clamp(bars, 0.0, 1.0) * 0.9) * (1.0 - leaves) * (1.0 - boughs);
  float spill = box(q, float2(0.27, 0.22), 0.07);
  float glass = (0.50 + 0.50 * (1.0 - leaves) * (1.0 - boughs)) * (1.0 - clamp(bars, 0.0, 1.0) * 0.55);
  float bright = exp(-dot(q, q) * 8.0) * glass * spill;
  return float4(light + pane * 0.03, 0.30, spill * (0.22 + 0.42 * glass), bright);
}

float2 fittedStage(float2 v, float2 pixel, float2 center, float2 size) {
  float wide = smoothstep(0.9, 1.6, v.x / v.y);
  float2 room = v * float2(mix(0.58, 0.48, wide), mix(0.64, 0.80, wide));
  float unit = min(room.x / size.x, room.y / size.y);
  float trailing = v.x * 0.95 - size.x * unit * 0.5;
  float2 anchor = float2(min(v.x * mix(0.64, 0.80, wide), trailing), v.y * mix(0.61, 0.54, wide));
  return center + (pixel - anchor) / unit;
}

float4 flourish(float t, float2 v, float2 pixel) {
  float wide = smoothstep(1.0, 3.0, v.x / v.y);
  float2 p = (pixel - v * float2(mix(0.50, 0.73, wide), 0.54)) / v.y;
  p.x /= max(1.0, v.x / v.y * 0.44);
  float light = 0.0;
  float highlights = 0.0;
  float transmission = 1.0;
  for (int i = 0; i < 16; i++) {
    float depth = (float(i) + 0.5) * 0.0925 - 0.74;
    float perspective = 1.0 + depth * 0.38;
    float y = p.y * perspective + depth * 0.11;
    float phase = y * 4.9 - t * 0.34;
    float bend = 0.20 * sin(phase * 0.70 + 0.2) + 0.06 * sin(phase * 1.6 + depth * 3.2);
    float angle = phase + 0.43 * sin(phase * 0.72 + depth * 2.1);
    float c = cos(angle);
    float s = sin(angle);
    float2 q = float2(p.x * perspective - bend, depth + 0.12 * sin(phase + 0.54));
    float2 across = float2(c * q.x - s * q.y, s * q.x + c * q.y);
    float width = 3.12 + 0.65 * sin(phase * 0.85 + 0.2);
    float2 shape = float2(1.61, width);
    float radius = length(across * shape);
    float contour = 0.93 + 0.14 * sin(phase * 1.32 + across.x * 4.4 + depth * 2.6);
    float haze = exp(-1.35 * sq(radius));
    float shoulder = exp(-sq((radius - contour) / 0.19));
    float2 normal = across * shape * shape;
    float angleToView = abs(dot(normal, float2(-s, c))) / max(length(normal), 0.001);
    float rim = shoulder * (1.0 - smoothstep(0.10, 0.62, angleToView));
    float facing = 0.24 + 0.76 * smoothstep(-0.55, 0.76, cos(phase * 0.82 + across.x * 5.5 + depth * 3.4));
    float crease = exp(-sq((across.y + across.x * 0.38 - sin(phase) * 0.22) / 0.16));
    float brightness = facing * (1.0 - 0.52 * crease);
    light += transmission * (haze * 0.079 + shoulder * 0.118 + rim * 0.33) * brightness;
    highlights += transmission * rim * brightness * 0.22;
    transmission *= 1.0 - (haze * 0.075 + shoulder * 0.13);
  }
  float flow = p.y * 5.5 - t * 0.38;
  float curve = p.x - 0.17 * sin(flow) - 0.055 * sin(flow * 1.6 + 0.7) - p.y * 0.19;
  float nearFold = curve - 0.095 * sin(flow * 0.63 + 0.9);
  float farFold = curve - 0.28 - 0.11 * sin(flow * 0.82 + 2.4);
  float nearWeight = 0.45 + 0.55 * sq(cos(flow * 0.53 + 0.95));
  float farWeight = 0.36 + 0.64 * sq(sin(flow * 0.67 + 0.60));
  float creaseLight = max(exp(-sq(nearFold / 0.033)) * nearWeight, exp(-sq(farFold / 0.045)) * farWeight);
  float shadow = max(exp(-sq((nearFold + 0.049) / 0.075)) * nearWeight, exp(-sq((farFold - 0.063) / 0.085)) * farWeight * 0.82);
  float grazing = creaseLight * smoothstep(0.025, 0.19, light);
  light = light * (1.0 - 0.58 * shadow) + 0.21 * grazing;
  highlights = max(highlights, 0.78 * grazing);
  float reach = exp(-sq(p.x / 0.93) - sq(p.y / 1.04));
  return float4(light, 0.0, light * 0.51, highlights) * reach;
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

float4 firstLight(float t, float2 p, bool softDay) {
  float2 sun = float2(0.06, 0.095 + 0.012 * sin(t * 0.18));
  float distanceToSun = length(p - sun);
  float reach = exp(-sq((p.x - sun.x) / 0.39));
  float farBank = -0.048 + 0.023 * sin(p.x * 6.5 + 1.2) + 0.014 * sin(p.x * 11.0 - 0.80);
  float nearBank = -0.145 + 0.029 * sin(p.x * 5.0 - 1.4);
  float glimmer = sin(p.x * 38.0 - t * 0.76) * 0.009;
  float gold = exp(-sq((p.y - farBank) / 0.026)) * reach;
  float shade = exp(-sq((p.y - nearBank) / 0.053)) * reach;
  float reflection = exp(-sq((p.x - sun.x) / 0.17) - sq((p.y + 0.11 + glimmer) / 0.054));
  float disc = exp(-sq(distanceToSun / 0.063));
  float halo = exp(-sq(distanceToSun / 0.17));
  float tint = disc * 0.25 + halo * 0.43 + gold * 0.19 + shade * 0.11 + reflection * 0.14;
  float highlight = disc * 0.96 + reflection * 0.40 + gold * 0.20;
  float glow = disc * 0.86 + halo * 0.25 + gold * 0.28 + shade * 0.13 + reflection * 0.25;
  if (softDay) {
    // Spread the violet around the same sun, with less color along the shore.
    float mist = exp(-sq(distanceToSun / 0.197));
    tint = disc * 0.12 + mist * 0.27 + gold * 0.12 + shade * 0.075 + reflection * 0.085;
    highlight = exp(-sq(distanceToSun / 0.072)) * 0.78 + reflection * 0.30 + gold * 0.16;
  }
  return float4(glow, 0.47 * clamp(disc + reflection * 0.7, 0.0, 1.0), tint, highlight);
}

half4 drawingColor(float4 lit, float2 position, float presence, float gain, bool lightPage) {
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

/**
 * A room's drawing, with its light and its color: the flourish, broad folds of light, the Quran's
 * and where a screen has none of its own; a window's light on a wall crossed by the shade of
 * leaves, Explore's foot; the echo, sound moving in waves, Music's.
 */
private const val DRAWING = SCENES + """
uniform float scene;

half4 main(float2 position) {
  float t = look.x;
  float presence = look.y;
  float gain = look.z;
  bool lightPage = look.w > 0.5;
  float2 pixel = float2(position.x, view.y - position.y);
  if (rtl > 0.5) pixel.x = view.x - pixel.x;
  float4 lit;
  if (scene > 2.5) lit = firstLight(t, fittedStage(view, pixel, float2(0.0), float2(0.98, 0.57)), lightPage);
  else if (scene > 1.5) lit = soundWaves(t, fittedStage(view, pixel, float2(0.0), float2(1.18, 0.68)));
  else if (scene > 0.5) lit = lightPage ? window(t, fittedStage(view, pixel, float2(0.60, 0.70), float2(0.86, 0.63))) : window(t, stage(view, pixel, float2(0.60, 0.68)));
  else lit = flourish(t, view, pixel);
  return drawingColor(lit, position, presence, gain, lightPage);
}
"""

/**
 * The meridians, the site's globe, turning: each pixel finds the two points of the sphere under it,
 * the near and the far, and how far each lies from the nearest meridian and parallel, measured on
 * the screen so a line stays a hairline wherever it runs. As the iOS app's `Globe.metal`.
 */
private const val GLOBE = """
uniform float2 center;
uniform float radius;
uniform float2 spin;
uniform float2 elevation;
uniform float3 look;
uniform float2 widths;
uniform float4 fade;
uniform float4 ink;

const float PI = 3.14159265;
const float MERIDIANS = 16.0;
const float PARALLELS = 7.0;

float strength(float facing) { return facing >= 0.0 ? 0.35 + 0.65 * facing : 0.35 + 0.2 * facing; }

// Project the latitude and longitude gradients onto the screen. This measures the line
// before folding the distance about its center, so a moving hairline keeps its weight.
float layer(float2 q, float pixel, float d, float turn, float width) {
  float y = q.y * elevation.y - d * elevation.x;
  float z = q.y * elevation.x + d * elevation.y;
  float ring = max(length(float2(q.x, z)), 1e-5);
  float lon = atan(q.x, z) - turn;
  float lat = asin(clamp(-y, -1.0, 1.0));
  float stepAngle = 2.0 * PI / MERIDIANS;
  float toMeridian = abs(fract(lon / stepAngle + 0.5) - 0.5) * stepAngle;
  float spacing = PI / (PARALLELS + 1.0);
  float limit = (PARALLELS - 1.0) * 0.5;
  float parallel = clamp(floor(lat / spacing + 0.5), -limit, limit) * spacing;

  // The slope diverges at the rim. Limit it to the depth one half pixel inside.
  float depth = ring * max(abs(d), sqrt(pixel));
  float meridianPixels = toMeridian * ring * depth / (pixel * length(float2(depth, q.x * elevation.y)));
  float parallelPixels = abs(lat - parallel) * depth / (pixel * length(float2(depth, elevation.x + y * d)));
  float pole = smoothstep(0.02, 0.25, ring);
  float meridian = clamp(width * 0.5 + 0.5 - meridianPixels, 0.0, 1.0) * pole;
  float parallelInk = clamp(width * 0.5 + 0.5 - parallelPixels, 0.0, 1.0) * (0.3 + 0.5 * cos(parallel));
  return max(meridian, parallelInk) * strength(d);
}

half4 main(float2 position) {
  float turn = look.x;
  float presence = look.y;
  float pixel = look.z / radius;
  float2 offset = position - center;
  float2 turned = float2(offset.x * spin.y + offset.y * spin.x, -offset.x * spin.x + offset.y * spin.y);
  float2 q = turned / radius;
  float r = length(q);
  float level = clamp(widths.y * 0.5 + 0.5 - abs(r - 1.0) / pixel, 0.0, 1.0);
  if (r < 1.0) {
    float depth = sqrt(max(0.0, 1.0 - dot(q, q)));
    level = max(level, layer(q, pixel, depth, turn, widths.x));
    level = max(level, layer(q, pixel, -depth, turn, widths.y));
  }
  float progress = dot(position, fade.xy) + fade.z;
  float alpha = level * ink.w * presence * clamp(progress * fade.w, 0.0, 1.0);
  return half4(half3(ink.rgb * alpha), half(alpha));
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

/** The drawings by the site's names that Android draws so far, each its number in the shader. */
enum class Drawing { Flourish, Window, Echo, Dawn }

/**
 * A room's drawing behind its opening, as the iOS app's `Backdrop`: forming in once over the
 * tokens' `form`, in the room's hue, fading into the page at its foot. `prominence` is how strongly
 * the hue reads, 1 the site's header.
 */
@Composable
fun Backdrop(drawing: Drawing, modifier: Modifier = Modifier, hue: Tone = WSTokens.Color.accent, prominence: Float = 1f, fade: Boolean = true) {
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
  val accent = hue.color
  val amber = WSTokens.Color.tileAmber.color
  val light = !LocalDarkAppearance.current
  val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
  val still = motionReduced()
  val time = drawnTime(if (still) SETTLED else 0f, moving = true)
  Box(modifier.drawing(drawing, accent, amber, light, rtl, prominence, time, still, fade))
}

/**
 * A room's drawing as a still picture, settled, for a surface that cannot run a shader, as a Home
 * screen widget: in `light` or dark, its foot fading out as `Backdrop`'s does. Null before Android
 * 13, where `Backdrop` draws nothing either.
 */
fun drawnPicture(drawing: Drawing, width: Int, height: Int, light: Boolean, hue: Tone = WSTokens.Color.accent, prominence: Float = 1f): android.graphics.Bitmap? =
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) null
  // A picture the phone cannot draw leaves the surface its plain tone, as `Backdrop` does.
  else runCatching { picture(drawing, width, height, light, hue, prominence) }.getOrNull()

/**
 * Drawn on the GPU, since a runtime shader draws nowhere else: recorded into a render node, drawn
 * into an image's buffer, and copied out as an ordinary bitmap another process can show.
 */
@RequiresApi(Build.VERSION_CODES.TIRAMISU)
private fun picture(drawing: Drawing, width: Int, height: Int, light: Boolean, hue: Tone, prominence: Float): android.graphics.Bitmap {
  val accent = if (light) hue.light else hue.dark
  val amber = WSTokens.Color.tileAmber.let { if (light) it.light else it.dark }
  val shader = RuntimeShader(DRAWING)
  shader.setFloatUniform("view", width.toFloat(), height.toFloat())
  shader.setFloatUniform("accent", linear(accent.red), linear(accent.green), linear(accent.blue))
  shader.setFloatUniform("amber", linear(amber.red), linear(amber.green), linear(amber.blue))
  shader.setFloatUniform("rtl", 0f)
  shader.setFloatUniform("scene", drawing.ordinal.toFloat())
  shader.setFloatUniform("look", SETTLED, 1f, 6f * prominence, if (light) 1f else 0f)
  val fade =
    android.graphics.Paint().apply {
      this.shader =
        android.graphics.LinearGradient(
          0f, 0f, 0f, height.toFloat(),
          intArrayOf(android.graphics.Color.BLACK, android.graphics.Color.BLACK, android.graphics.Color.TRANSPARENT),
          floatArrayOf(0f, 0.55f, 1f),
          android.graphics.Shader.TileMode.CLAMP,
        )
      xfermode = android.graphics.PorterDuffXfermode(android.graphics.PorterDuff.Mode.DST_IN)
    }
  val reader =
    android.media.ImageReader.newInstance(
      width, height, android.graphics.PixelFormat.RGBA_8888, 1,
      android.hardware.HardwareBuffer.USAGE_GPU_SAMPLED_IMAGE or android.hardware.HardwareBuffer.USAGE_GPU_COLOR_OUTPUT,
    )
  val renderer = android.graphics.HardwareRenderer()
  try {
    val node = android.graphics.RenderNode("drawing").apply { setPosition(0, 0, width, height) }
    val canvas = node.beginRecording()
    canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), android.graphics.Paint().apply { this.shader = shader })
    canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), fade)
    node.endRecording()
    renderer.isOpaque = false
    renderer.setSurface(reader.surface)
    renderer.setContentRoot(node)
    renderer.createRenderRequest().setWaitForPresent(true).syncAndDraw()
    val image = reader.acquireNextImage() ?: error("No frame")
    image.use {
      val buffer = it.hardwareBuffer ?: error("No buffer")
      buffer.use { b ->
        val drawn = android.graphics.Bitmap.wrapHardwareBuffer(b, android.graphics.ColorSpace.get(android.graphics.ColorSpace.Named.SRGB)) ?: error("No bitmap")
        return drawn.copy(android.graphics.Bitmap.Config.ARGB_8888, false).also { drawn.recycle() }
      }
    }
  } finally {
    renderer.destroy()
    reader.close()
  }
}

/** Fades a drawing's foot into the page, as the site's title band does. */
internal fun Modifier.fadingFoot(): Modifier =
  graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
    .drawWithContent {
      drawContent()
      drawRect(Brush.verticalGradient(0f to Color.Black, 0.55f to Color.Black, 1f to Color.Transparent), blendMode = BlendMode.DstIn)
    }

@RequiresApi(Build.VERSION_CODES.TIRAMISU)
private fun Modifier.drawing(drawing: Drawing, accent: Color, amber: Color, light: Boolean, rtl: Boolean, prominence: Float, time: State<Float>, still: Boolean, fade: Boolean): Modifier =
  (if (fade) fadingFoot() else this)
    .drawWithCache {
      val shader = RuntimeShader(DRAWING)
      val brush = ShaderBrush(shader)
      shader.setFloatUniform("view", size.width, size.height)
      shader.setFloatUniform("accent", linear(accent.red), linear(accent.green), linear(accent.blue))
      shader.setFloatUniform("amber", linear(amber.red), linear(amber.green), linear(amber.blue))
      shader.setFloatUniform("rtl", if (rtl) 1f else 0f)
      shader.setFloatUniform("scene", drawing.ordinal.toFloat())
      onDrawBehind {
        val t = time.value
        val ramp = if (still) 1f else (t * 1000f / WSTokens.Motion.Duration.form).coerceIn(0f, 1f)
        val presence = ramp * ramp * (3 - 2 * ramp)
        shader.setFloatUniform("look", t, presence, 6f * prominence, if (light) 1f else 0f)
        drawRect(brush)
      }
    }

/**
 * The meridians turning behind Explore's opening, as the iOS app's `GlobeBackdrop`: large at the
 * top trailing corner, partly beyond the screen, tilted, seen a little from above, fading toward
 * the bottom leading corner. `prominence` raises the hairline's ink and weighs the near side's
 * lines a little, so the globe holds a screen.
 */
@Composable
fun GlobeBackdrop(modifier: Modifier = Modifier, prominence: Float = 1f, pace: Float = 1f, formed: Boolean = false) {
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
  val ink = WSTokens.Color.veilLine.color
  val still = motionReduced()
  val time = remember { mutableFloatStateOf(if (formed) GLOBE_FORM else 0f) }
  // Its own turn, gliding to a new pace rather than lurching, as the iOS app's `BackdropClock`.
  val turn = pacedTime(pace, ease = 0.8f, moving = !still, fps = 30) { step ->
    if (time.floatValue < GLOBE_FORM) time.floatValue += step
  }
  Box(modifier.globe(ink, prominence, time, turn, still))
}

/**
 * A drawing's own time that runs at the pace asked and eases toward a new one, the share `ease`
 * of the gap closed each second, so a change of pace speeds or slows the motion rather than
 * skipping it ahead. `fps` holds a drawing that costs more to that many frames a second.
 */
@Composable
fun pacedTime(pace: Float, ease: Float, moving: Boolean, fps: Int, onStep: (Float) -> Unit = {}): State<Float> {
  val time = remember { mutableFloatStateOf(0f) }
  val target = rememberUpdatedState(pace)
  LaunchedEffect(moving, fps) {
    if (!moving) return@LaunchedEffect
    var speed = target.value
    var last = -1L
    // A little under the whole step, so a frame that comes a moment early is not passed over.
    val wait = 900_000_000L / fps
    while (true) {
      withFrameNanos { now ->
        if (last >= 0 && now - last < wait) return@withFrameNanos
        val step = if (last < 0) 0f else minOf(0.1f, (now - last) / 1e9f)
        last = now
        speed += (target.value - speed) * minOf(1f, step * ease)
        time.floatValue += step * speed
        onStep(step)
      }
    }
  }
  return time
}

@RequiresApi(Build.VERSION_CODES.TIRAMISU)
private fun Modifier.globe(ink: Color, prominence: Float, time: State<Float>, turn: State<Float>, still: Boolean): Modifier =
  drawWithCache {
    val shader = RuntimeShader(GLOBE)
    // Project onto the same diagonal as the mask, without a second offscreen pass.
    val held = if (prominence > 1f) 0.42f else 0.3f
    val gone = if (prominence > 1f) 0.92f else 0.85f
    val squared = (size.width * size.width + size.height * size.height).coerceAtLeast(1f)
    shader.setFloatUniform("fade", size.width / squared, -size.height / squared, gone - size.width * size.width / squared, 1f / (gone - held))
    val brush = ShaderBrush(shader)
    val radius = maxOf(size.width, size.height) * 0.8f
    val hairline = WSTokens.hairline.toPx()
    val near = hairline * (1 + 0.5f * maxOf(0f, prominence - 1f))
    shader.setFloatUniform("radius", radius)
    shader.setFloatUniform("spin", sin(GLOBE_TILT), cos(GLOBE_TILT))
    shader.setFloatUniform("elevation", sin(GLOBE_ELEVATION), cos(GLOBE_ELEVATION))
    shader.setFloatUniform("widths", near, hairline)
    shader.setFloatUniform("ink", ink.red, ink.green, ink.blue, minOf(1f, ink.alpha * prominence))
    onDrawBehind {
      val t = time.value
      val ramp = if (still) 1f else (t / GLOBE_FORM).coerceIn(0f, 1f)
      val presence = ramp * ramp * (3 - 2 * ramp)
      // It settles a little as it forms.
      shader.setFloatUniform("center", size.width * 0.92f, size.height * 0.02f - (1 - presence) * GLOBE_SETTLE * density)
      shader.setFloatUniform("look", if (still) 0f else turn.value * GLOBE_TURN, presence, 1f)
      drawRect(brush)
    }
  }

/** Only the drawing's layer follows every pixel. The bar and page change at the two edges. */
class HeaderScroll(list: LazyListState, density: androidx.compose.ui.unit.Density) {
  val offset by derivedStateOf {
    if (list.firstVisibleItemIndex > 0) DRAWN_GONE
    else with(density) { list.firstVisibleItemScrollOffset.toDp().value }.coerceAtMost(DRAWN_GONE)
  }
  val scrolled by derivedStateOf { offset > 0f }
  val visible by derivedStateOf { offset < DRAWN_GONE }
}

@Composable
fun rememberHeaderScroll(list: LazyListState): HeaderScroll {
  val density = LocalDensity.current
  return remember(list, density) { HeaderScroll(list, density) }
}

/**
 * Sets a drawing behind a room's opening, as the iOS app's `drawnHead`: from `top` (where the
 * opening starts) lifted by `lift`, reaching up under the bar and the title, staying behind at half
 * speed and fading as the room scrolls.
 */
fun Modifier.drawnHead(top: Dp, lift: Dp, scroll: HeaderScroll): Modifier =
  graphicsLayer {
    translationY = (top - lift).toPx() - scroll.offset * 0.5f * density
    alpha = 1f - scroll.offset / DRAWN_GONE
  }

/** Where a drawing behind an opening has scrolled away, in points. */
private const val DRAWN_GONE = 360f

/** A channel in the linear light the shaders mix in. */
internal fun linear(c: Float): Float = if (c <= 0.04045f) c / 12.92f else ((c + 0.055f) / 1.055f).pow(2.4f)

/** A dot's side in points, the site's `LOOK`. */
private const val DOT = 4f

/** The moment a still drawing shows, settled, as the iOS app's Reduce Motion frame. */
internal const val SETTLED = 8f

/** The globe's tilt, leaning in from the corner, and how far above the equator it is seen from. */
private val GLOBE_TILT = -24f * PI.toFloat() / 180f
private val GLOBE_ELEVATION = asin(0.16f)

/** Its calm turn in radians a second, the seconds it takes to form, and how far it settles, in points. */
private val GLOBE_TURN = PI.toFloat() / 60f
private const val GLOBE_FORM = 2f
private const val GLOBE_SETTLE = 6f
