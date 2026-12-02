// The drawn backdrops, ported from the site's (packages/ui/src/drawing.tsx): a small library of
// lit scenes, one to a room, each our own drawing in the accent with a little warmth where its
// light gathers. The flourish, broad folds of light; the canopy, light through leaves; a
// window's light on a wall; shelves of books; a town known by its windows; a lantern;
// sound moving in waves; the sun at dawn. Every shape is broad, with no
// feature finer than a few points, so a scene keeps its presence at a point to the pixel, as the
// view draws it. The site draws a scene in two WebGL passes, the scene into a target and then a
// composite; here both run in one function. On the dark page the glow eases toward `ceiling`
// so text stays readable. On the light page the drawings have pale highlights with color
// falling off around them.
// The scenes below are the site's, line for line. Change one, change both.

#include <metal_stdlib>
#include <SwiftUI/SwiftUI_Metal.h>
using namespace metal;

// A fixed speck for each pixel, the same every frame: enough to break the steps eight bits leave
// in a slow gradient, with none of the shimmer a speck that changes each frame gives.
static float speck(float2 p) {
  uint2 v = uint2(p);
  uint h = (v.x * 2246822519u) ^ (v.y * 3266489917u);
  h ^= h >> 15u;
  h *= 2246822519u;
  h ^= h >> 13u;
  return float(h >> 8u) * (1.0 / 16777216.0) - 0.5;
}

static float h1(float n) {
  return fract(sin(n * 127.1) * 43758.5453);
}
static float h2(float2 p) {
  return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453);
}
static float noise(float2 p) {
  float2 i = floor(p);
  float2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(h2(i), h2(i + float2(1.0, 0.0)), f.x),
    mix(h2(i + float2(0.0, 1.0)), h2(i + float2(1.0, 1.0)), f.x),
    f.y
  );
}
static float fbm(float2 p) {
  float sum = 0.0;
  float weight = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += weight * noise(p);
    p = float2(0.8 * p.x + 0.6 * p.y, -0.6 * p.x + 0.8 * p.y) * 2.02 + float2(3.1, 1.7);
    weight *= 0.5;
  }
  return sum;
}
// A square, since a power of a number below zero is not defined.
static float sq(float x) {
  return x * x;
}
// A rectangle with soft edges: 1 inside, 0 outside, eased over `soft` either way.
static float box(float2 q, float2 half_, float soft) {
  float2 d = abs(q) - half_;
  return 1.0 - smoothstep(-soft, soft, max(d.x, d.y));
}

// Where a pixel stands on a scene's stage: a square of side 1, y up the page, whose point
// `focus` is set a little past the middle toward the trailing edge. A tall context (a phone's
// screen) hangs the stage from its top; a wide, shallow one (a page's header) centers the focus
// on its height and sets it well toward the trailing edge, clear of the title. There the stage is
// never smaller than a card: a short header crops the scene rather than shrinking it to specks.
static float2 stage(float2 view, float2 pixel, float2 focus) {
  // A phone's page header is wider than it is tall, and its words run the full width: it counts
  // as shallow, so the figure stands small at the trailing side and clear of them.
  float wide = smoothstep(0.9, 1.6, view.x / view.y);
  float unit = mix(max(view.x * 1.1, view.y * 0.6), max(view.y * 1.15, 260.0), wide);
  float x = (pixel.x - mix(0.56, 0.80, wide) * view.x) / unit + focus.x;
  float hung = 1.0 - (view.y - pixel.y) / unit;
  float centered = focus.y + (pixel.y - 0.5 * view.y) / unit;
  return float2(x, mix(hung, centered, wide));
}

// Scenes with a distinct subject need room for the whole figure before the edges fade.
static float2 fittedStage(float2 view, float2 pixel, float2 center, float2 size) {
  float wide = smoothstep(0.9, 1.6, view.x / view.y);
  float2 room = view * float2(mix(0.58, 0.48, wide), mix(0.64, 0.80, wide));
  float unit = min(room.x / size.x, room.y / size.y);
  float trailing = view.x * 0.95 - size.x * unit * 0.5;
  float2 anchor = float2(min(view.x * mix(0.64, 0.80, wide), trailing), view.y * mix(0.61, 0.54, wide));
  return center + (pixel - anchor) / unit;
}

// Each scene gives its light and warmth first, then the light page's tint and the strength of
// the highlights. The tint lets the soft falloff stay visible around the pale centers.

// Near folds veil the ones behind them. As they turn, some edges catch the light and
// others fall into shadow, while the glow continues through the broad faces.
static float4 flourish(float t, float2 view, float2 pixel) {
  float wide = smoothstep(1.0, 3.0, view.x / view.y);
  float2 p = (pixel - view * float2(mix(0.50, 0.73, wide), 0.54)) / view.y;
  p.x /= max(1.0, view.x / view.y * 0.44);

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
    // Where a fold turns edge-on, a little more light reaches the viewer along it.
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

  // The two long creases bow at different rates. Light catches one side while the other
  // falls into shadow, with the surface behind them still visible.
  float flow = p.y * 5.5 - t * 0.38;
  float curve = p.x - 0.17 * sin(flow) - 0.055 * sin(flow * 1.6 + 0.7) - p.y * 0.19;
  float nearFold = curve - 0.095 * sin(flow * 0.63 + 0.9);
  float farFold = curve - 0.28 - 0.11 * sin(flow * 0.82 + 2.4);
  float nearWeight = 0.45 + 0.55 * sq(cos(flow * 0.53 + 0.95));
  float farWeight = 0.36 + 0.64 * sq(sin(flow * 0.67 + 0.60));
  float creaseLight = max(exp(-sq(nearFold / 0.033)) * nearWeight, exp(-sq(farFold / 0.045)) * farWeight);
  float shadow = max(exp(-sq((nearFold + 0.049) / 0.075)) * nearWeight,
    exp(-sq((farFold - 0.063) / 0.085)) * farWeight * 0.82);
  float grazing = creaseLight * smoothstep(0.025, 0.19, light);
  light = light * (1.0 - 0.58 * shadow) + 0.21 * grazing;
  highlights = max(highlights, 0.78 * grazing);

  float reach = exp(-sq(p.x / 0.93) - sq(p.y / 1.04));
  return float4(light, 0.0, light * 0.51, highlights) * reach;
}

// Three layers of leaves, each a noise cut soft at a threshold and drifting its own way, under a
// beam from the top trailing corner: light where all three let it through.
static float4 canopy(float t, float2 p) {
  float2 d1 = float2(t * 0.035, t * 0.020);
  float2 d2 = float2(-t * 0.028, t * 0.031);
  float layerA = fbm(p * 2.6 + d1);
  float layerB = fbm(p * 4.1 + d2 + 3.7);
  float layerC = fbm(p * 1.5 - d1 * 0.6 + 8.1);
  float a = smoothstep(0.45, 0.55, layerA);
  float b = smoothstep(0.43, 0.55, layerB);
  float c = smoothstep(0.40, 0.60, layerC);
  float gaps = a * (0.60 + 0.40 * b) * (0.70 + 0.30 * c);
  float2 from = p - float2(0.90, 1.10);
  float beam = exp(-length(from) * 0.75) * 2.2;
  float light = gaps * beam * 1.15 + exp(-dot(from, from) * 2.5) * 0.25;
  float opening = smoothstep(0.29, 0.65, layerA)
    * (0.55 + 0.45 * smoothstep(0.32, 0.69, layerB))
    * (0.65 + 0.35 * smoothstep(0.32, 0.68, layerC));
  float spill = opening * beam;
  return float4(light, 0.35 * gaps, spill * 0.52, sq(opening) * beam * 0.64);
}

// A window's light on a wall, slanted as a low sun throws it: four panes between soft bars, and
// the shade of leaves outside swaying across them.
static float4 window(float t, float2 p) {
  float2 q = p - float2(0.60, 0.70);
  q.x += q.y * 0.42;
  float soft = 0.030;
  float pane = box(q, float2(0.27, 0.22), soft);
  float bars = box(q, float2(0.011, 0.30), soft * 0.6)
    + box(float2(q.x, q.y - 0.075), float2(0.30, 0.009), soft * 0.6)
    + box(float2(q.x, q.y + 0.075), float2(0.30, 0.009), soft * 0.6);
  float2 sway = float2(sin(t * 0.3) * 0.03, cos(t * 0.22) * 0.02);
  float leaves = smoothstep(0.46, 0.60, fbm(p * 4.0 + sway + 2.0)) * 0.75;
  float boughs = smoothstep(0.42, 0.66, fbm(p * 2.0 - sway + 7.0)) * 0.4;
  float light = pane * (1.0 - clamp(bars, 0.0, 1.0) * 0.9) * (1.0 - leaves) * (1.0 - boughs);
  float spill = box(q, float2(0.27, 0.22), 0.07);
  float glass = (0.50 + 0.50 * (1.0 - leaves) * (1.0 - boughs)) * (1.0 - clamp(bars, 0.0, 1.0) * 0.55);
  float bright = exp(-dot(q, q) * 8.0) * glass * spill;
  return float4(light + pane * 0.03, 0.30, spill * (0.22 + 0.42 * glass), bright);
}

// One shelf of books standing on `foot`: each its own height and weight, rounded across its
// spine, with two bands where a binding carries them.
static float shelf(float2 p, float foot, float tallest, float seed) {
  float along = p.x * 17.0 + seed;
  float id = floor(along);
  float f = fract(along);
  float height = tallest * (0.62 + 0.36 * h2(float2(id, seed)));
  float top = foot + height;
  float body = (1.0 - smoothstep(top - 0.014, top + 0.014, p.y)) * smoothstep(foot - 0.009, foot + 0.009, p.y);
  float gap = smoothstep(0.03, 0.09, f) * smoothstep(0.03, 0.09, 1.0 - f);
  float spine = 0.62 + 0.38 * sin(f * 3.14159);
  float bands = 1.0
    - 0.35 * smoothstep(0.02, 0.0, abs(p.y - (foot + height * 0.72)))
    - 0.25 * smoothstep(0.015, 0.0, abs(p.y - (foot + height * 0.22)));
  return body * gap * spine * bands * (0.55 + 0.45 * h2(float2(id + 5.0, seed)));
}

// Two shelves, and a window's light lying across them at a slant, drifting a little: the books
// in it are lit, the rest barely there.
static float4 shelves(float t, float2 p) {
  float2 q = p - float2(0.58, 0.64);
  q.x += q.y * 0.44 + 0.02 * sin(t * 0.2);
  float beam = box(q, float2(0.27, 0.31), 0.13);
  float books = shelf(p, 0.60, 0.30, 3.0) + shelf(p, 0.22, 0.30, 11.0);
  float boards = 2.0 - smoothstep(0.0, 0.019, abs(p.y - 0.585)) - smoothstep(0.0, 0.019, abs(p.y - 0.205));
  float spill = exp(-sq(q.x / 0.26) - sq(q.y / 0.32));
  // The rows end in shadow at either side of the window's light.
  float reach = 1.0 - smoothstep(0.23, 0.57, abs(p.x - 0.58));
  return float4(
    books * (beam * 1.05 + 0.035) + boards * (beam * 0.22 + 0.018), 0.30 * beam,
    spill * (0.17 + books * 0.36) + books * 0.035 + boards * (0.020 + spill * 0.045),
    sq(spill) * (0.48 + books * 0.44)
  ) * reach;
}

// One row of houses along a slope. The light page softens the walls and lets light spill past
// each pane. Each house is its own soft block, of its own height, with two or three
// windows across at its own spacing, so the row never reads as one grid. About half the windows
// are lit at any time; one changes over a few seconds, never at once, and each glows at its own
// slow pace.
static float4 houses(float t, float2 p, float span, float seed, float foot, float rise, float size) {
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

// A town on a slope at dusk, known by its windows: a near row of houses and a smaller, fainter
// one behind, the walls barely there, the lit rooms warm. A little light is left in the sky.
static float4 town(float t, float2 p) {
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

// A small lamp, with a flame behind the glass and light pooling at its foot.
static float4 lantern(float t, float2 p) {
  float sway = 0.009 * sin(t * 1.11) + 0.005 * sin(t * 1.81);
  float glass = exp(-sq(p.x / 0.142) - sq(p.y / 0.179));
  float handle = exp(-sq((length((p - float2(0.0, 0.178)) / float2(0.082, 0.095)) - 1.0) / 0.143))
    * smoothstep(0.162, 0.183, p.y);
  float side = 0.103 + 0.027 * (1.0 - smoothstep(0.055, 0.176, abs(p.y)));
  float frame = exp(-sq((abs(p.x) - side) / 0.020))
    * (1.0 - smoothstep(0.131, 0.175, abs(p.y)));
  float top = exp(-sq((p.y - 0.153) / 0.019) - sq(p.x / 0.121));
  float base = exp(-sq((p.y + 0.166) / 0.023) - sq(p.x / 0.139));
  float foot = exp(-sq((p.y + 0.255) / 0.062) - sq(p.x / 0.25));
  float2 from = p - float2(sway, -0.013);
  from.x -= from.y * 0.26;
  float flame = exp(-sq(from.x / 0.039) - sq((from.y + 0.014) / 0.074));
  float halo = exp(-sq(from.x / 0.085) - sq(from.y / 0.133));
  float tint = glass * 0.39 + halo * 0.24 + frame * 0.16
    + handle * 0.17 + top * 0.28 + base * 0.31 + foot * 0.18;
  float lit = flame * 0.92 + glass * 0.12;
  float glow = flame * 0.88 + halo * 0.24 + glass * 0.07 + frame * 0.10
    + handle * 0.13 + top * 0.14 + base * 0.16 + foot * 0.13;
  return float4(glow, 0.48 * clamp(halo, 0.0, 1.0), tint, lit);
}

// Sound travels along a few soft curves. Their brighter parts taper more quickly than the
// glow around them, so the ends of the waves fade into the page.
static float4 soundWaves(float t, float2 p) {
  float x = p.x;
  float taper = exp(-sq(x / 0.51));
  float phase = x * 5.8 - t * 0.39;
  float center = x * 0.17 + 0.084 * sin(phase) + 0.037 * sin(phase * 1.57 + 0.72);
  float spread = 0.038 + 0.057 * sq(sin(x * 3.6 + t * 0.14 + 0.5));
  float strands = 0.0;
  float crest = 0.0;
  for (int i = -1; i <= 1; i++) {
    float voice = float(i);
    float distanceToCurve = p.y - center - voice * (spread + 0.021 * sin(phase + voice * 0.72));
    float width = 0.031 + 0.010 * abs(voice) + 0.012 * (1.0 - taper);
    float strand = exp(-sq(distanceToCurve / width)) * (1.0 - 0.23 * abs(voice));
    strands += strand;
    crest = max(crest, strand);
  }
  float waves = strands * sq(taper);
  float spill = exp(-sq((p.y - center) / 0.16)) * taper;
  return float4(waves * 0.205 + spill * 0.11, 0.0, waves * 0.15 + spill * 0.11, crest * sq(taper) * 0.43);
}

// Dawn over a quiet shore. The sun lifts, and the light brushes the banks and slips between them.
static float4 firstLight(float t, float2 p, bool softDay) {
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

static half4 drawingColor(float4 lit, float2 position, float presence, float gain, bool lightPage, float3 accent, float3 amber) {
  // How bright the dark page's glow may get. It is approached, never reached.
  const float ceiling = 0.66;

  float light = max(lit.x, 0.0);
  float dither = speck(position) / 255.0;
  // The amber as a light: its own hue at full strength.
  float3 hot = amber / max(max(max(amber.r, amber.g), amber.b), 0.001);

  if (lightPage) {
    // The spread carries the color. The brightest light lifts toward the page's white.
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

  // Glow: the accent, warmed where the light is warm, lifting toward its highlight as it gathers.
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

// `look` is the time, the presence of the fade in, the gain and whether the page is light.
// `scale` is points per drawn pixel, `accent` the tint and `amber` the warmth in linear channels,
// and `scene` which drawing (its number in the site's list) and whether the page reads right to
// left.
[[ stitchable ]] half4 drawing(float2 position, half4 current, float2 view, float scale, float4 look, float3 accent, float3 amber, float2 scene) {
  float t = look.x;
  float presence = look.y;
  float gain = look.z;
  bool lightPage = look.w > 0.5;

  // The site's y runs up the page and this one down it, so it is turned over to match.
  float2 pixel = float2(position.x * scale, view.y - position.y * scale);
  // Where the page reads right to left the trailing edge is the left one, so the scene is turned.
  if (scene.y > 0.5) pixel.x = view.x - pixel.x;

  int which = int(scene.x + 0.5);
  float4 lit;
  if (which == 1) lit = canopy(t, stage(view, pixel, float2(0.60, 0.60)));
  else if (which == 2) {
    lit = lightPage
      ? window(t, fittedStage(view, pixel, float2(0.60, 0.70), float2(0.86, 0.63)))
      : window(t, stage(view, pixel, float2(0.60, 0.68)));
  } else if (which == 3) lit = shelves(t, fittedStage(view, pixel, float2(0.58, 0.59), float2(1.06, 0.74)));
  else if (which == 4) lit = town(t, stage(view, pixel, float2(0.60, 0.55)));
  else if (which == 5) lit = lantern(t, fittedStage(view, pixel, float2(0.0), float2(0.78, 0.76)));
  else if (which == 6) lit = soundWaves(t, fittedStage(view, pixel, float2(0.0), float2(1.18, 0.68)));
  else if (which == 7) lit = firstLight(t, fittedStage(view, pixel, float2(0.0), float2(0.98, 0.57)), lightPage);
  else lit = flourish(t, view, pixel);

  return drawingColor(lit, position, presence, gain, lightPage, accent, amber);
}

// A closed door with a seam of light around the leaf. The leaf keeps its hinge as it opens.
static float4 onboardingDoor(float t, float2 p, float opening) {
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

// Frames pass out of view around a distant light while the next step is being readied.
static float4 onboardingPassage(float t, float2 p) {
  float2 q = p - float2(0.70, 0.65);
  float frames = 0.0;
  for (int i = 0; i < 4; ++i) {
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

// A quiet room after the passage, with three tall panes at different depths.
static float4 onboardingGallery(float t, float2 p) {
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

// A few lights send out ripples in the otherwise quiet space.
static float4 onboardingSignals(float t, float2 p) {
  const float2 positions[3] = {float2(0.43, 0.55), float2(0.68, 0.77), float2(0.89, 0.58)};
  float signals = 0.0;
  float centers = 0.0;
  for (int i = 0; i < 3; ++i) {
    float n = float(i);
    float distance = length(p - positions[i]);
    float phase = fract(t * 0.19 - n * 0.28);
    float ring = exp(-sq((distance - 0.22 * phase) / 0.030)) * 4.0 * phase * (1.0 - phase);
    centers = max(centers, exp(-sq(distance / 0.051)) * (0.75 + 0.25 * sin(t * 1.1 - n)));
    signals += ring * 0.23 + exp(-sq(distance / 0.13)) * 0.14;
  }
  return float4(signals + centers * 0.67, centers * 0.36, signals * 0.75 + centers * 0.37, centers * 0.87);
}

static float4 onboardingScene(float t, int scene, float2 p, float2 view, float2 pixel, float opening, float scale) {
  float2 focus = float2(0.70, 0.65);
  float2 near = focus + (p - focus) * scale;
  if (scene == 0) return onboardingDoor(t, near, opening);
  if (scene == 1) return onboardingPassage(t, near);
  if (scene == 2) return onboardingGallery(t, near);
  if (scene == 3) return firstLight(t, (near - float2(0.62, 0.54)) * float2(0.84, 0.93), false);
  if (scene == 4) return town(t, near - float2(0.0, 0.12))
    * exp(-sq((near.y - 0.57) / 0.39) - sq((near.x - 0.70) / 0.95));
  if (scene == 5) return onboardingSignals(t, near);
  if (scene == 6) {
    float2 center = view * float2(0.67, 0.62);
    return flourish(t, view, center + (pixel - center) * scale);
  }
  return float4(0.0);
}

// Only the gate calls this. The scene uses one clock even when the words over it change.
// `route` is the old scene, the new scene, the blend between them, and how far the door is open.
[[ stitchable ]] half4 onboardingJourney(float2 position, half4 current, float2 view, float4 look, float4 route, float3 accent, float3 amber) {
  float t = look.x;
  float2 pixel = float2(position.x, view.y - position.y);
  if (look.z > 0.5) pixel.x = view.x - pixel.x;

  float2 p = fittedStage(view, pixel, float2(0.69, 0.57), float2(0.76, 0.88));
  int from = int(route.x + 0.5);
  int to = int(route.y + 0.5);
  float progress = route.z;
  float trailing = smoothstep(0.18, 0.92, pixel.x / view.x);
  float upper = smoothstep(0.28, 0.83, pixel.y / view.y);
  float presence = look.y * mix(0.28, 0.69, trailing) * mix(0.55, 1.0, upper);
  // Leave Ready on the plain page. Fade the outgoing scene without moving it.
  if (from == 7 && to == 7) return half4(0.0);
  float4 light;
  if (to == 7) {
    light = onboardingScene(t, from, p, view, pixel, route.w, 1.0);
    presence *= 1.0 - progress;
  } else if (from == to) {
    light = onboardingScene(t, to, p, view, pixel, route.w, 1.0);
  } else {
    // Only the entrance moves close. The city and the folds come in with little movement,
    // so the light has time to merge before the new view takes shape.
    bool softChange = to == 3 || from == 6 || to == 6;
    float approach = from == 0 && to == 1 ? 0.94 : (softChange ? 0.035 : 0.12);
    float4 before = onboardingScene(t, from, p, view, pixel, route.w, exp(-progress * approach));
    float4 after = onboardingScene(t, to, p, view, pixel, route.w, mix(softChange ? 1.025 : 1.10, 1.0, progress));
    float distanceFromLight = smoothstep(0.10, 0.80, length(p - float2(0.70, 0.65)));
    float blend = softChange
      ? progress + 0.20 * progress * (1.0 - progress) * (1.0 - 2.0 * distanceFromLight)
      : clamp(progress * 1.35 - distanceFromLight * 0.35, 0.0, 1.0);
    light = mix(before, after, blend);
  }
  return drawingColor(light, position, presence, 6.7, look.w > 0.5, accent, amber);
}
