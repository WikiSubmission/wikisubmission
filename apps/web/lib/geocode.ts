import "server-only";

/** What Google says of a place: the parts a community row or a reader's city keeps. */
export interface Geocoded {
  address: string;
  locality: string;
  region: string;
  /** ISO 3166 alpha-2, upper case. */
  country: string;
  latitude: number;
  longitude: number;
  placeId: string;
  timeZone: string;
  /**
   * Google placed it no finer than an area (a city, a postal code, a neighborhood), not a street
   * address or a venue (`EXACT`), so it names where a place is but not its door.
   */
  approximate: boolean;
}

/** The kinds of result Google answers with that are a door: an address, a building, a venue. */
const EXACT = ["street_address", "premise", "subpremise", "establishment", "point_of_interest"];

interface Component {
  long_name: string;
  short_name: string;
  types: string[];
}

const part = (parts: Component[], type: string, short = false) => {
  const c = parts.find((p) => p.types.includes(type));
  return c ? (short ? c.short_name : c.long_name) : "";
};

/** A place as the suggestions name it: the words shown, and the place id that pins it. */
export interface Suggestion {
  placeId: string;
  description: string;
}

/**
 * Places that match what is being typed, from Google's Places Autocomplete API, for the
 * suggestions beneath an address field. Empty without a key or for fewer than three letters.
 */
export async function suggestPlaces(
  query: string,
  { citiesOnly = false }: { citiesOnly?: boolean } = {},
): Promise<Suggestion[]> {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  const q = query.trim();
  if (!key || q.length < 3) return [];
  const url = new URL("https://maps.googleapis.com/maps/api/place/autocomplete/json");
  url.searchParams.set("input", q);
  if (citiesOnly) url.searchParams.set("types", "(cities)");
  url.searchParams.set("key", key);
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!res.ok) return [];
  const body = (await res.json()) as {
    predictions?: Array<{ place_id: string; description: string }>;
  };
  return (body.predictions ?? []).slice(0, 6).map((p) => ({
    placeId: p.place_id,
    description: p.description,
  }));
}

/** A suggestion chosen, carried in a field's value: the id after a mark, so words stay words. */
export const PLACE_MARK = "pid:";
export const asPlaceId = (value: string): string | null =>
  value.startsWith(PLACE_MARK) ? value.slice(PLACE_MARK.length) : null;

/**
 * One place from what was typed, or from a suggestion's place id, through Google's Geocoding
 * API and then its Time Zone API (unless `resolveTimeZone` is off, for a caller that finds the
 * zone on its own), on the server with the key that never reaches the browser.
 * Null when nothing matched, or when there is no key.
 */
export async function geocode(
  query: string,
  { resolveTimeZone = true }: { resolveTimeZone?: boolean } = {},
): Promise<Geocoded | null> {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  const q = query.trim();
  if (!key || !q) return null;
  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  const placeId = asPlaceId(q);
  if (placeId) url.searchParams.set("place_id", placeId);
  else url.searchParams.set("address", q);
  url.searchParams.set("key", key);
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`geocode: ${res.status}`);
  const body = (await res.json()) as {
    status: string;
    results: Array<{
      formatted_address: string;
      place_id: string;
      types?: string[];
      address_components: Component[];
      geometry: { location: { lat: number; lng: number } };
    }>;
  };
  // No match is null; any other status (a refused key, the quota spent) is a failure.
  if (body.status === "ZERO_RESULTS") return null;
  if (body.status !== "OK") throw new Error(`geocode: ${body.status}`);
  const hit = body.results?.[0];
  if (!hit) return null;
  const parts = hit.address_components;
  const { lat, lng } = hit.geometry.location;
  const tz = new URL("https://maps.googleapis.com/maps/api/timezone/json");
  tz.searchParams.set("location", `${lat},${lng}`);
  tz.searchParams.set("timestamp", String(Math.floor(Date.now() / 1000)));
  tz.searchParams.set("key", key);
  const zone = resolveTimeZone
    ? await fetch(tz, { cache: "no-store", signal: AbortSignal.timeout(8000) })
        .then((r) => (r.ok ? (r.json() as Promise<{ timeZoneId?: string }>) : null))
        .catch(() => null)
    : null;
  return {
    address: hit.formatted_address,
    locality: part(parts, "locality") || part(parts, "postal_town") || part(parts, "sublocality"),
    region: part(parts, "administrative_area_level_1"),
    country: part(parts, "country", true).toUpperCase(),
    latitude: lat,
    longitude: lng,
    placeId: hit.place_id,
    timeZone: zone?.timeZoneId ?? "",
    approximate: !(hit.types ?? []).some((t) => EXACT.includes(t)),
  };
}
