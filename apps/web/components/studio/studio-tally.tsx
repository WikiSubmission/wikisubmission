import { cn, DocumentGlyph, PersonGlyph } from "@ws/ui";
import type { ComponentType, ReactNode } from "react";
import { countOf, isShelf, type StudioFile } from "../../lib/studio";
import { GLYPHS } from "./shelf-glyphs";

const Part = ({
  Glyph,
  shrinks = false,
  children,
}: {
  Glyph: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  shrinks?: boolean;
  children: ReactNode;
}) => (
  <span
    className={cn("inline-flex items-center gap-xs", shrinks ? "min-w-0 max-w-full" : "shrink-0")}
  >
    <Glyph aria-hidden className="size-icon-sm shrink-0" />
    {children}
  </span>
);

/**
 * Whose a collection is and then how much it holds, a glyph before each in place of the words: the
 * number is said in full to a screen reader alone. It takes the type and the ink of the line it is in, and
 * where both do not fit the count goes under the name, which is never cut for it.
 */
export function StudioTally({
  files,
  count = files.length,
  by,
}: {
  /** Those that say what it holds: all of them, or its first. */
  files: readonly Pick<StudioFile, "medium">[];
  count?: number;
  by: string;
}) {
  const [first] = files;
  const medium = files.every((f) => f.medium === first?.medium) ? first?.medium : null;
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-sm">
      {by ? (
        <Part Glyph={PersonGlyph} shrinks>
          <span className="sr-only">By</span>
          <span className="truncate">{by}</span>
        </Part>
      ) : null}
      <Part Glyph={isShelf(medium) ? GLYPHS[medium] : DocumentGlyph}>
        <span aria-hidden>{count.toLocaleString("en-US")}</span>
        <span className="sr-only">{countOf(files, count)}</span>
      </Part>
    </span>
  );
}
