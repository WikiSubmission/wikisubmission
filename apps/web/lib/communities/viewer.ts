import "server-only";

import { headers } from "next/headers";
import { authClient, getViewer } from "../auth/server";
import { accountCity } from "../practices/city";
import type { Here } from "./near";

/**
 * Who is looking at the communities, as the app knows them on the phone: the account, the
 * community they chose, whether they gave Submitter (a community is a Submitter's), and the city
 * they keep for their practices. Null for a stranger, whose city is this browser's alone
 * (`useHere`).
 */
export interface CommunityViewer {
  id: string;
  community: string | null;
  submitter: boolean;
  here: Here | null;
}

export async function communityViewer(): Promise<CommunityViewer | null> {
  const viewer = await getViewer();
  if (!viewer) return null;
  const db = await authClient();
  const [{ data }, city] = await Promise.all([
    db.from("profiles").select("religion").eq("id", viewer.id).maybeSingle(),
    accountCity(viewer),
  ]);
  return {
    id: viewer.id,
    community: viewer.community,
    submitter: data?.religion === "submitter",
    here: city ? { latitude: city.latitude, longitude: city.longitude } : null,
  };
}

/**
 * About where a request comes from, as the edge reads the address (Cloudflare's visitor location
 * headers, where the zone adds them): a city's point, for ordering the communities for a stranger
 * with no city kept. Read for this response only, never stored. Null where the edge says nothing.
 */
export async function requestHere(): Promise<Here | null> {
  const h = await headers();
  const latitude = Number(h.get("cf-iplatitude"));
  const longitude = Number(h.get("cf-iplongitude"));
  if (!h.get("cf-iplatitude") || !h.get("cf-iplongitude")) return null;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

/**
 * The country a request comes from, as the phone's region stands in the app: the edge's own
 * reading of the address where Cloudflare names one, else the region of the browser's first
 * language ("en-US"); empty where neither says.
 */
export async function requestCountry(): Promise<string> {
  const h = await headers();
  const edge = h.get("cf-ipcountry")?.toUpperCase() ?? "";
  // XX is no country known, T1 the Tor network.
  if (/^[A-Z]{2}$/.test(edge) && edge !== "XX" && edge !== "T1") return edge;
  const first = h.get("accept-language")?.split(",")[0]?.trim() ?? "";
  return first.match(/^[a-z]{2,3}[-_]([a-z]{2})\b/i)?.[1]?.toUpperCase() ?? "";
}
