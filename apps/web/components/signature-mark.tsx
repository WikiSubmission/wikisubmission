/** The box a mark is drawn in and its path is measured by; the database keeps paths in it. */
export const MARK_BOX = { width: 300, height: 100 } as const;

/** A mark as the database keeps it: moves and lines only, so it is drawn as a path and nothing else. */
export const isMark = (mark: string) =>
  mark.length >= 4 && mark.length <= 20000 && /^[ML0-9 .]+$/.test(mark);

/** The room left around a mark's own bounds, so its round stroke is not clipped. */
const EDGE = 3;

/**
 * The box a mark fills: its own bounds, with a hair of room, so a signature drawn small or in
 * one corner of the pad sits flush where it is placed. The whole pad's box where it cannot be read.
 */
function bounds(path: string): string {
  const n = (path.match(/[0-9.]+/g) ?? []).map(Number);
  const xs = n.filter((_, i) => i % 2 === 0);
  const ys = n.filter((_, i) => i % 2 === 1);
  if (!xs.length || xs.length !== ys.length || n.some(Number.isNaN))
    return `0 0 ${MARK_BOX.width} ${MARK_BOX.height}`;
  const left = Math.min(...xs) - EDGE;
  const top = Math.min(...ys) - EDGE;
  return `${left} ${top} ${Math.max(...xs) + EDGE - left} ${Math.max(...ys) + EDGE - top}`;
}

/**
 * A drawn signature: its path in the ink of the text around it, so it reads in either
 * appearance, cropped to what was drawn and as tall as the row it signs, at the row's trailing
 * edge.
 */
export function SignatureMark({ path, label }: { path: string; label: string }) {
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={bounds(path)}
      preserveAspectRatio="xMaxYMid meet"
      className="h-hit-lg w-auto max-w-full"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}
