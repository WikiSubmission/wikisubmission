// The meridians, the site's globe (packages/ui/src/backdrop.tsx), turning: drawn per pixel rather
// than stroked as paths, so a frame costs the graphics chip a little arithmetic a pixel instead of
// the processor rebuilding and stroking hundreds of segments. Each pixel finds the two points of the
// sphere under it, the near and the far, and how far each lies from the nearest meridian and
// parallel, measured on the screen so a line stays a hairline wherever it runs.
#include <metal_stdlib>
#include <SwiftUI/SwiftUI_Metal.h>
using namespace metal;

constant float PI = 3.14159265;
constant float MERIDIANS = 16.0;
constant float PARALLELS = 7.0;

/// How strongly a line reads by how it faces: the near side full, the limb as the site's thinnest
/// meridian, the far side faint.
static float strength(float facing) {
  return facing >= 0.0 ? 0.35 + 0.65 * facing : 0.35 + 0.2 * facing;
}

// Project the latitude and longitude gradients onto the screen. This measures the line
// before folding the distance about its center, so a moving hairline keeps its weight.
static float layer(float2 q, float pixel, float d, float2 elevation, float turn, float width) {
  float y = q.y * elevation.y - d * elevation.x;
  float z = q.y * elevation.x + d * elevation.y;
  float ring = max(length(float2(q.x, z)), 1e-5);
  float lon = atan2(q.x, z) - turn;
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

/// `center` is where the globe stands and `radius` its size,
/// in points; `spin` the sine and cosine of its axis's tilt; `elevation` those of how far above the
/// equator it is seen from; `look` the turn, the presence (the fade in, 0 to 1) and a pixel in
/// points; `widths` the near side's lines and the rest, in pixels; `ink` the hairline in linear
/// channels with its alpha.
[[ stitchable ]] half4 globe(float2 position, half4 current, float2 center, float radius, float2 spin, float2 elevation, float3 look, float2 widths, float4 ink) {
  const float turn = look.x;
  const float presence = look.y;
  const float pixel = look.z / radius;

  // Onto the globe's own axes: from its center, turned back by its tilt, in radii, down positive
  // as the screen's.
  const float2 offset = position - center;
  const float2 turned = float2(offset.x * spin.y + offset.y * spin.x, -offset.x * spin.x + offset.y * spin.y);
  const float2 q = turned / radius;
  const float r = length(q);

  // The rim, a hairline round the whole globe.
  float level = clamp(widths.y * 0.5 + 0.5 - abs(r - 1.0) / pixel, 0.0, 1.0);
  if (r < 1.0) {
    float depth = sqrt(max(0.0, 1.0 - dot(q, q)));
    level = max(level, layer(q, pixel, depth, elevation, turn, widths.x));
    level = max(level, layer(q, pixel, -depth, elevation, turn, widths.y));
  }
  const float alpha = level * ink.w * presence;
  return half4(half3(ink.rgb * alpha), half(alpha));
}
