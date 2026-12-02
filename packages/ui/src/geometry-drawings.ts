import { GEOMETRY_KINDS, type GeometryKind } from "./geometry-seed.ts";

/*
 * The drawings behind Geometry (geometry.tsx): each pattern as one SVG, computed once at module
 * load. Kept free of React so the stylesheet's copy of the masks can be tested against them.
 */
const N = 19;
const TAU = Math.PI * 2;
const r2 = (n: number) => Math.round(n * 100) / 100;
const at = (cx: number, cy: number, r: number, a: number) =>
  `${r2(cx + r * Math.cos(a))} ${r2(cy + r * Math.sin(a))}`;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** The nineteen-pointed star {19/7}: one unbroken line through every point. */
export const star = (cx: number, cy: number, r: number) =>
  `${range(N + 1)
    .map((i) => `${i ? "L" : "M"}${at(cx, cy, r, -Math.PI / 2 + (((i * 7) % N) * TAU) / N)}`)
    .join("")}Z`;

const circle = (cx: number, cy: number, r: number) =>
  `<circle cx="${cx}" cy="${cy}" r="${r2(r)}"/>`;

const DRAWINGS: Record<GeometryKind, string> = {
  star: `<path d="${star(66, 66, 54)}"/>${circle(66, 66, 54)}${circle(66, 66, 21)}`,
  rings: range(N)
    .map((i) => circle(100, 100, 7 + i * 7.6))
    .join(""),
  rays: `${range(N)
    .map((i) => `<path d="M100 100L${at(100, 100, 150, Math.PI + (i * Math.PI) / 2 / (N - 1))}"/>`)
    .join("")}${circle(100, 100, 38)}${circle(100, 100, 76)}`,
  petals: range(N)
    .map((i) =>
      circle(r2(68 + 26 * Math.cos((i * TAU) / N)), r2(68 + 26 * Math.sin((i * TAU) / N)), 26),
    )
    .join(""),
  steps: range(11)
    .map((i) => {
      const d = 8 + i * 12;
      return `<path d="M${84 - d} 84L84 ${84 - d}L${84 + d} 84L84 ${84 + d}Z"/>`;
    })
    .join(""),
  waves: range(10)
    .map((i) => {
      const y = 12 + i * 9.5;
      const pts = range(21).map((j) => `${j * 5} ${r2(y + 3.2 * Math.sin(j * 0.62 + i * 0.7))}`);
      return `<path d="M${pts.join("L")}"/>`;
    })
    .join(""),
};

/**
 * Each pattern as a CSS mask. The stylesheet carries these once, a rule a pattern
 * (`.geometry-art-<kind>` in styles.css), so a page of tiles does not repeat a pattern's whole
 * drawing in every tile's markup; the test beside this file holds the two to the same bytes.
 */
export const GEOMETRY_MASKS = Object.fromEntries(
  GEOMETRY_KINDS.map((k) => [
    k,
    `url("data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none" stroke="black" stroke-width="0.45">${DRAWINGS[k]}</svg>`,
    )}")`,
  ]),
) as Record<GeometryKind, string>;

/**
 * A pattern as a standalone SVG in one stroke, for a surface CSS masks cannot reach: the link
 * preview card, which Satori draws.
 */
export const geometrySvg = (kind: GeometryKind, stroke: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none" stroke="${stroke}" stroke-width="0.45">${DRAWINGS[kind]}</svg>`;
