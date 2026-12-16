/** The box a mark is drawn in and its path is measured by; the database keeps paths in it. */
export const MARK_BOX = { width: 300, height: 100 } as const;

/** A mark as the database keeps it: moves and lines only, so it is drawn as a path and nothing else. */
export const isMark = (mark: string) =>
  mark.length >= 4 && mark.length <= 20000 && /^[ML0-9 .]+$/.test(mark);

/**
 * A drawn signature: its path in the ink of the text around it, so it reads in either
 * appearance, as wide as its place allows and never taller than the row it signs.
 */
export function SignatureMark({ path, label }: { path: string; label: string }) {
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${MARK_BOX.width} ${MARK_BOX.height}`}
      className="h-hit-lg w-auto"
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
