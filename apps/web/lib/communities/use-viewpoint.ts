"use client";

import { useEffect, useState } from "react";
import type { Here } from "./near";

/** Where a reader sees the communities from: their city or the edge's, country and community. */
export interface Viewpoint {
  here: Here | null;
  signedIn: boolean;
  own: string | null;
  country: string;
}

/** Nothing known: every area keeps its row, as for a stranger the edge cannot place. */
export const NO_VIEWPOINT: Viewpoint = { here: null, signedIn: false, own: null, country: "" };

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/** The answer as the route gives it, or nothing where it is not that shape. */
export function readViewpoint(data: unknown): Viewpoint | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  const at = d.here as Record<string, unknown> | null | undefined;
  const here =
    at && finite(at.latitude) && finite(at.longitude)
      ? { latitude: at.latitude, longitude: at.longitude }
      : null;
  return {
    here,
    signedIn: d.signedIn === true,
    own: typeof d.own === "string" ? d.own : null,
    country: typeof d.country === "string" ? d.country : "",
  };
}

/**
 * The reader's viewpoint, asked of `/api/communities/viewpoint` once the page is in the browser,
 * since a page built ahead cannot read the request. Until it answers, or where it fails, nothing
 * is known.
 */
export function useViewpoint(): Viewpoint {
  const [point, setPoint] = useState(NO_VIEWPOINT);
  useEffect(() => {
    const ask = new AbortController();
    fetch("/api/communities/viewpoint", { signal: ask.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: unknown) => {
        const read = readViewpoint(data);
        if (read) setPoint(read);
      })
      .catch(() => {});
    return () => ask.abort();
  }, []);
  return point;
}
