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

/// The sphere's point under the screen point `q` (in radii, on the globe's own axes, down positive),
/// on the near side (`side` 1) or the far (`side` -1), as latitude and longitude, with how it faces.
static float3 surface(float2 q, float side, float2 elevation, float turn) {
  const float d = side * sqrt(max(0.0, 1.0 - dot(q, q)));
  // The screen's axes on the sphere: across (1, 0, 0), down (0, cos e, sin e), toward the reader
  // (0, -sin e, cos e), for a globe seen a little from above.
  const float s = elevation.x;
  const float c = elevation.y;
  const float3 p = float3(q.x, q.y * c - d * s, q.y * s + d * c);
  return float3(asin(clamp(-p.y, -1.0, 1.0)), atan2(p.x, p.z) - turn, d);
}

/// How far, in angle, a point lies from the nearest meridian and the nearest parallel, and the
/// parallel's weight: the equator strongest, thinning toward the poles.
static float3 lines(float3 point) {
  const float lat = point.x;
  const float lon = point.y;
  const float meridianStep = 2.0 * PI / MERIDIANS;
  const float toMeridian = abs(fract(lon / meridianStep + 0.5) - 0.5) * meridianStep;
  const float parallelStep = PI / (PARALLELS + 1.0);
  const float k = clamp(round((lat + PI / 2.0) / parallelStep), 1.0, PARALLELS);
  const float parallel = k * parallelStep - PI / 2.0;
  return float3(toMeridian, abs(lat - parallel), 0.3 + 0.5 * cos(parallel));
}

/// The ink a side of the globe lays at `q`: each line's coverage of the pixel, from its distance on
/// the screen (the angle over how fast the angle changes across a pixel, worked out a pixel over).
static float layer(float2 q, float pixel, float facing, float2 elevation, float turn, float width) {
  const float3 here = surface(q, facing, elevation, turn);
  const float3 across = surface(q + float2(pixel, 0.0), facing, elevation, turn);
  const float3 down = surface(q + float2(0.0, pixel), facing, elevation, turn);
  const float3 at = lines(here);
  const float3 atX = lines(across);
  const float3 atY = lines(down);
  // How much each distance changes over one pixel, so it reads in pixels.
  const float2 meridianRate = float2(atX.x - at.x, atY.x - at.x);
  const float2 parallelRate = float2(atX.y - at.y, atY.y - at.y);
  const float meridianPixels = at.x / max(length(meridianRate), 1e-4);
  const float parallelPixels = at.y / max(length(parallelRate), 1e-4);
  // Near a pole the meridians crowd to a point: they fade there rather than fill it.
  const float pole = smoothstep(0.02, 0.25, cos(here.x));
  const float meridian = clamp(width * 0.5 + 0.5 - meridianPixels, 0.0, 1.0) * pole;
  const float parallel = clamp(width * 0.5 + 0.5 - parallelPixels, 0.0, 1.0) * at.z;
  return max(meridian, parallel) * strength(here.z);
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
    level = max(level, layer(q, pixel, 1.0, elevation, turn, widths.x));
    level = max(level, layer(q, pixel, -1.0, elevation, turn, widths.y));
  }
  const float alpha = level * ink.w * presence;
  return half4(half3(ink.rgb * alpha), half(alpha));
}
