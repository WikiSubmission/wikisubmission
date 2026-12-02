"use client";

import { useLayoutEffect, useRef, useSyncExternalStore } from "react";

/*
 * Whether the last navigation was a step through history. Next resets the scroll on arrival by
 * scrolling the new route's own content into view, and the reader's routes have none in the page:
 * the front page is drawn by the layout and every other route sits in the fixed sheet. So arriving
 * from elsewhere on the site kept the last page's scroll. The frame resets it instead, except on
 * back and forward, where the browser restores where the reader was. A back gesture fires no
 * click or key first; a link or a typed search does, and clears the mark.
 */
let traversed = false;
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    traversed = true;
  });
  for (const type of ["click", "keydown"])
    window.addEventListener(
      type,
      () => {
        traversed = false;
      },
      true,
    );
}
const noSubscribe = () => () => {};

/** Arriving at the reader from elsewhere on the site starts at the top, as any other page does. */
export function useArrivalScroll() {
  // False while hydrating the page the browser loaded, true when the reader mounts on the client.
  const onClient = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
  const arrivedByLink = useRef(onClient);
  useLayoutEffect(() => {
    if (arrivedByLink.current && !traversed && !window.location.hash) window.scrollTo(0, 0);
    traversed = false;
  }, []);
}
