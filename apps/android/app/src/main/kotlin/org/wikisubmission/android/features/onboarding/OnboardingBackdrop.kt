package org.wikisubmission.android.features.onboarding

import android.graphics.RuntimeShader
import android.os.Build
import androidx.annotation.RequiresApi
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Easing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import kotlinx.coroutines.flow.first
import org.wikisubmission.android.design.SCENES
import org.wikisubmission.android.design.SETTLED
import org.wikisubmission.android.design.fadingFoot
import org.wikisubmission.android.design.linear
import org.wikisubmission.android.design.motionReduced
import org.wikisubmission.android.design.pacedTime
import org.wikisubmission.tokens.LocalDarkAppearance
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/** The views through the gate, each its number in the shader (`JOURNEY`), as in the iOS app's. */
enum class Scene { Entrance, Passage, Gallery, Horizon, Town, Signals, Folds }

/** Where the gate's view stands: at a scene, or on its way from one to the next. */
@Stable
class Journey(start: Scene) {
  var from by mutableStateOf(start)
    private set
  var to by mutableStateOf(start)
    private set
  val progress = Animatable(1f)

  /** Goes on to `next` over the tokens' `form`; a scene already in view keeps its light moving. */
  suspend fun advance(next: Scene) {
    if (next == to) return
    progress.snapTo(0f)
    from = to
    to = next
    progress.animateTo(1f, tween(WSTokens.Motion.Duration.form, easing = smooth))
  }

  /** Returns once the view has arrived, so one change never cuts another short. */
  suspend fun settle() {
    snapshotFlow { progress.isRunning }.first { !it }
  }
}

/**
 * The view through the gate, as the iOS app's `OnboardingBackdrop`: one drawing that stays as the
 * words and scenes change. The door opens once, the light quickens while the gate is `crossing`
 * between stages, and the foot fades where it meets the words. With animations off it is one still
 * frame; before Android 13, which cannot draw it, the page stands alone.
 */
@Composable
fun OnboardingBackdrop(journey: Journey, crossing: Boolean, modifier: Modifier = Modifier) {
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
  val still = motionReduced()
  val presence = remember { Animatable(if (still) 1f else 0f) }
  val door = remember { Animatable(if (still) 1f else 0f) }
  LaunchedEffect(Unit) { presence.animateTo(1f, tween(FORM, easing = smooth)) }
  LaunchedEffect(Unit) { door.animateTo(1f, tween(DOOR, delayMillis = DOOR_REST, easing = smooth)) }
  val gentle = journey.to == Scene.Horizon || journey.from == Scene.Folds || journey.to == Scene.Folds
  val pace = if (!crossing && !journey.progress.isRunning) 1f else if (gentle) 1.25f else 2.5f
  val time = pacedTime(pace, ease = 2.5f, moving = !still, fps = 30)
  val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
  Box(
    modifier.journey(
      journey,
      accent = WSTokens.Color.accent.color,
      amber = WSTokens.Color.tileAmber.color,
      light = !LocalDarkAppearance.current,
      rtl = rtl,
      time = { if (still) SETTLED else time.value },
      presence = { presence.value },
      door = { door.value },
    ),
  )
}

@RequiresApi(Build.VERSION_CODES.TIRAMISU)
private fun Modifier.journey(journey: Journey, accent: Color, amber: Color, light: Boolean, rtl: Boolean, time: () -> Float, presence: () -> Float, door: () -> Float): Modifier =
  fadingFoot().drawWithCache {
    val shader = RuntimeShader(JOURNEY)
    val brush = ShaderBrush(shader)
    shader.setFloatUniform("view", size.width, size.height)
    shader.setFloatUniform("accent", linear(accent.red), linear(accent.green), linear(accent.blue))
    shader.setFloatUniform("amber", linear(amber.red), linear(amber.green), linear(amber.blue))
    shader.setFloatUniform("rtl", if (rtl) 1f else 0f)
    onDrawBehind {
      val progress = journey.progress.value
      // Arrived, only the one scene is drawn.
      val from = if (progress < 1f) journey.from else journey.to
      // Going through the door opens it, however soon someone does.
      val opened = if (from == Scene.Entrance && journey.to == Scene.Passage) maxOf(door(), progress) else door()
      shader.setFloatUniform("look", time(), presence(), GAIN, if (light) 1f else 0f)
      shader.setFloatUniform("route", from.ordinal.toFloat(), journey.to.ordinal.toFloat(), progress, opened)
      drawRect(brush)
    }
  }

/** The shaders' own smoothstep, so the view and its light ease as one. */
private val smooth = Easing { it * it * (3 - 2 * it) }

/** In milliseconds: how long the view forms in, how long the door rests shut, and how long it takes to open. */
private const val FORM = 600
private const val DOOR_REST = 420
private const val DOOR = 1_300

/** How strongly the light reads, as the iOS app's. */
private const val GAIN = 6.7f

/**
 * The scenes of the iOS app's `onboardingJourney` (`Drawing.metal`), line for line: the door with
 * its seam of light, the passage behind it, a gallery of three tall panes, a shoreline at first
 * light, a town known by its windows, lights sending out ripples, and SubmissionAI's broad folds
 * of light. `route` is the scene left, the scene entered, the blend between them and how far
 * the door is open.
 */
private const val JOURNEY = SCENES + """
uniform float4 route;

float h1(float n) {
  return fract(sin(n * 127.1) * 43758.5453);
}

float4 houses(float t, float2 p, float span, float seed, float foot, float rise, float size) {
  float along = p.x / span + seed;
  float id = floor(along);
  float fx = fract(along);
  float across = abs(fx - 0.5);
  float base = foot + rise * clamp((id + 0.5 - seed) * span, 0.0, 1.0) + 0.02 * h1(id + seed + 17.0);
  float tall = (0.17 + 0.19 * h1(id + seed * 3.0)) * size;
  float inside = smoothstep(0.46, 0.41, across);
  float wall = smoothstep(base + tall + 0.008, base + tall - 0.008, p.y)
    * smoothstep(base - 0.008, base + 0.008, p.y) * inside;

  float columns = 2.0 + step(0.55, h1(id + seed + 11.0));
  float storey = (0.062 + 0.020 * h1(id + seed + 13.0)) * size;
  float2 w = float2((fx - 0.10) / 0.80 * columns, (p.y - base - 0.018 * size) / storey);
  float2 wi = floor(w);
  float2 wf = fract(w) - 0.5;
  float room = step(0.0, wi.x) * step(wi.x, columns - 1.0) * step(0.0, wi.y)
    * step((wi.y + 1.0) * storey + 0.03 * size, tall);
  float turn = t * 0.05 + h2(wi + id + seed) * 9.0;
  float was = step(0.48, h2(wi + float2(id * 7.0 + seed, floor(turn) - 1.0)));
  float now = step(0.48, h2(wi + float2(id * 7.0 + seed, floor(turn))));
  float lit = mix(was, now, smoothstep(0.0, 0.12, fract(turn))) * room;
  float glow = (0.62 + 0.38 * h2(wi + id + 5.0))
    * (0.85 + 0.15 * sin(t * (0.5 + h2(wi + id + 3.0)) + h2(wi) * 30.0));
  float pane = box(wf, float2(0.24, 0.29), 0.08) * lit * glow;
  float halo = exp(-dot(wf, wf) * 3.2) * lit * 0.30;
  float2 fromPane = max(abs(wf) - float2(0.10, 0.13), float2(0.0));
  float windowLight = exp(-sq(fromPane.x / 0.22) - sq(fromPane.y / 0.26)) * lit * glow;
  float softWall = smoothstep(base - 0.020, base + 0.025, p.y)
    * (1.0 - smoothstep(base + tall - 0.025, base + tall + 0.020, p.y))
    * (1.0 - smoothstep(0.35, 0.50, across));
  return float4(
    wall * (0.55 + 0.45 * clamp((p.y - base) / tall, 0.0, 1.0)), pane + halo,
    windowLight, softWall
  );
}

float4 town(float t, float2 p) {
  float4 far = houses(t, p, 0.120, 5.3, 0.42, 0.30, 0.74);
  float4 near = houses(t, p, 0.170, 0.0, 0.27, 0.27, 1.0);
  float sky = exp(-(1.05 - p.y) * 3.0) * 0.10 + exp(-length(p - float2(0.85, 0.95)) * 2.2) * 0.16;
  float foot = smoothstep(0.08, 0.36, p.y);
  float behind = 1.0 - near.x * 0.85;
  float windows = (far.y * 0.50 * behind + near.y) * foot;
  float walls = (far.x * 0.045 * behind + near.x * 0.085) * foot;
  float openSky = sky * (1.0 - max(near.x, far.x));
  float behindSoft = 1.0 - near.a * 0.78;
  float lamps = (far.b * behindSoft * 0.60 + near.b) * foot;
  float housesInLight = (far.a * behindSoft * 0.037 + near.a * 0.069) * foot;
  return float4(
    openSky + walls + windows, 0.55 * clamp(windows, 0.0, 1.0),
    housesInLight + lamps * 0.91, lamps * 1.23
  );
}

float4 door(float t, float2 p, float opening) {
  const float sill = 0.39;
  const float head = 0.95;
  const float hinge = 0.54;
  const float jamb = 0.83;
  float up = p.y - sill;
  float down = max(-up, 0.0);
  float edge = mix(jamb, hinge + 0.058, opening) + up * opening * 0.028;
  float wall = smoothstep(-0.008, 0.008, up);
  float height = wall * (1.0 - smoothstep(head - 0.012, head + 0.014, p.y));
  float openingOnWall = smoothstep(edge - 0.009, edge + 0.009, p.x)
    * (1.0 - smoothstep(jamb - 0.009, jamb + 0.009, p.x)) * height * opening;
  float leaf = smoothstep(hinge - 0.008, hinge + 0.008, p.x)
    * (1.0 - smoothstep(edge - 0.012, edge + 0.006, p.x)) * wall
    * (1.0 - smoothstep(head - 0.017, head + 0.010, p.y + (p.x - hinge) * opening * 0.24));

  float2 q = p - float2(0.685, 0.67);
  float jambs = max(0.0, box(q, float2(0.163, 0.301), 0.016)
    - box(q, float2(0.145, 0.282), 0.014));
  float seam = exp(-sq((p.x - edge) / 0.009)) * height;
  float panel = box(q, float2(0.105, 0.215), 0.035) * leaf * (1.0 - opening);
  float knobY = up - 0.23;
  float knob = exp(-sq((p.x - edge + 0.025) / 0.009) - sq(knobY / 0.012)) * leaf;
  float left = mix(jamb, hinge + 0.058, opening) - down * 1.30 * opening;
  float right = jamb - down * 0.42;
  float penumbra = 0.015 + down * 0.09;
  float spill = smoothstep(left - penumbra, left + penumbra, p.x)
    * (1.0 - smoothstep(right - penumbra, right + penumbra, p.x))
    * (1.0 - wall) * exp(-down * 2.6) * opening;
  float glimmer = 0.90 + 0.10 * sin(down * 14.0 - t * 0.8);
  float shade = leaf * 0.043 + panel * 0.058 + jambs * 0.24 + seam * 0.16 + knob * 0.15;
  float light = openingOnWall * 0.78 + spill * glimmer * 0.70;
  return float4(light + shade, openingOnWall * 0.36 + spill * 0.25,
    light * 0.72 + shade * 0.86, openingOnWall * 0.76 + spill * 0.40 + seam * 0.16);
}

float4 passage(float t, float2 p) {
  float2 q = p - float2(0.70, 0.65);
  float frames = 0.0;
  for (int i = 0; i < 4; i++) {
    float depth = fract(float(i) * 0.25 + t * 0.14);
    float reach = 0.045 + sq(depth) * 0.92;
    float edge = max(abs(q.x) / 0.58, abs(q.y)) - reach;
    float fade = 4.0 * depth * (1.0 - depth);
    frames += exp(-sq(edge / (0.012 + depth * 0.032))) * fade * 0.20;
  }
  float ending = exp(-sq(q.x / 0.064) - sq(q.y / 0.112));
  float glow = exp(-sq(q.x / 0.18) - sq(q.y / 0.26));
  return float4(frames + ending * 0.48 + glow * 0.20, ending * 0.39,
    frames * 0.77 + glow * 0.36, ending * 0.88);
}

float4 gallery(float t, float2 p) {
  float2 q = p - float2(0.66, 0.64);
  q.y -= q.x * 0.23;
  float near = box(q - float2(-0.22, 0.01), float2(0.057, 0.18), 0.043);
  float center = box(q, float2(0.077, 0.25), 0.060);
  float far = box(q - float2(0.21, -0.015), float2(0.052, 0.15), 0.042);
  float across = exp(-sq((q.y + 0.23 + q.x * 0.14) / 0.13) - sq(q.x / 0.61));
  float gap = exp(-sq(q.x / 0.081) - sq(q.y / 0.25)) * (0.89 + 0.11 * sin(t * 0.73));
  float glow = near * 0.27 + center * 0.58 + far * 0.20 + across * 0.17;
  return float4(glow, gap * 0.27, glow * 0.68, gap * 0.77 + (near + far) * 0.14);
}

float4 signalLights(float t, float2 p) {
  float signals = 0.0;
  float centers = 0.0;
  for (int i = 0; i < 3; i++) {
    float n = float(i);
    float2 at = i == 0 ? float2(0.43, 0.55) : (i == 1 ? float2(0.68, 0.77) : float2(0.89, 0.58));
    float away = length(p - at);
    float phase = fract(t * 0.19 - n * 0.28);
    float ring = exp(-sq((away - 0.22 * phase) / 0.030)) * 4.0 * phase * (1.0 - phase);
    centers = max(centers, exp(-sq(away / 0.051)) * (0.75 + 0.25 * sin(t * 1.1 - n)));
    signals += ring * 0.23 + exp(-sq(away / 0.13)) * 0.14;
  }
  return float4(signals + centers * 0.67, centers * 0.36, signals * 0.75 + centers * 0.37, centers * 0.87);
}

float4 through(float t, float scene, float2 p, float2 v, float2 pixel, float opening, float scale) {
  float2 focus = float2(0.70, 0.65);
  float2 near = focus + (p - focus) * scale;
  if (scene < 0.5) return door(t, near, opening);
  if (scene < 1.5) return passage(t, near);
  if (scene < 2.5) return gallery(t, near);
  if (scene < 3.5) return firstLight(t, (near - float2(0.62, 0.54)) * float2(0.84, 0.93), false);
  if (scene < 4.5) return town(t, near - float2(0.0, 0.12)) * exp(-sq((near.y - 0.57) / 0.39) - sq((near.x - 0.70) / 0.95));
  if (scene < 5.5) return signalLights(t, near);
  float2 center = v * float2(0.67, 0.62);
  return flourish(t, v, center + (pixel - center) * scale);
}

half4 main(float2 position) {
  float t = look.x;
  float2 pixel = float2(position.x, view.y - position.y);
  if (rtl > 0.5) pixel.x = view.x - pixel.x;
  float2 p = fittedStage(view, pixel, float2(0.69, 0.57), float2(0.76, 0.88));
  float from = route.x;
  float to = route.y;
  float progress = route.z;
  float trailing = smoothstep(0.18, 0.92, pixel.x / view.x);
  float upper = smoothstep(0.28, 0.83, pixel.y / view.y);
  float presence = look.y * mix(0.28, 0.69, trailing) * mix(0.55, 1.0, upper);
  float4 light;
  if (abs(from - to) < 0.5) {
    light = through(t, to, p, view, pixel, route.w, 1.0);
  } else {
    // Only the entrance moves close. The city and the folds come in with little movement, so the
    // light has time to merge before the new view takes shape.
    bool softChange = abs(to - 3.0) < 0.5 || abs(from - 6.0) < 0.5 || abs(to - 6.0) < 0.5;
    float approach = from < 0.5 && abs(to - 1.0) < 0.5 ? 0.94 : (softChange ? 0.035 : 0.12);
    float4 before = through(t, from, p, view, pixel, route.w, exp(-progress * approach));
    float4 after = through(t, to, p, view, pixel, route.w, mix(softChange ? 1.025 : 1.10, 1.0, progress));
    float fromLight = smoothstep(0.10, 0.80, length(p - float2(0.70, 0.65)));
    float blend = softChange
      ? progress + 0.20 * progress * (1.0 - progress) * (1.0 - 2.0 * fromLight)
      : clamp(progress * 1.35 - fromLight * 0.35, 0.0, 1.0);
    light = mix(before, after, blend);
  }
  return drawingColor(light, position, presence, look.z, look.w > 0.5);
}
"""
