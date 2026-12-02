// The drifting pixels, ported from the site's (packages/ui/src/tile-field.tsx): round dots lit
// by a slow tide in the order a printed halftone lights them, in the tile's tone lightened
// toward white. The field is our own. The site works in device pixels and here in points, which
// keeps every ratio the same. Change one, change both.

#include <metal_stdlib>
#include <SwiftUI/SwiftUI_Metal.h>
using namespace metal;

// A lattice point's value, from its integer coordinates alone.
static float lattice(int2 cell) {
  uint2 v = uint2(cell) * uint2(2246822519u, 3266489917u);
  uint h = v.x ^ (v.y + 2654435769u + (v.x << 6u) + (v.x >> 2u));
  h ^= h >> 15u;
  h *= 2246822519u;
  h ^= h >> 13u;
  return float(h >> 8u) * (1.0 / 16777216.0);
}

// The lattice read between its points, eased so no crease shows where cells meet.
static float field(float2 p) {
  float2 base = floor(p);
  float2 f = p - base;
  float2 ease = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  int2 c = int2(base);
  return mix(
    mix(lattice(c), lattice(c + int2(1, 0)), ease.x),
    mix(lattice(c + int2(0, 1)), lattice(c + int2(1, 1)), ease.x),
    ease.y
  );
}

// Where in a four by four block a dot falls decides how much tide it takes to light it, in the
// order that spreads lit dots evenly.
static float turnOf(int2 cell) {
  int x = cell.x & 3;
  int y = cell.y & 3;
  int order = ((x ^ y) & 1) * 8 + (y & 1) * 4 + (((x ^ y) >> 1) & 1) * 2 + ((y >> 1) & 1);
  return (float(order) + 0.5) / 16.0;
}

// `look` is the site's: a dot's size in points, the pattern's scale, its density and strength.
// `dots` is the dots' color.
[[ stitchable ]] half4 tileField(float2 position, half4 current, float2 view, float time, float3 dots, float4 look) {
  float size = look.x;
  float2 at = position / size;
  int2 cell = int2(floor(at));
  float2 within = fract(at) - 0.5;

  // A slow tide over the card, read once per dot so a dot is lit or not as a whole.
  float2 p = float2(cell) * size / view.y * look.y;
  float drift = time * 0.05;
  float tide = field(p + float2(drift, -drift * 0.6)) * 0.65
    + field(p * 2.3 - float2(drift * 0.8, drift * 0.3) + 7.1) * 0.35;
  float reach = clamp((tide - 0.56) * look.z * 1.5 + 0.3, 0.0, 0.85);

  float lit = step(turnOf(cell), reach);
  float disc = 1.0 - smoothstep(0.3, 0.42, length(within));
  float cover = lit * disc * look.w;
  return half4(half3(dots * cover), half(cover));
}
