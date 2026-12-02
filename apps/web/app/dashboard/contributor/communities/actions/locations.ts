"use server";

// A community's locations on the dashboard: the addresses Google suggests for a field, a location
// added, a field of one set, linked and unlinked, and one removed.

import { isUuid } from "@ws/db";
import { NOT_SAVED_SHORT } from "../../../../../content/errors";
import { authClient, requireViewer } from "../../../../../lib/auth/server";
import { geocode, PLACE_MARK, suggestPlaces } from "../../../../../lib/geocode";
import { requireTool } from "../../../_frame/access";
import { instagramHandle, LOCATION_FIELDS, LOCATION_WAYS, websiteKept } from "../fields";
import { locationHref } from "../links";
import { refresh, refused, resolved, said } from "./common";

/** Whether this server can look addresses up: it holds the Maps key. */
export async function addressLookup(): Promise<boolean> {
  await requireTool("physical");
  return Boolean(process.env.GOOGLE_MAPS_API_KEY);
}

/**
 * The places Google suggests for what is being typed, for an address field's list: Places
 * Autocomplete's, and where it has none (a key allowed only the Geocoding API), the one place
 * Geocoding resolves the words to, by its formatted address. Each is carried by its place id, which
 * the save resolves again to its coordinates.
 */
export async function suggestAddresses(
  query: unknown,
): Promise<Array<{ value: string; label: string }>> {
  await requireTool("physical");
  if (typeof query !== "string") return [];
  const found = await suggestPlaces(query).catch(() => []);
  if (found.length)
    return found.map((s) => ({ value: `${PLACE_MARK}${s.placeId}`, label: s.description }));
  if (query.trim().length < 6) return [];
  const g = await geocode(query, { resolveTimeZone: false }).catch(() => null);
  return g ? [{ value: `${PLACE_MARK}${g.placeId}`, label: g.address }] : [];
}

/**
 * A new location from the address Google resolved for the suggestion chosen, with its place id
 * and coordinates, linked to the community, answering with its page's address.
 */
export async function addLocation(
  community: unknown,
  value: unknown,
): Promise<{ href: string } | { error: string }> {
  await requireTool("physical");
  if (typeof community !== "string") return { error: "No such community." };
  if (typeof value !== "string" || !value.trim()) return { error: "An address." };
  const at = await resolved(value);
  if ("error" in at) return at;
  const db = await authClient();
  const { data, error } = await db.rpc("save_location", {
    p_community: community,
    // No label: an older app build titles a place by its address where its name is empty.
    p_patch: { ...at.place, name: "" },
  });
  if (error) return { error: said(error) };
  refresh();
  return { href: locationHref(community, data) };
}

/** One field of a location; a new address is the suggestion chosen, resolved and placed. */
export async function setLocation(
  id: unknown,
  key: unknown,
  value: unknown,
): Promise<string | null> {
  await requireTool("physical");
  if (!isUuid(id) || typeof key !== "string" || typeof value !== "string") return NOT_SAVED_SHORT;
  const kept =
    key === "instagram" ? instagramHandle(value) : key === "website" ? websiteKept(value) : value;
  const wrong = refused([...LOCATION_FIELDS, ...LOCATION_WAYS], key, kept);
  if (wrong) return wrong;
  const at = key === "address" ? await resolved(kept) : null;
  if (at && "error" in at) return at.error;
  const patch = at ? at.place : { [key]: kept };
  const db = await authClient();
  const { error } = await db.rpc("save_location", { p_id: id, p_community: "", p_patch: patch });
  if (error) return said(error);
  refresh();
  return null;
}

export async function linkLocation(community: unknown, value: unknown): Promise<string | null> {
  await requireTool("physical");
  const location = value;
  if (typeof community !== "string" || !isUuid(location)) return "Choose a location.";
  const db = await authClient();
  const { error } = await db.rpc("link_location", { p_community: community, p_location: location });
  if (error) return said(error);
  refresh();
  return null;
}

export async function unlinkLocation(
  community: unknown,
  location: unknown,
): Promise<string | null> {
  await requireTool("physical");
  if (typeof community !== "string" || !isUuid(location)) return "No such location.";
  const db = await authClient();
  const { error } = await db.rpc("unlink_location", {
    p_community: community,
    p_location: location,
  });
  if (error) return said(error);
  refresh();
  return null;
}

export async function removeLocation(id: unknown): Promise<string | null> {
  // Removing altogether is a developer's alone, as the database also holds.
  await requireViewer("developer");
  if (!isUuid(id)) return "No such location.";
  const db = await authClient();
  const { error } = await db.rpc("remove_location", { p_id: id });
  if (error) return said(error);
  refresh();
  return null;
}
