/**
 * The two ways to open a place in maps, from what a community row keeps: Apple Maps from the
 * coordinates with the name as the pin's label, Google Maps from the place id where there is one,
 * else the coordinates. No key is needed to open either; the key geocodes, once, at entry.
 */
export interface Place {
  name: string;
  latitude: number | null;
  longitude: number | null;
  placeId?: string | null | undefined;
}

const at = (p: Place) => `${p.latitude},${p.longitude}`;

const hasPlace = (p: Place): boolean => p.latitude !== null && p.longitude !== null;

export function appleMapsUrl(p: Place): string | null {
  if (!hasPlace(p)) return null;
  const u = new URL("https://maps.apple.com/");
  u.searchParams.set("ll", at(p));
  u.searchParams.set("q", p.name);
  return u.toString();
}

export function googleMapsUrl(p: Place): string | null {
  if (!hasPlace(p)) return null;
  const u = new URL("https://www.google.com/maps/search/");
  u.searchParams.set("api", "1");
  u.searchParams.set("query", at(p));
  if (p.placeId) u.searchParams.set("query_place_id", p.placeId);
  return u.toString();
}
