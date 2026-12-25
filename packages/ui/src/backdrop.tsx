import { cn } from "./cn.ts";
import { Drawing } from "./drawing.tsx";
import { DRAWINGS, type DrawingKind } from "./drawings.ts";

/*
 * The backdrops. Each sits behind a context's content, fills it, and takes no pointer events. The
 * context carries `relative isolate overflow-hidden` so the backdrop stays inside it; Section does
 * this for you. One backdrop per context, with each drawing used once per page.
 */
const BACKDROPS = ["meridians", "lattice", "dots", ...DRAWINGS] as const;
export type BackdropKind = (typeof BACKDROPS)[number];
const isDrawing = (kind: BackdropKind): kind is DrawingKind =>
  (DRAWINGS as readonly string[]).includes(kind);

/**
 * Where the backdrop sits. A `scene` fills a tall section and is cropped by it. A `band` is a
 * shallow strip (a Page header): a figure stands past its trailing edge, centered on its height
 * and cropped by it. A `section-head` holds a drawing at the top of a longer section.
 */
export type BackdropPlace = "scene" | "band" | "section-head";

/** A context that can hold a backdrop. */
export const BACKDROP_HOST = "relative isolate overflow-hidden";

/*
 * The drawings are computed once at module load, so the markup is the same on the server and the
 * client. Each frame stretches or crops to its context; strokes stay one hairline wide at any size.
 */
const W = 1600;
const H = 800;
const round = (n: number) => Math.round(n * 10) / 10;

/*
 * The meridians: the globe the app draws (`Globe.metal`), in hairlines. A sphere seen a little
 * from above and leaning in from the corner, sixteen meridians and seven parallels, each line
 * strong where it faces the reader and faint where it runs behind, so the drawing has a near
 * side and a far one and reads as a globe, not as rings. Every circle on a sphere is an ellipse
 * on the page, so each line is one ellipse cut in two at the limb: its near half and its far.
 */
const GLOBE = { cx: 800, cy: 640, r: 560, tilt: -24, lift: 0.16 } as const;
const GREAT_CIRCLES = 8;
const PARALLELS = 7;
/** How strongly a line reads by how it faces, as the app's shader weighs it. */
const strength = (facing: number) => (facing >= 0 ? 0.35 + 0.65 * facing : 0.35 + 0.2 * facing);

type GlobeArc = { key: string; d: string; opacity: number };
const globeArcs: GlobeArc[] = (() => {
  const R = GLOBE.r;
  const sin = GLOBE.lift;
  const cos = Math.sqrt(1 - sin * sin);
  const arcs: GlobeArc[] = [];
  const point = (x: number, y: number) => `${round(x)} ${round(y)}`;
  const halves = (
    key: string,
    from: [number, number],
    to: [number, number],
    radii: [number, number],
    turn: number,
    nearSweep: 0 | 1,
    facing: [number, number],
  ) => {
    const arc = (sweep: number) =>
      `M${point(...from)}A${round(radii[0])} ${round(radii[1])} ${round(turn)} 0 ${sweep} ${point(...to)}`;
    arcs.push(
      { key: `${key}n`, d: arc(nearSweep), opacity: round(strength(facing[0]) * 100) / 100 },
      { key: `${key}f`, d: arc(1 - nearSweep), opacity: round(strength(facing[1]) * 100) / 100 },
    );
  };
  // A pair of meridians is one great circle through the poles. Its ellipse is as long as the
  // globe is wide and as narrow as the circle is turned edge on, and the limb cuts it at the ends
  // of its long axis.
  for (let k = 0; k < GREAT_CIRCLES; k++) {
    const longitude = (Math.PI * (k + 0.5)) / GREAT_CIRCLES;
    const normal: [number, number] = [Math.cos(longitude), -Math.sin(longitude) * sin];
    const length = Math.hypot(...normal);
    const along: [number, number] = [-normal[1] / length, normal[0] / length];
    // The point of the circle nearest the reader says which half is the near one.
    const t = Math.atan2(sin, Math.cos(longitude) * cos);
    const nearest: [number, number] = [
      R * Math.cos(t) * Math.sin(longitude),
      -R * (Math.sin(t) * cos - Math.cos(t) * Math.cos(longitude) * sin),
    ];
    const facing = Math.sin(t) * sin + Math.cos(t) * Math.cos(longitude) * cos;
    const from: [number, number] = [-R * along[0], -R * along[1]];
    const to: [number, number] = [R * along[0], R * along[1]];
    const side =
      (to[0] - from[0]) * (nearest[1] - from[1]) - (to[1] - from[1]) * (nearest[0] - from[0]);
    halves(
      `m${k}`,
      from,
      to,
      [R, R * Math.abs(Math.sin(longitude)) * cos],
      (Math.atan2(along[1], along[0]) * 180) / Math.PI,
      side < 0 ? 1 : 0,
      [facing, -facing],
    );
  }
  // A parallel is a level circle: a flat ellipse, its lower half the near one.
  for (let j = 1; j <= PARALLELS; j++) {
    const latitude = (Math.PI * j) / (PARALLELS + 1) - Math.PI / 2;
    const radius = R * Math.cos(latitude);
    const cy = -R * Math.sin(latitude) * cos;
    halves(`p${j}`, [-radius, cy], [radius, cy], [radius, radius * sin], 0, 0, [
      Math.sin(latitude) * sin + Math.cos(latitude) * cos,
      Math.sin(latitude) * sin - Math.cos(latitude) * cos,
    ]);
  }
  return arcs;
})();
/**
 * The near side alone, for a scene: behind a centered title the globe stands upright and solid,
 * since its far lines showing through doubled the drawing under the words. In a band it leans in
 * from the corner and is seen through, as the app's is.
 */
const nearArcs = globeArcs.filter((a) => a.key.endsWith("n"));
/**
 * Where the upright globe stands in a scene: high enough that its pole, where every meridian
 * meets, is above the frame. Under a title the lines then run evenly, where a pole in view put a
 * burst of them behind the words.
 */
const SCENE_CY = 500;
/** The limb, the globe's own edge, as faint as a line seen edge on. */
const LIMB = strength(0);

/** The globe framed tight, for a band that places the figure itself rather than the scene. */
const GLOBE_PAD = 40;
const GLOBE_FRAME = [
  GLOBE.cx - GLOBE.r - GLOBE_PAD,
  GLOBE.cy - GLOBE.r - GLOBE_PAD,
  2 * (GLOBE.r + GLOBE_PAD),
  2 * (GLOBE.r + GLOBE_PAD),
].join(" ");

function MeridianLayer({ place }: { place: BackdropPlace }) {
  const band = place === "band";
  return (
    <div className="veil-layer">
      <svg
        viewBox={band ? GLOBE_FRAME : `0 0 ${W} ${H}`}
        preserveAspectRatio={band ? "xMidYMid meet" : "xMidYMin slice"}
        aria-hidden
      >
        <g
          className="veil-line"
          transform={
            band
              ? `translate(${GLOBE.cx} ${GLOBE.cy}) rotate(${GLOBE.tilt})`
              : `translate(${GLOBE.cx} ${SCENE_CY})`
          }
          vectorEffect="non-scaling-stroke"
        >
          <circle r={GLOBE.r} strokeOpacity={LIMB} vectorEffect="non-scaling-stroke" />
          {(band ? globeArcs : nearArcs).map((a) => (
            <path key={a.key} d={a.d} strokeOpacity={a.opacity} vectorEffect="non-scaling-stroke" />
          ))}
        </g>
      </svg>
    </div>
  );
}

/*
 * The lattice: the eight-pointed star of the classic tiling, two squares turned against each
 * other, repeated on a square grid so the crosses form between the stars. Hairlines, fading from
 * the trailing edge in.
 */
const CELL = 120;
const LATTICE = { half: 40, id: "ws-lattice" } as const;

function LatticeLayer() {
  const c = CELL / 2;
  const h = LATTICE.half;
  return (
    <div className="veil-layer">
      <svg aria-hidden>
        <defs>
          <pattern id={LATTICE.id} width={CELL} height={CELL} patternUnits="userSpaceOnUse">
            <rect x={c - h} y={c - h} width={2 * h} height={2 * h} className="veil-line" />
            <rect
              x={c - h}
              y={c - h}
              width={2 * h}
              height={2 * h}
              transform={`rotate(45 ${c} ${c})`}
              className="veil-line"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${LATTICE.id})`} />
      </svg>
    </div>
  );
}

/**
 * A backdrop behind a context's content.
 *
 * - `meridians`: the globe in hairlines, as the app draws it: a sphere seen a little from above,
 *   its near lines strong and its far ones faint. In a band it leans in from the corner and is
 *   seen through; in a scene it stands upright, its near side alone, its pole above the frame. It forms in once and drifts slowly. Reduce Motion shows it formed and
 *   still.
 * - `lattice`: the eight-pointed star tiling in hairlines, fading from the trailing edge in.
 * - The drawings, lit scenes in the accent with a little warmth, one to a room (`Drawing`):
 *   `shelves` for the Library, `town` for the communities, `lantern` for
 *   giving, the `flourish` for the Quran and the chat and where a room has
 *   none of its own, `window` for Studio's shelves and collections, and `canopy` for its front.
 *   Drawn by two shader passes on plain WebGL2, tinted satin on the light page and held still under
 *   Reduce Motion. Each fades toward the title and down into the page as the meridians do.
 * - `dots`: a field of hairline dots from the top leading corner that fades out, the dots of the
 *   Explore figures tiles, for the head of a page one opens.
 */
export function Backdrop({
  kind,
  fade = false,
  place = "scene",
  className,
}: {
  kind: BackdropKind;
  place?: BackdropPlace;
  /**
   * Also lean the context toward the accent: the page ground under the veil tone, settling back
   * into the page at the foot. Off unless a page asks for it; sections are flat by default.
   */
  fade?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={cn(
        "backdrop",
        `backdrop-${kind}`,
        isDrawing(kind) && "backdrop-drawn",
        `backdrop-${place}`,
        fade && "backdrop-fade",
        className,
      )}
    >
      {kind === "meridians" ? (
        <div className="veil-form">
          <MeridianLayer place={place} />
        </div>
      ) : null}
      {isDrawing(kind) ? <Drawing of={kind} /> : null}
      {kind === "lattice" ? (
        <div className="veil-form">
          <LatticeLayer />
        </div>
      ) : null}
    </div>
  );
}

/*
 * The meridians and the lattice as standalone SVG, for a surface CSS cannot reach: the link
 * preview card, which Satori draws through resvg. The same figures as the layers above, with the
 * fades their CSS masks give them written into the drawing as SVG masks.
 */
const fadeMask = (id: string, x2: number, y2: number, stops: Array<[number, number]>) =>
  `<linearGradient id="${id}g" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops
    .map(([at, o]) => `<stop offset="${at}" stop-color="white" stop-opacity="${o}"/>`)
    .join(
      "",
    )}</linearGradient><mask id="${id}"><rect width="100%" height="100%" fill="url(#${id}g)"/></mask>`;

export function backdropSvg(
  kind: "meridians" | "lattice",
  stroke: string,
  width: number,
  height: number,
): string {
  const open = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" stroke="${stroke}">`;
  if (kind === "meridians") {
    // The frame's slice, as the page's `xMidYMin slice` draws it, and a hairline at that scale.
    const scale = Math.max(width / W, height / H);
    const dx = round((width - W * scale) / 2);
    const rings = [
      `<circle r="${GLOBE.r}" stroke-opacity="${LIMB}"/>`,
      ...globeArcs.map((a) => `<path d="${a.d}" stroke-opacity="${a.opacity}"/>`),
    ].join("");
    return `${open}<defs>${fadeMask("f", 0, 1, [
      [0.45, 1],
      [0.92, 0],
    ])}</defs><g mask="url(#f)"><g transform="translate(${dx} 0) scale(${round(scale * 1000) / 1000}) translate(${GLOBE.cx} ${GLOBE.cy}) rotate(${GLOBE.tilt})" stroke-width="${round(1.5 / scale)}">${rings}</g></g></svg>`;
  }
  const c = CELL / 2;
  const h = LATTICE.half;
  const cells: string[] = [];
  for (let y = 0; y < height; y += CELL)
    for (let x = width; x > -CELL; x -= CELL) {
      const ox = x - CELL;
      cells.push(
        `<rect x="${ox + c - h}" y="${y + c - h}" width="${2 * h}" height="${2 * h}"/>`,
        `<rect x="${ox + c - h}" y="${y + c - h}" width="${2 * h}" height="${2 * h}" transform="rotate(45 ${ox + c} ${y + c})"/>`,
      );
    }
  // Strongest at the trailing edge and the top, as the page's lattice is.
  return `${open}<defs>${fadeMask("h", 1, 0, [
    [0.4, 0],
    [0.95, 1],
  ])}${fadeMask("v", 0, 1, [
    [0.3, 1],
    [1, 0],
  ])}</defs><g mask="url(#h)"><g mask="url(#v)" stroke-width="1.5">${cells.join("")}</g></g></svg>`;
}
