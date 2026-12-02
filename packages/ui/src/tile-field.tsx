"use client";

import { useEffect, useRef } from "react";
import type { GeometryTone } from "./geometry-seed.ts";

/*
 * The pixels backdrop, drawn on a card. A page of cards cannot hold a WebGL context each (a
 * browser keeps about sixteen alive and silently drops the rest), so one hidden canvas draws for
 * all of them: each visible card hands over its size and tone, the shared renderer draws that
 * card's frame, and the frame is copied onto the card's own canvas. A card off screen is skipped,
 * and when none is registered the renderer stops. The dots are the tone lightened, over the
 * tone's own fill, so every card of a category shares one color. Reduce Motion draws one frame.
 */
const VERTEX = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;

uniform vec3  uColor;
uniform vec2  uResolution;
uniform float uTime;
uniform float uPixelSize;
uniform float uScale;
uniform float uDensity;
uniform float uStrength;
out vec4 outColor;

// A lattice point's value, from its integer coordinates alone.
float lattice(ivec2 cell) {
  uvec2 v = uvec2(cell) * uvec2(2246822519u, 3266489917u);
  uint h = v.x ^ (v.y + 2654435769u + (v.x << 6u) + (v.x >> 2u));
  h ^= h >> 15u;
  h *= 2246822519u;
  h ^= h >> 13u;
  return float(h >> 8u) * (1.0 / 16777216.0);
}

// The lattice read between its points, eased so no crease shows where cells meet.
float field(vec2 p) {
  vec2 base = floor(p);
  vec2 f = p - base;
  vec2 ease = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  ivec2 c = ivec2(base);
  return mix(
    mix(lattice(c), lattice(c + ivec2(1, 0)), ease.x),
    mix(lattice(c + ivec2(0, 1)), lattice(c + ivec2(1, 1)), ease.x),
    ease.y
  );
}

// Where in a four by four block a dot falls decides how much tide it takes to light it, in the
// order that spreads lit dots evenly: the ordered dither a printed halftone uses.
float turn(ivec2 cell) {
  int x = cell.x & 3;
  int y = cell.y & 3;
  int order = ((x ^ y) & 1) * 8 + (y & 1) * 4 + (((x ^ y) >> 1) & 1) * 2 + ((y >> 1) & 1);
  return (float(order) + 0.5) / 16.0;
}

void main() {
  vec2 at = gl_FragCoord.xy / uPixelSize;
  ivec2 cell = ivec2(floor(at));
  vec2 within = fract(at) - 0.5;

  // A slow tide over the card, two fields drifting across each other, read once per dot so a
  // dot is lit or not as a whole.
  vec2 p = vec2(cell) * uPixelSize / uResolution.y * uScale;
  float drift = uTime * 0.05;
  float tide = field(p + vec2(drift, -drift * 0.6)) * 0.65
    + field(p * 2.3 - vec2(drift * 0.8, drift * 0.3) + 7.1) * 0.35;
  float reach = clamp((tide - 0.56) * uDensity * 1.5 + 0.3, 0.0, 0.85);

  float lit = step(turn(cell), reach);
  float disc = 1.0 - smoothstep(0.3, 0.42, length(within));
  float cover = lit * disc * uStrength;
  outColor = vec4(uColor * cover, cover);
}`;

const LOOK = {
  pixelSize: 4,
  patternScale: 3,
  patternDensity: 1.6,
  strength: 0.5,
  fps: 24,
} as const;

interface Tile {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  color: [number, number, number];
  offset: number;
  visible: boolean;
}

const tiles = new Set<Tile>();
let renderer: {
  gl: WebGL2RenderingContext;
  canvas: HTMLCanvasElement;
  uniforms: Record<string, WebGLUniformLocation | null>;
} | null = null;
let frame = 0;
let started = 0;
let last = 0;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function build() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
  });
  if (!gl) return null;
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
  };
  const vertex = compile(gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.bindAttribLocation(program, 0, "aPosition");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  // Bound by name, since a call spelled `use...` reads to the hooks lint as a hook.
  const bindProgram = gl.useProgram.bind(gl);
  bindProgram(program);
  const uniforms: Record<string, WebGLUniformLocation | null> = {};
  for (const name of [
    "uColor",
    "uResolution",
    "uTime",
    "uPixelSize",
    "uScale",
    "uDensity",
    "uStrength",
  ])
    uniforms[name] = gl.getUniformLocation(program, name);
  canvas.addEventListener("webglcontextlost", () => {
    renderer = null;
  });
  return { gl, canvas, uniforms };
}

function paint(tile: Tile, now: number) {
  renderer ??= build();
  if (!renderer) return;
  const { gl, canvas, uniforms } = renderer;
  const { width, height } = tile.canvas;
  if (!width || !height) return;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  gl.viewport(0, 0, width, height);
  gl.uniform3fv(uniforms.uColor ?? null, tile.color);
  gl.uniform2f(uniforms.uResolution ?? null, width, height);
  gl.uniform1f(uniforms.uTime ?? null, tile.offset + (now - started) / 1000);
  gl.uniform1f(
    uniforms.uPixelSize ?? null,
    LOOK.pixelSize * (tile.canvas.width / (tile.canvas.clientWidth || width)),
  );
  gl.uniform1f(uniforms.uScale ?? null, LOOK.patternScale);
  gl.uniform1f(uniforms.uDensity ?? null, LOOK.patternDensity);
  gl.uniform1f(uniforms.uStrength ?? null, LOOK.strength);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  tile.ctx.clearRect(0, 0, width, height);
  tile.ctx.drawImage(canvas, 0, 0);
}

/*
 * While the page scrolls the fields hold their frame: each frame drawn is copied onto every card
 * in view, work that competes with the scroll itself, and a pause of a moment in a slow drift is
 * not seen. They go on a beat after the scroll stops.
 */
let scrolled = 0;
const SCROLL_REST_MS = 200;
const onScroll = () => {
  scrolled = performance.now();
};

function loop(now: number) {
  frame = requestAnimationFrame(loop);
  if (document.hidden || now - last < 1000 / LOOK.fps || now - scrolled < SCROLL_REST_MS) return;
  last = now;
  for (const tile of tiles) if (tile.visible) paint(tile, now);
}

function register(tile: Tile) {
  if (tiles.size === 0)
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  tiles.add(tile);
  if (!started) started = performance.now();
  if (!still() && !frame) frame = requestAnimationFrame(loop);
}

function release(tile: Tile) {
  tiles.delete(tile);
  if (tiles.size === 0) document.removeEventListener("scroll", onScroll, { capture: true });
  if (tiles.size === 0 && frame) {
    cancelAnimationFrame(frame);
    frame = 0;
  }
}

/** A tone's dots: the tile's fill lightened toward white, as the three channels the shader takes. */
function dotsOf(tone: GeometryTone): [number, number, number] {
  const hex = getComputedStyle(document.documentElement)
    .getPropertyValue(`--color-tile-${tone}`)
    .trim();
  const found = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})/i.exec(hex);
  const channel = (at: number) => {
    const v = Number.parseInt(found?.[at] ?? "ff", 16) / 255;
    return v + (1 - v) * 0.6;
  };
  return [channel(1), channel(2), channel(3)];
}

const seedOf = (seed: string) => {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) + 1;
};

/** The pixels, drawn on a card behind its words. The card gives its tone and a seed that sets where in the field it looks. */
export function TileField({ tone, seed }: { tone: GeometryTone; seed: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const tile: Tile = { canvas, ctx, color: dotsOf(tone), offset: seedOf(seed), visible: false };
    // A canvas holds pixels only while its card is on screen: a page of cards would otherwise hold
    // tens of megabytes of frames nobody sees.
    const size = () => {
      if (!tile.visible) {
        canvas.width = 1;
        canvas.height = 1;
        return;
      }
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      paint(tile, performance.now());
    };
    const sizes = new ResizeObserver(size);
    sizes.observe(canvas);
    const sight = new IntersectionObserver(
      ([entry]) => {
        tile.visible = entry?.isIntersecting ?? false;
        size();
      },
      { rootMargin: "100px" }, // tokens-allow: an observer's lead distance, not a visual value
    );
    sight.observe(canvas);
    // The appearance moves the tones a step, so read them again when it flips.
    const themes = new MutationObserver(() => {
      tile.color = dotsOf(tone);
      if (tile.visible) paint(tile, performance.now());
    });
    themes.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    register(tile);
    return () => {
      release(tile);
      sizes.disconnect();
      sight.disconnect();
      themes.disconnect();
    };
  }, [tone, seed]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute inset-0 size-full rounded-card"
    />
  );
}
