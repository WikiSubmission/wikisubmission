"use server";

import { callerKey } from "@ws/db";
import { MASTER_PREFERENCE, MIDPOINT_PREFERENCE, type PracticePlace } from "@ws/db/contract";
import { practicePlace } from "@ws/practices";
import { site } from "@ws/site";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { CITY_SEARCH_FAILED, LOCATION, NO_CITY } from "../../content/practices";
import { authClient, getViewer } from "../auth/server";
import { asPlaceId, geocode, PLACE_MARK, suggestPlaces } from "../geocode";
import type { Suggested } from "../suggested";
import { PRAYER_EMAIL } from ".";
import { GeocodingLimit } from "./limit";
import { cityAt } from "./reverse";
import { zoneAt } from "./zone";

/** A city chosen costs a lookup: six a caller a minute, sixty in all. */
const lookups = new GeocodingLimit();
/** Suggestions come as a name is typed, so they have more room. */
const suggestions = new GeocodingLimit(30, 300);

/**
 * Places already found, by the words or suggestion that found them, so a look-up opened again (a
 * shared Search link, a reload) costs no second call and no share of the limit. The process's own,
 * bounded: the oldest goes first.
 */
const found = new Map<string, PracticePlace>();
const FOUND_MOST = 500;
const remember = (key: string, place: PracticePlace) => {
  found.delete(key);
  found.set(key, place);
  if (found.size > FOUND_MOST) found.delete(found.keys().next().value as string);
};

/** The caller a lookup is counted against, as the ai service counts its own. */
const caller = async () => callerKey(await headers());

/** The cities Google suggests for what is being typed, for the city field's list. */
export async function suggestCities(query: unknown): Promise<Suggested[]> {
  if (typeof query !== "string" || query.trim().length < 3 || query.length > 160) return [];
  if (!suggestions.take(await caller())) return [];
  const found = await suggestPlaces(query, { citiesOnly: true }).catch(() => []);
  return found.map((s) => ({ value: `${PLACE_MARK}${s.placeId}`, label: s.description }));
}

/**
 * The city a suggestion names, or the words typed, as a place: its name, where it is and its
 * clock. A suggestion keeps the name it was shown with; typed words take Google's.
 */
export async function locateCity(
  value: unknown,
  shown: unknown,
): Promise<{ place: PracticePlace } | { error: string }> {
  const q = typeof value === "string" ? value.trim() : "";
  if (q.length < 2 || q.length > 300) return { error: "Name a city." };
  const key = `${q.toLowerCase()}|${typeof shown === "string" ? shown.trim() : ""}`;
  const known = found.get(key);
  if (known) return { place: known };
  if (!process.env.GOOGLE_MAPS_API_KEY) return { error: "City search is unavailable." };
  if (!lookups.take(await caller())) return { error: "Too many searches. Try again in a minute." };
  let g: Awaited<ReturnType<typeof geocode>>;
  try {
    g = await geocode(q, { resolveTimeZone: false });
  } catch {
    return { error: CITY_SEARCH_FAILED };
  }
  if (!g) return { error: NO_CITY };
  const timeZone = zoneAt(g.latitude, g.longitude);
  if (!timeZone) return { error: NO_CITY };
  const label = asPlaceId(q) && typeof shown === "string" && shown.trim() ? shown : g.address;
  try {
    const place = practicePlace({
      label: label.slice(0, 160),
      latitude: g.latitude,
      longitude: g.longitude,
      timeZone,
    });
    remember(key, place);
    return { place };
  } catch {
    return { error: NO_CITY };
  }
}

/**
 * The city at a point the browser gave (`locateHere`), as the app's location names it: the city
 * and its region, on the clock geo-tz finds there. The point is rounded to about a kilometer
 * first, since a city is all that is wanted, which also lets nearby looks share a lookup. Where
 * Google names nothing, or cannot be asked, the place is still kept, named as your location.
 */
export async function placeAt(
  latitude: unknown,
  longitude: unknown,
): Promise<{ place: PracticePlace } | { error: string }> {
  if (typeof latitude !== "number" || typeof longitude !== "number") return { error: NO_CITY };
  const lat = Math.round(latitude * 100) / 100;
  const lon = Math.round(longitude * 100) / 100;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)
    return { error: NO_CITY };
  const key = `@${lat},${lon}`;
  const known = found.get(key);
  if (known) return { place: known };
  const timeZone = zoneAt(lat, lon);
  if (!timeZone) return { error: NO_CITY };
  let label: string | null = null;
  if (process.env.GOOGLE_MAPS_API_KEY) {
    if (!lookups.take(await caller()))
      return { error: "Too many searches. Try again in a minute." };
    label = await cityAt(lat, lon).catch(() => null);
  }
  try {
    const place = practicePlace({
      label: (label ?? LOCATION.unnamed).slice(0, 160),
      latitude: lat,
      longitude: lon,
      timeZone,
    });
    // Only a named place is kept for others: one named as your location is asked again.
    if (label) remember(key, place);
    return { place };
  } catch {
    return { error: NO_CITY };
  }
}

const refresh = () => {
  revalidatePath(site.practices, "layout");
  revalidatePath(site.dashboard, "layout");
};

/** Keeps a city with the signed-in person's account, in place of the one before. */
export async function keepCity(input: unknown): Promise<string | null> {
  let place: PracticePlace;
  try {
    place = practicePlace(input);
  } catch {
    return "Not saved.";
  }
  if (!(await getViewer())) return "Sign in to keep a city.";
  const db = await authClient();
  const { error } = await db.rpc("set_practice_place", {
    p_label: place.label,
    p_latitude: place.latitude,
    p_longitude: place.longitude,
    p_time_zone: place.timeZone,
  });
  if (error) {
    console.error("practices:", error);
    return "Not saved.";
  }
  refresh();
  return null;
}

/** Keeps the afternoon at the midpoint, or not, with the signed-in person's account. */
export async function keepMidpoint(on: unknown): Promise<string | null> {
  if (typeof on !== "boolean") return "Not saved.";
  if (!(await getViewer())) return "Sign in first.";
  const db = await authClient();
  const { error } = await db.rpc("set_preference", { p_key: MIDPOINT_PREFERENCE, p_value: on });
  if (error) {
    console.error("practices:", error);
    return "Not saved.";
  }
  refresh();
  return null;
}

/** Forgets the signed-in person's city. */
export async function forgetCity(): Promise<string | null> {
  if (!(await getViewer())) return "Sign in first.";
  const db = await authClient();
  const { error } = await db.rpc("remove_practice_place");
  if (error) {
    console.error("practices:", error);
    return "Not removed.";
  }
  refresh();
  return null;
}

/** The two switches the prayers' card on Practices turns: the prayers' own, and the pause of all. */
const PRAYER_SWITCHES: readonly string[] = [MASTER_PREFERENCE, PRAYER_EMAIL];

/**
 * Turns the prayers' emails, or every notification, on or off with the signed-in person's
 * account, as the dashboard's notification settings do, so either shows the other's change.
 */
export async function keepPrayerSwitch(key: unknown, on: unknown): Promise<string | null> {
  if (typeof key !== "string" || !PRAYER_SWITCHES.includes(key) || typeof on !== "boolean")
    return "Not saved.";
  if (!(await getViewer())) return "Sign in first.";
  const db = await authClient();
  const { error } = await db.rpc("set_preference", { p_key: key, p_value: on });
  if (error) {
    console.error("practices:", error);
    return "Not saved.";
  }
  refresh();
  return null;
}
