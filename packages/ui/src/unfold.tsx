"use client";

import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

/**
 * What opens in place and closes again, what is beneath it making way at the same pace: the
 * settings under a line, a row that only one answer needs. Its children are given while it is
 * closed too, so they are still there to be seen folding away; once folded they leave the page.
 * Open from the first, it stands without an entrance unless it `arrives`. Under Reduce Motion it is
 * there or not.
 */
export function Unfold({
  open,
  arrives = false,
  spacing,
  children,
}: {
  open: boolean;
  /** Came after the page around it (a search's overview): it opens as it is first drawn. */
  arrives?: boolean;
  /** The spacing of the stack it stands in, so the room above it folds away with it. */
  spacing?: "xs" | "sm" | "md" | "lg" | "xl";
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [present, setPresent] = useState(open);
  const [shown, setShown] = useState(open && !arrives);
  if (open && !present) setPresent(true);

  useLayoutEffect(() => {
    // Measured folded first, so there is a state for it to open from.
    if (open && present) box.current?.getBoundingClientRect();
    setShown(open);
  }, [open, present]);

  useEffect(() => {
    if (open || shown || !present) return;
    let folding = true;
    void Promise.allSettled((box.current?.getAnimations() ?? []).map((a) => a.finished)).then(
      () => {
        if (folding) setPresent(false);
      },
    );
    return () => {
      folding = false;
    };
  }, [open, shown, present]);

  if (!present) return null;
  return (
    <div
      ref={box}
      className="unfold"
      data-open={shown || undefined}
      data-arrives={arrives || undefined}
      inert={!open}
      style={
        spacing ? ({ "--unfold-gap": `var(--spacing-${spacing})` } as CSSProperties) : undefined
      }
    >
      <div>{children}</div>
    </div>
  );
}
