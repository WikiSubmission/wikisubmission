"use client";

import { useEffect } from "react";

/**
 * Set inside a place on the front that a link goes to. An address that names the place can arrive
 * before the page has streamed in, so it is brought into view once it is there.
 */
export function ArriveAt({ id }: { id: string }) {
  useEffect(() => {
    if (window.location.hash === `#${id}`) document.getElementById(id)?.scrollIntoView();
  }, [id]);
  return null;
}
