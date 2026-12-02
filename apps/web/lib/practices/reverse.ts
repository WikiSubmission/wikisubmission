import "server-only";

interface Component {
  long_name: string;
  short_name: string;
  types: string[];
}

/**
 * A point's city as the app names a located one (`Locator.label`): the city and its state or
 * region, "Thousand Oaks, CA", or the region alone where no city is named, from Google's
 * Geocoding API on the server with the key that never reaches the browser. Null where nothing is
 * named or there is no key; a refused key or a spent quota throws.
 */
export async function cityAt(latitude: number, longitude: number): Promise<string | null> {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key) return null;
  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("latlng", `${latitude},${longitude}`);
  url.searchParams.set("result_type", "locality|postal_town|administrative_area_level_1");
  url.searchParams.set("key", key);
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`reverse geocode: ${res.status}`);
  const body = (await res.json()) as {
    status: string;
    results?: Array<{ address_components: Component[] }>;
  };
  if (body.status === "ZERO_RESULTS") return null;
  if (body.status !== "OK") throw new Error(`reverse geocode: ${body.status}`);
  const parts = (body.results ?? []).flatMap((r) => r.address_components);
  const named = (type: string, short = false) => {
    const c = parts.find((p) => p.types.includes(type));
    return c ? (short ? c.short_name : c.long_name) : "";
  };
  const city = named("locality") || named("postal_town");
  const region = named("administrative_area_level_1", true);
  const words = [...new Set([city, region].filter(Boolean))];
  return words.length ? words.join(", ") : null;
}
