"use client";

import { useEffect, useRef } from "react";
import { DRAWINGS, type DrawingKind } from "./drawings.ts";
import { useNearViewport } from "./near-viewport.ts";

/*
 * The drawn backdrops: a small library of lit scenes, one to a room, each our own drawing in the
 * accent with a little warmth where its light gathers.
 *
 * - `flourish`: broad folds of light, bending and drifting across one another.
 * - `canopy`: light sifting through leaves from the top trailing corner.
 * - `window`: a window's light slanting on a wall, its panes crossed by the shade of leaves.
 * - `shelves`: two shelves of books, a window's light lying across them.
 * - `town`: a town on a slope at dusk, known by its windows, lit and going out in turn.
 * - `lantern`: a small lamp with a moving flame and light pooling at its foot.
 * - `echo`: a group of sound waves that draw together and spread apart.
 * - `dawn`: the sun and its light on the water.
 *
 * Every shape is broad and soft, with no feature finer than a few points, so a scene keeps its
 * presence where the app draws it at a point to the pixel. Two passes on plain WebGL2 with no
 * library: the scene into a small half-float target, then a composite that tints it. The accent
 * and amber come from the tokens and are read again when the appearance flips. On the dark page
 * the glow eases toward `CEILING` so text stays readable. On the light page the drawings have
 * pale highlights with color falling off around them. The iOS app's port
 * (apps/ios/WikiSubmission/Design/Drawing.metal) draws the same. It fades in already moving its
 * steady way, draws at 30 frames a second only while on screen, and shows one settled frame
 * under Reduce Motion.
 */
const QUAD_VERTEX = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const VOLUME = `#version 300 es
precision highp float;
uniform vec2 uView;
uniform vec2 uScale;
uniform float uTime;
uniform float uDither;
uniform float uMirror;
uniform float uLightMode;
uniform int uScene;
out vec4 outColor;

// A fixed value for each pixel, for the dither below.
float lattice(ivec2 cell) {
  uvec2 v = uvec2(cell) * uvec2(2246822519u, 3266489917u);
  uint h = v.x ^ (v.y + 2654435769u + (v.x << 6u) + (v.x >> 2u));
  h ^= h >> 15u;
  h *= 2246822519u;
  h ^= h >> 13u;
  return float(h >> 8u) * (1.0 / 16777216.0);
}

float h1(float n) {
  return fract(sin(n * 127.1) * 43758.5453);
}
float h2(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x),
    mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float fbm(vec2 p) {
  float sum = 0.0;
  float weight = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += weight * noise(p);
    p = vec2(0.8 * p.x + 0.6 * p.y, -0.6 * p.x + 0.8 * p.y) * 2.02 + vec2(3.1, 1.7);
    weight *= 0.5;
  }
  return sum;
}
// A square, since a power of a number below zero is not defined.
float sq(float x) {
  return x * x;
}
// A rectangle with soft edges: 1 inside, 0 outside, eased over \`soft\` either way.
float box(vec2 q, vec2 half_, float soft) {
  vec2 d = abs(q) - half_;
  return 1.0 - smoothstep(-soft, soft, max(d.x, d.y));
}

// Where a pixel stands on a scene's stage: a square of side 1, y up the page, whose point
// \`focus\` is set a little past the middle toward the trailing edge. A tall context (a phone's
// screen) hangs the stage from its top; a wide, shallow one (a page's header) centers the focus
// on its height and sets it well toward the trailing edge, clear of the title. There the stage is
// never smaller than a card: a short header crops the scene rather than shrinking it to specks.
vec2 stage(vec2 pixel, vec2 focus) {
  // A phone's page header is wider than it is tall, and its words run the full width: it counts
  // as shallow, so the figure stands small at the trailing side and clear of them.
  float wide = smoothstep(0.9, 1.6, uView.x / uView.y);
  float unit = mix(max(uView.x * 1.1, uView.y * 0.6), max(uView.y * 1.15, 260.0), wide);
  float x = (pixel.x - mix(0.56, 0.80, wide) * uView.x) / unit + focus.x;
  float hung = 1.0 - (uView.y - pixel.y) / unit;
  float centered = focus.y + (pixel.y - 0.5 * uView.y) / unit;
  return vec2(x, mix(hung, centered, wide));
}

// Scenes with a distinct subject need room for the whole figure before the edges fade.
vec2 fittedStage(vec2 pixel, vec2 center, vec2 size) {
  float wide = smoothstep(0.9, 1.6, uView.x / uView.y);
  vec2 room = uView * vec2(mix(0.58, 0.48, wide), mix(0.64, 0.80, wide));
  float unit = min(room.x / size.x, room.y / size.y);
  float trailing = uView.x * 0.95 - size.x * unit * 0.5;
  vec2 anchor = vec2(min(uView.x * mix(0.64, 0.80, wide), trailing), uView.y * mix(0.61, 0.54, wide));
  return center + (pixel - anchor) / unit;
}

// Each scene gives its light and warmth first, then the light page's tint and the strength of
// the highlights. The tint lets the soft falloff stay visible around the pale centers.

// Near folds veil the ones behind them. As they turn, some edges catch the light and
// others fall into shadow, while the glow continues through the broad faces.
vec4 flourish(vec2 pixel) {
  float wide = smoothstep(1.0, 3.0, uView.x / uView.y);
  vec2 p = (pixel - uView * vec2(mix(0.50, 0.73, wide), 0.54)) / uView.y;
  p.x /= max(1.0, uView.x / uView.y * 0.44);

  float light = 0.0;
  float highlights = 0.0;
  float transmission = 1.0;
  for (int i = 0; i < 16; i++) {
    float depth = (float(i) + 0.5) * 0.0925 - 0.74;
    float perspective = 1.0 + depth * 0.38;
    float y = p.y * perspective + depth * 0.11;
    float phase = y * 4.9 - uTime * 0.34;
    float bend = 0.20 * sin(phase * 0.70 + 0.2) + 0.06 * sin(phase * 1.6 + depth * 3.2);
    float angle = phase + 0.43 * sin(phase * 0.72 + depth * 2.1);
    float c = cos(angle);
    float s = sin(angle);
    vec2 q = vec2(p.x * perspective - bend, depth + 0.12 * sin(phase + 0.54));
    vec2 across = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
    float width = 3.12 + 0.65 * sin(phase * 0.85 + 0.2);
    vec2 shape = vec2(1.61, width);
    float radius = length(across * shape);
    float contour = 0.93 + 0.14 * sin(phase * 1.32 + across.x * 4.4 + depth * 2.6);

    float haze = exp(-1.35 * sq(radius));
    float shoulder = exp(-sq((radius - contour) / 0.19));
    // Where a fold turns edge-on, a little more light reaches the viewer along it.
    vec2 normal = across * shape * shape;
    float angleToView = abs(dot(normal, vec2(-s, c))) / max(length(normal), 0.001);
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
  float flow = p.y * 5.5 - uTime * 0.38;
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
  return vec4(light, 0.0, light * 0.51, highlights) * reach;
}

// Three layers of leaves, each a noise cut soft at a threshold and drifting its own way, under a
// beam from the top trailing corner: light where all three let it through.
vec4 canopy(vec2 p) {
  vec2 d1 = vec2(uTime * 0.035, uTime * 0.020);
  vec2 d2 = vec2(-uTime * 0.028, uTime * 0.031);
  float layerA = fbm(p * 2.6 + d1);
  float layerB = fbm(p * 4.1 + d2 + 3.7);
  float layerC = fbm(p * 1.5 - d1 * 0.6 + 8.1);
  float a = smoothstep(0.45, 0.55, layerA);
  float b = smoothstep(0.43, 0.55, layerB);
  float c = smoothstep(0.40, 0.60, layerC);
  float gaps = a * (0.60 + 0.40 * b) * (0.70 + 0.30 * c);
  vec2 from = p - vec2(0.90, 1.10);
  float beam = exp(-length(from) * 0.75) * 2.2;
  float light = gaps * beam * 1.15 + exp(-dot(from, from) * 2.5) * 0.25;
  float opening = smoothstep(0.29, 0.65, layerA)
    * (0.55 + 0.45 * smoothstep(0.32, 0.69, layerB))
    * (0.65 + 0.35 * smoothstep(0.32, 0.68, layerC));
  float spill = opening * beam;
  return vec4(light, 0.35 * gaps, spill * 0.52, sq(opening) * beam * 0.64);
}

// A window's light on a wall, slanted as a low sun throws it: four panes between soft bars, and
// the shade of leaves outside swaying across them.
vec4 window(vec2 p) {
  vec2 q = p - vec2(0.60, 0.70);
  q.x += q.y * 0.42;
  float soft = 0.030;
  float pane = box(q, vec2(0.27, 0.22), soft);
  float bars = box(q, vec2(0.011, 0.30), soft * 0.6)
    + box(vec2(q.x, q.y - 0.075), vec2(0.30, 0.009), soft * 0.6)
    + box(vec2(q.x, q.y + 0.075), vec2(0.30, 0.009), soft * 0.6);
  vec2 sway = vec2(sin(uTime * 0.3) * 0.03, cos(uTime * 0.22) * 0.02);
  float leaves = smoothstep(0.46, 0.60, fbm(p * 4.0 + sway + 2.0)) * 0.75;
  float boughs = smoothstep(0.42, 0.66, fbm(p * 2.0 - sway + 7.0)) * 0.4;
  float light = pane * (1.0 - clamp(bars, 0.0, 1.0) * 0.9) * (1.0 - leaves) * (1.0 - boughs);
  float spill = box(q, vec2(0.27, 0.22), 0.07);
  float glass = (0.50 + 0.50 * (1.0 - leaves) * (1.0 - boughs)) * (1.0 - clamp(bars, 0.0, 1.0) * 0.55);
  float bright = exp(-dot(q, q) * 8.0) * glass * spill;
  return vec4(light + pane * 0.03, 0.30, spill * (0.22 + 0.42 * glass), bright);
}

// One shelf of books standing on \`foot\`: each its own height and weight, rounded across its
// spine, with two bands where a binding carries them.
float shelf(vec2 p, float foot, float tallest, float seed) {
  float along = p.x * 17.0 + seed;
  float id = floor(along);
  float f = fract(along);
  float height = tallest * (0.62 + 0.36 * h2(vec2(id, seed)));
  float top = foot + height;
  float body = (1.0 - smoothstep(top - 0.014, top + 0.014, p.y)) * smoothstep(foot - 0.009, foot + 0.009, p.y);
  float gap = smoothstep(0.03, 0.09, f) * smoothstep(0.03, 0.09, 1.0 - f);
  float spine = 0.62 + 0.38 * sin(f * 3.14159);
  float bands = 1.0
    - 0.35 * smoothstep(0.02, 0.0, abs(p.y - (foot + height * 0.72)))
    - 0.25 * smoothstep(0.015, 0.0, abs(p.y - (foot + height * 0.22)));
  return body * gap * spine * bands * (0.55 + 0.45 * h2(vec2(id + 5.0, seed)));
}

// Two shelves, and a window's light lying across them at a slant, drifting a little: the books
// in it are lit, the rest barely there.
vec4 shelves(vec2 p) {
  vec2 q = p - vec2(0.58, 0.64);
  q.x += q.y * 0.44 + 0.02 * sin(uTime * 0.2);
  float beam = box(q, vec2(0.27, 0.31), 0.13);
  float books = shelf(p, 0.60, 0.30, 3.0) + shelf(p, 0.22, 0.30, 11.0);
  float boards = 2.0 - smoothstep(0.0, 0.019, abs(p.y - 0.585)) - smoothstep(0.0, 0.019, abs(p.y - 0.205));
  float spill = exp(-sq(q.x / 0.26) - sq(q.y / 0.32));
  // The rows end in shadow at either side of the window's light.
  float reach = 1.0 - smoothstep(0.23, 0.57, abs(p.x - 0.58));
  return vec4(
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
vec4 houses(vec2 p, float span, float seed, float foot, float rise, float size) {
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
  vec2 w = vec2((fx - 0.10) / 0.80 * columns, (p.y - base - 0.018 * size) / storey);
  vec2 wi = floor(w);
  vec2 wf = fract(w) - 0.5;
  float room = step(0.0, wi.x) * step(wi.x, columns - 1.0) * step(0.0, wi.y)
    * step((wi.y + 1.0) * storey + 0.03 * size, tall);
  float turn = uTime * 0.05 + h2(wi + id + seed) * 9.0;
  float was = step(0.48, h2(wi + vec2(id * 7.0 + seed, floor(turn) - 1.0)));
  float now = step(0.48, h2(wi + vec2(id * 7.0 + seed, floor(turn))));
  float lit = mix(was, now, smoothstep(0.0, 0.12, fract(turn))) * room;
  float glow = (0.62 + 0.38 * h2(wi + id + 5.0))
    * (0.85 + 0.15 * sin(uTime * (0.5 + h2(wi + id + 3.0)) + h2(wi) * 30.0));
  float pane = box(wf, vec2(0.24, 0.29), 0.08) * lit * glow;
  float halo = exp(-dot(wf, wf) * 3.2) * lit * 0.30;
  vec2 fromPane = max(abs(wf) - vec2(0.10, 0.13), vec2(0.0));
  float windowLight = exp(-sq(fromPane.x / 0.22) - sq(fromPane.y / 0.26)) * lit * glow;
  float softWall = smoothstep(base - 0.020, base + 0.025, p.y)
    * (1.0 - smoothstep(base + tall - 0.025, base + tall + 0.020, p.y))
    * (1.0 - smoothstep(0.35, 0.50, across));
  return vec4(
    wall * (0.55 + 0.45 * clamp((p.y - base) / tall, 0.0, 1.0)), pane + halo,
    windowLight, softWall
  );
}

// A town on a slope at dusk, known by its windows: a near row of houses and a smaller, fainter
// one behind, the walls barely there, the lit rooms warm. A little light is left in the sky.
vec4 town(vec2 p) {
  vec4 far = houses(p, 0.120, 5.3, 0.42, 0.30, 0.74);
  vec4 near = houses(p, 0.170, 0.0, 0.27, 0.27, 1.0);
  float sky = exp(-(1.05 - p.y) * 3.0) * 0.10 + exp(-length(p - vec2(0.85, 0.95)) * 2.2) * 0.16;
  float foot = smoothstep(0.08, 0.36, p.y);
  float behind = 1.0 - near.x * 0.85;
  float windows = (far.y * 0.50 * behind + near.y) * foot;
  float walls = (far.x * 0.045 * behind + near.x * 0.085) * foot;
  float openSky = sky * (1.0 - max(near.x, far.x));
  float behindSoft = 1.0 - near.a * 0.78;
  float lamps = (far.b * behindSoft * 0.60 + near.b) * foot;
  float housesInLight = (far.a * behindSoft * 0.037 + near.a * 0.069) * foot;
  return vec4(
    openSky + walls + windows, 0.55 * clamp(windows, 0.0, 1.0),
    housesInLight + lamps * 0.91, lamps * 1.23
  );
}

// A small lamp, with a flame behind the glass and light pooling at its foot.
vec4 lantern(vec2 p) {
  float sway = 0.009 * sin(uTime * 1.11) + 0.005 * sin(uTime * 1.81);
  float glass = exp(-sq(p.x / 0.142) - sq(p.y / 0.179));
  float handle = exp(-sq((length((p - vec2(0.0, 0.178)) / vec2(0.082, 0.095)) - 1.0) / 0.143))
    * smoothstep(0.162, 0.183, p.y);
  float side = 0.103 + 0.027 * (1.0 - smoothstep(0.055, 0.176, abs(p.y)));
  float frame = exp(-sq((abs(p.x) - side) / 0.020))
    * (1.0 - smoothstep(0.131, 0.175, abs(p.y)));
  float top = exp(-sq((p.y - 0.153) / 0.019) - sq(p.x / 0.121));
  float base = exp(-sq((p.y + 0.166) / 0.023) - sq(p.x / 0.139));
  float foot = exp(-sq((p.y + 0.255) / 0.062) - sq(p.x / 0.25));
  vec2 from = p - vec2(sway, -0.013);
  from.x -= from.y * 0.26;
  float flame = exp(-sq(from.x / 0.039) - sq((from.y + 0.014) / 0.074));
  float halo = exp(-sq(from.x / 0.085) - sq(from.y / 0.133));
  float tint = glass * 0.39 + halo * 0.24 + frame * 0.16
    + handle * 0.17 + top * 0.28 + base * 0.31 + foot * 0.18;
  float lit = flame * 0.92 + glass * 0.12;
  float glow = flame * 0.88 + halo * 0.24 + glass * 0.07 + frame * 0.10
    + handle * 0.13 + top * 0.14 + base * 0.16 + foot * 0.13;
  return vec4(glow, 0.48 * clamp(halo, 0.0, 1.0), tint, lit);
}

// Sound travels along a few soft curves. Their brighter parts taper more quickly than the
// glow around them, so the ends of the waves fade into the page.
vec4 soundWaves(vec2 p) {
  float x = p.x;
  float taper = exp(-sq(x / 0.51));
  float phase = x * 5.8 - uTime * 0.39;
  float center = x * 0.17 + 0.084 * sin(phase) + 0.037 * sin(phase * 1.57 + 0.72);
  float spread = 0.038 + 0.057 * sq(sin(x * 3.6 + uTime * 0.14 + 0.5));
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
  return vec4(waves * 0.205 + spill * 0.11, 0.0, waves * 0.15 + spill * 0.11, crest * sq(taper) * 0.43);
}

// Dawn over a quiet shore. The sun lifts, and the light brushes the banks and slips between them.
vec4 firstLight(vec2 p, bool softDay) {
  vec2 sun = vec2(0.06, 0.095 + 0.012 * sin(uTime * 0.18));
  float distanceToSun = length(p - sun);
  float reach = exp(-sq((p.x - sun.x) / 0.39));
  float farBank = -0.048 + 0.023 * sin(p.x * 6.5 + 1.2) + 0.014 * sin(p.x * 11.0 - 0.80);
  float nearBank = -0.145 + 0.029 * sin(p.x * 5.0 - 1.4);
  float glimmer = sin(p.x * 38.0 - uTime * 0.76) * 0.009;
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
  return vec4(glow, 0.47 * clamp(disc + reflection * 0.7, 0.0, 1.0), tint, highlight);
}

void main() {
  vec2 pixel = gl_FragCoord.xy * uScale;
  // Where the page reads right to left the trailing edge is the left one, so the scene is turned.
  if (uMirror > 0.5) pixel.x = uView.x - pixel.x;

  bool lightPage = uLightMode > 0.5;
  vec4 lit;
  if (uScene == 1) lit = canopy(stage(pixel, vec2(0.60, 0.60)));
  else if (uScene == 2) {
    lit = lightPage
      ? window(fittedStage(pixel, vec2(0.60, 0.70), vec2(0.86, 0.63)))
      : window(stage(pixel, vec2(0.60, 0.68)));
  } else if (uScene == 3) lit = shelves(fittedStage(pixel, vec2(0.58, 0.59), vec2(1.06, 0.74)));
  else if (uScene == 4) lit = town(stage(pixel, vec2(0.60, 0.55)));
  else if (uScene == 5) lit = lantern(fittedStage(pixel, vec2(0.0), vec2(0.78, 0.76)));
  else if (uScene == 6) lit = soundWaves(fittedStage(pixel, vec2(0.0), vec2(1.18, 0.68)));
  else if (uScene == 7) lit = firstLight(fittedStage(pixel, vec2(0.0), vec2(0.98, 0.57)), lightPage);
  else lit = flourish(pixel);

  // Where the target is eight bits, a little noise hides its steps.
  lit.x += (lattice(ivec2(gl_FragCoord.xy)) - 0.5) * uDither;
  outColor = lit;
}`;

const COMPOSITE = `#version 300 es
precision highp float;
uniform sampler2D uVolume;
uniform vec2 uResolution;
uniform vec3 uColor;
uniform vec3 uHighlight;
uniform vec3 uWarm;
uniform vec3 uWarmDay;
uniform float uGain;
uniform float uPresence;
uniform float uLightMode;
out vec4 outColor;

// How bright the dark page's glow may get, so type over it keeps its ink. It is approached, never
// reached: a hard stop there left flat patches with an edge around them.
const float CEILING = 0.66;

// A fixed speck for each pixel, the same every frame: enough to break the steps eight bits leave
// in a slow gradient, with none of the shimmer a speck that changes each frame gives.
float speck(vec2 p) {
  uvec2 v = uvec2(p);
  uint h = v.x * 2246822519u ^ v.y * 3266489917u;
  h ^= h >> 15u;
  h *= 2246822519u;
  h ^= h >> 13u;
  return float(h >> 8u) * (1.0 / 16777216.0) - 0.5;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  vec4 lit = texture(uVolume, uv);
  float light = max(lit.x, 0.0);
  // Mixed in linear light, where a little of a bright color goes a long way.
  float warmth = clamp(lit.y, 0.0, 1.0) * 0.7;
  float dither = speck(gl_FragCoord.xy) / 255.0;

  if (uLightMode > 0.5) {
    // The spread carries the color. The brightest light lifts toward the page's white.
    float level = 1.0 - exp(-lit.b * uGain * 0.61);
    float core = smoothstep(0.04, 1.02, lit.a);
    float warmMix = smoothstep(0.12, 0.46, lit.y);
    vec3 full = uColor / max(max(uColor.r, uColor.g), max(uColor.b, 0.001));
    vec3 tint = mix(uColor, full, 0.33);
    vec3 lightTint = mix(vec3(1.0), uWarmDay, warmMix * 0.36);
    vec3 color = pow(mix(tint, lightTint, core * 0.90), vec3(1.0 / 2.2));
    float cover = clamp(level * 0.78 * uPresence + dither, 0.0, 1.0);
    outColor = vec4(color * cover, cover);
    return;
  }

  // Glow: the accent, lifting toward its highlight as the light gathers.
  float level = 1.0 - exp(-light * uGain * 0.45);
  vec3 tone = mix(mix(uColor, uWarm, warmth), uHighlight, 0.02 + 0.42 * smoothstep(0.6, 1.0, level));
  vec3 glow = pow(tone * level, vec3(1.0 / 2.2));
  float peak = max(max(glow.r, glow.g), glow.b);
  glow *= CEILING * (1.0 - exp(-peak / CEILING)) / max(peak, 0.0001);
  float cover = clamp(level * 1.7, 0.0, 1.0) * uPresence;
  outColor = vec4(max(glow + dither, 0.0) * cover, cover);
}`;

const LOOK = {
  speed: 1,
  brightness: 6,
  quality: 1,
  fps: 30,
  // The fade in, in seconds: the tokens' `form` (600ms), a backdrop forming in once. At 1.6 the
  // header stood empty long enough to read as slow; the shelves had the shorter fade first.
  intro: 0.6,
  volumePixels: 1_600_000,
} as const;

type Program = { program: WebGLProgram; uniforms: Record<string, WebGLUniformLocation | null> };

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  // A shader that does not compile leaves the backdrop empty: say why, where a developer looks.
  console.warn(gl.getShaderInfoLog(shader));
  gl.deleteShader(shader);
  return null;
}

function link(gl: WebGL2RenderingContext, fragmentSource: string): Program | null {
  const vertex = compile(gl, gl.VERTEX_SHADER, QUAD_VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.bindAttribLocation(program, 0, "aPosition");
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  const uniforms: Program["uniforms"] = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i);
    if (info) uniforms[info.name] = gl.getUniformLocation(program, info.name);
  }
  return { program, uniforms };
}

/** A token's color as the page resolves it now, in the linear channels the shader mixes in. */
function tokenLinear(name: string): [number, number, number] {
  const hex = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const found = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})/i.exec(hex);
  const channel = (at: number) => (Number.parseInt(found?.[at] ?? "ff", 16) / 255) ** 2.2;
  return [channel(1), channel(2), channel(3)];
}

/**
 * The amber as a light: its own hue at full strength, eased toward white by `lift`. The dark
 * page's glow takes it a third of the way there; the light page's, most of the hue itself.
 */
function warmOf(linear: number[], lift: number) {
  const peak = Math.max(...linear, 0.001);
  return linear.map((x) => x / peak + (1 - x / peak) * lift);
}

export function Drawing({ of }: { of: DrawingKind }) {
  const host = useRef<HTMLDivElement>(null);
  const born = useNearViewport(host);

  useEffect(() => {
    const container = host.current;
    if (!container || born === null) return;
    // Made here, not rendered, so a second mount (strict mode runs the effect twice) gets a canvas
    // whose context the first one's cleanup has not already given up.
    const canvas = document.createElement("canvas");
    canvas.className = "backdrop-canvas";
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
    });
    if (!gl) return;

    const floatTargets = !!gl.getExtension("EXT_color_buffer_float");
    const volume = link(gl, VOLUME);
    const composite = link(gl, COMPOSITE);
    if (!volume || !composite) {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      return;
    }
    container.appendChild(canvas);

    const buffer = gl.createBuffer();
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // Bound by name, since a call spelled `use...` reads to the hooks lint as a hook.
    const bindProgram = gl.useProgram.bind(gl);
    const texture = gl.createTexture();
    const framebuffer = gl.createFramebuffer();
    const target = { width: 0, height: 0 };
    const sizeTarget = (width: number, height: number) => {
      if (target.width === width && target.height === height) return;
      target.width = width;
      target.height = height;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      if (floatTargets) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    };

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const view = { width: 1, height: 1, volumeWidth: 1, volumeHeight: 1 };
    const state = { clock: 0 };
    const introDuration = LOOK.intro;
    // The fade-in follows the wall clock, so a tab that loads behind another one is settled when
    // it is shown rather than starting its fade then.
    const introAt = () =>
      still ? 1 : Math.min(1, (performance.now() - born) / 1000 / introDuration);
    let base = tokenLinear("--color-accent");
    let amber = tokenLinear("--color-tile-amber");
    const scene = DRAWINGS.indexOf(of);
    const style = getComputedStyle(container);
    const mirror = style.direction === "rtl" ? 1 : 0;
    let light = document.documentElement.dataset.theme !== "dark";

    const render = () => {
      const intro = introAt();
      const presence = intro * intro * (3 - 2 * intro);
      gl.bindVertexArray(vao);
      sizeTarget(view.volumeWidth, view.volumeHeight);

      const v = volume.uniforms;
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.viewport(0, 0, target.width, target.height);
      bindProgram(volume.program);
      gl.uniform2f(v.uView ?? null, view.width, view.height);
      gl.uniform2f(v.uScale ?? null, view.width / target.width, view.height / target.height);
      // One direction from the first frame: the fade in is presence alone. An offset that wound the
      // clock back as it faded made the field run one way and then reverse.
      gl.uniform1f(v.uTime ?? null, state.clock);
      gl.uniform1f(v.uDither ?? null, floatTargets ? 0 : 1 / 255);
      gl.uniform1f(v.uMirror ?? null, mirror);
      gl.uniform1f(v.uLightMode ?? null, light ? 1 : 0);
      gl.uniform1i(v.uScene ?? null, scene);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      const c = composite.uniforms;
      const highlight = base.map((x) => x + (1 - x) * 0.85);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      bindProgram(composite.program);
      gl.uniform2f(c.uResolution ?? null, canvas.width, canvas.height);
      gl.uniform3fv(c.uColor ?? null, base);
      gl.uniform3fv(c.uHighlight ?? null, highlight);
      gl.uniform3fv(c.uWarm ?? null, warmOf(amber, 0.35));
      gl.uniform3fv(c.uWarmDay ?? null, warmOf(amber, 0.12));
      gl.uniform1f(c.uGain ?? null, LOOK.brightness);
      gl.uniform1f(c.uPresence ?? null, presence);
      gl.uniform1f(c.uLightMode ?? null, light ? 1 : 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(c.uVolume ?? null, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const resize = () => {
      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      view.width = width;
      view.height = height;
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      let scale: number = LOOK.quality;
      if (width * height * scale * scale > LOOK.volumePixels)
        scale = Math.sqrt(LOOK.volumePixels / (width * height));
      view.volumeWidth = Math.max(1, Math.round(width * scale));
      view.volumeHeight = Math.max(1, Math.round(height * scale));
      render();
    };
    const sizes = new ResizeObserver(resize);
    sizes.observe(container);

    const themes = new MutationObserver(() => {
      base = tokenLinear("--color-accent");
      amber = tokenLinear("--color-tile-amber");
      light = document.documentElement.dataset.theme !== "dark";
      render();
    });
    themes.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    const interval = 1000 / LOOK.fps;
    let last = 0;
    let before = performance.now();
    let frame = 0;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (document.hidden || now - last < interval) return;
      last = now;
      // Finish the fade even on a direct link that opens with a sheet already up.
      if (
        before - born >= introDuration * 1000 &&
        style.getPropertyValue("--backdrop-motion").trim() === "paused"
      )
        return;
      const dt = Math.min(0.05, (now - before) / 1000);
      before = now;
      state.clock += dt * LOOK.speed;
      render();
    };
    const sight = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry?.isIntersecting && !still) frame = requestAnimationFrame(loop);
    });
    sight.observe(container);

    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      sight.disconnect();
      themes.disconnect();
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(framebuffer);
      gl.deleteProgram(volume.program);
      gl.deleteProgram(composite.program);
      gl.deleteBuffer(buffer);
      gl.deleteVertexArray(vao);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    };
  }, [of, born]);

  return <div ref={host} className="veil-form" />;
}
