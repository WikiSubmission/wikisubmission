"use client";

import type { PracticePlace } from "@ws/db/contract";
import { CITY_SEARCH_FAILED, LOCATION } from "../../content/practices";
import { localStore } from "../storage";
import { FOLLOW_CHECKED_STORE, FOLLOW_STORE } from ".";
import { placeAt } from "./actions";

/** Told when the city starts or stops following the location, so every card says it at once. */
const FOLLOW_EVENT = "ws:practices-follow";

/**
 * The browser's location as a city: one coarse fix (a city is all that is wanted, so never a
 * precise one), then its name and clock from the server. Asks the browser's question on the first
 * use, so it is only ever called from a tap.
 */
export async function locateHere(): Promise<{ place: PracticePlace } | { error: string }> {
  if (typeof navigator === "undefined" || !navigator.geolocation)
    return { error: LOCATION.unavailable };
  const fix = await new Promise<GeolocationPosition | GeolocationPositionError>((resolve) =>
    navigator.geolocation.getCurrentPosition(resolve, resolve, {
      enableHighAccuracy: false,
      maximumAge: 10 * 60 * 1000,
      timeout: 20 * 1000,
    }),
  );
  if (!("coords" in fix))
    return { error: fix.code === fix.PERMISSION_DENIED ? LOCATION.off : LOCATION.unfound };
  return placeAt(fix.coords.latitude, fix.coords.longitude).catch(() => ({
    error: CITY_SEARCH_FAILED,
  }));
}

/** Whether the browser already allows the location, without asking: a follow never asks. */
export async function locationAllowed(): Promise<boolean> {
  try {
    return (await navigator.permissions.query({ name: "geolocation" })).state === "granted";
  } catch {
    return false;
  }
}

/** When the location last set the city while the city follows it; null while it does not. */
export function followedAt(): Date | null {
  return localStore.read(FOLLOW_STORE, (at) => (at ? new Date(at) : null));
}

/** The city follows the location from now, taken at `at`; null stops it, as a city chosen by name does. */
export function follow(at: Date | null) {
  // Without storage the city still serves this visit; it only stops following.
  if (at) localStore.write(FOLLOW_STORE, at.toISOString());
  else {
    localStore.remove(FOLLOW_STORE);
    localStore.remove(FOLLOW_CHECKED_STORE);
  }
  window.dispatchEvent(new Event(FOLLOW_EVENT));
}

/** Calls back whenever the city starts or stops following, here or in another tab. */
export function onFollowChange(callback: () => void): () => void {
  const storage = (e: StorageEvent) => {
    if (e.key === FOLLOW_STORE || e.key === null) callback();
  };
  window.addEventListener(FOLLOW_EVENT, callback);
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener(FOLLOW_EVENT, callback);
    window.removeEventListener("storage", storage);
  };
}

/** Whether a look is due, at most every five minutes as the app's `PlaceFollower` looks; marks it taken. */
export function lookDue(now = Date.now()): boolean {
  const last = localStore.read(FOLLOW_CHECKED_STORE, (raw) => Number(raw ?? 0));
  if (now - last < 5 * 60 * 1000) return false;
  // A look that storage cannot mark as taken is not due: it would be due again at once.
  return localStore.write(FOLLOW_CHECKED_STORE, String(now));
}
