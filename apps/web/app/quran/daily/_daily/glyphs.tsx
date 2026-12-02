/*
 * The mark the Daily reading draws that the house's glyph set has no name for: the lock on a day
 * not open yet. Drawn in currentColor, sized by its host.
 */

/** A lock: a day not open yet. */
export function LockGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      aria-hidden
    >
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}
