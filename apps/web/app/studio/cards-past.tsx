"use client";

import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from "react";

const PastContext = createContext<{ past: boolean; tell: (past: boolean) => void }>({
  past: false,
  tell: () => {},
});

/** Holds whether the front's ways in have scrolled past, for the bar above them to know. */
export function CardsPast({ children }: { children: ReactNode }) {
  const [past, tell] = useState(false);
  return <PastContext value={{ past, tell }}>{children}</PastContext>;
}

/** Whether the front's ways in have scrolled past. False until they are on the page. */
export const useCardsPast = () => useContext(PastContext).past;

/**
 * The front's ways in, which say themselves when they have gone above the window. The bar cannot look
 * for them: the page streams in after it, and what it found first may be replaced.
 */
export function CardsNav({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const nav = useRef<HTMLElement>(null);
  const { tell } = useContext(PastContext);
  useEffect(() => {
    const cards = nav.current;
    if (!cards) return;
    // The page beneath the window counts as seen, so only cards above it have gone past.
    const seen = new IntersectionObserver(
      (entries) => tell(!(entries.at(-1)?.isIntersecting ?? true)),
      { rootMargin: "0% 0% 100000% 0%" },
    );
    seen.observe(cards);
    return () => {
      seen.disconnect();
      tell(false);
    };
  }, [tell]);
  return (
    <nav ref={nav} aria-label={label} className={className}>
      {children}
    </nav>
  );
}
