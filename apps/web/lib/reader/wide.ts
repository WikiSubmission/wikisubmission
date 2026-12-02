import { useSyncExternalStore } from "react";

/** The width from which a screen is no phone: the tokens' `md` breakpoint, 48rem. */
const WIDE = "(min-width: 48rem)";

const subscribe = (change: () => void) => {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
};

/**
 * Whether the screen is wider than a phone, read again as it changes. False on the server and in
 * the first paint, so what only a wider screen shows comes in after hydration, never flashes on a
 * phone.
 */
export const useWide = () =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
