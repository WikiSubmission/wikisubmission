/**
 * How near the communities stand to a person, as the app orders them (`Community.byNearness`,
 * `Community.near` and Explore's `homeArea`): the areas their own first, then by the nearest
 * community to the kept city, then the area holding their country, then the areas' own order; and
 * within an area, those within a drive marked and leading, then those in the reader's own country
 * by distance (from Los Angeles, the Bay Area before Tucson), then the rest in the order a keeper
 * set (from Salt Lake, Greater Toronto still leads Canada). Pure, so the
 * index, the home page and the chooser order alike and a node test holds it.
 */

/** A point on the globe, as a kept city or a community's coordinates give it. */
export interface Here {
  latitude: number;
  longitude: number;
}

/** What nearness reads of a community. */
export interface Placed {
  id: string;
  area: string;
  country: string;
  latitude: number | null;
  longitude: number | null;
}

/** A drive away: the app's 200 km. */
export const NEAR_KM = 200;

/** The mean radius of the earth, in kilometers. */
const EARTH_KM = 6371.0088;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** The great-circle distance between two points, in kilometers. */
export function kmBetween(a: Here, b: Here): number {
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** How far a community stands from `here`; infinitely far where either is unknown. */
export function distance(c: Placed, here: Here | null | undefined): number {
  if (!here || c.latitude === null || c.longitude === null) return Number.POSITIVE_INFINITY;
  return kmBetween(here, { latitude: c.latitude, longitude: c.longitude });
}

/** The communities within `km` of `here`, by id, nearest first. */
export function nearIds(
  all: readonly Placed[],
  here: Here | null | undefined,
  km = NEAR_KM,
): string[] {
  if (!here) return [];
  return all
    .map((c) => ({ id: c.id, d: distance(c, here) }))
    .filter(({ d }) => d <= km)
    .sort((a, b) => a.d - b.d)
    .map(({ id }) => id);
}

/**
 * Those within `km` of `here` first, nearest first; then those in the reader's `country`, nearest
 * first, so in their own country the next nearest follows; then the rest in the order given, as a
 * keeper set it, since another country's order is theirs to choose. Without `here`, the order given.
 */
export function nearFirst<T extends Placed>(
  rows: readonly T[],
  here: Here | null | undefined,
  { km = NEAR_KM, country }: { km?: number; country?: string | null | undefined } = {},
): T[] {
  if (!here) return [...rows];
  const tier = (r: T, d: number) => (d <= km ? 0 : sameCountry(r.country, country) ? 1 : 2);
  // A stable sort: within the last tier, and rows equally far, the order given holds.
  return rows
    .map((r, i) => {
      const d = distance(r, here);
      return { r, i, d, t: tier(r, d) };
    })
    .sort((a, b) => {
      if (a.t !== b.t) return a.t - b.t;
      if (a.t < 2 && a.d !== b.d) return a.d < b.d ? -1 : 1;
      return a.i - b.i;
    })
    .map(({ r }) => r);
}

/**
 * The others to name at the foot of a community's page, or of a vicinity's, whose places are all
 * given (`of`) and none named again: those within `km` of any of them, then the rest of their
 * country, each nearest first, at most `max`. A place is worth naming in its own country even past
 * a drive; another country's past a drive is not.
 */
export function alsoNear<T extends Placed>(
  of: readonly Placed[],
  all: readonly T[],
  { km = NEAR_KM, max = 8 }: { km?: number; max?: number } = {},
): T[] {
  const own = new Set(of.map((c) => c.id));
  return all
    .filter((c) => !own.has(c.id))
    .map((c) => ({
      c,
      d: Math.min(
        ...of.map(({ latitude, longitude }) =>
          latitude === null || longitude === null
            ? Number.POSITIVE_INFINITY
            : distance(c, { latitude, longitude }),
        ),
      ),
    }))
    .filter(
      ({ c, d }) =>
        d <= km || (Number.isFinite(d) && of.some((o) => sameCountry(c.country, o.country))),
    )
    .sort((a, b) => Number(a.d > km) - Number(b.d > km) || a.d - b.d)
    .slice(0, max)
    .map(({ c }) => c);
}

/**
 * The reader's own community, the one on their profile, first, then the rest in the order given:
 * their place leads its row wherever nearness would set it. Nothing moves without one.
 */
export function ownFirst<T extends { id: string }>(
  rows: readonly T[],
  own: string | null | undefined,
): T[] {
  if (!own) return [...rows];
  return [...rows.filter((r) => r.id === own), ...rows.filter((r) => r.id !== own)];
}

/** One area of the world and its communities, in the order a page lists them. */
export interface AreaGroup<T> {
  area: string;
  rows: T[];
}

/** Who is looking: their kept city, their community and their country, where known. */
export interface Viewpoint {
  here?: Here | null | undefined;
  own?: string | null | undefined;
  country?: string | null | undefined;
}

const sameCountry = (a: string, b: string | null | undefined) =>
  !!b && a.toUpperCase() === b.toUpperCase();

/**
 * The areas ordered for the person, the app's `byNearness`: the area holding their community,
 * then by how near its nearest community stands to their city, then the area holding a community
 * in their country, then the order given. Each area's communities are left as given; a page sets
 * its own order within one, and each group keeps whatever else it carries (a title, a tone).
 */
export function byNearness<G extends AreaGroup<Placed>>(
  groups: readonly G[],
  { here, own, country }: Viewpoint,
): G[] {
  const rank = (g: G, index: number) => [
    own && g.rows.some((c) => c.id === own) ? 0 : 1,
    Math.min(Number.POSITIVE_INFINITY, ...g.rows.map((c) => distance(c, here))),
    g.rows.some((c) => sameCountry(c.country, country)) ? 0 : 1,
    index,
  ];
  return groups
    .map((g, i) => ({ g, rank: rank(g, i) }))
    .sort((a, b) => {
      for (let k = 0; k < a.rank.length; k++) {
        const x = a.rank[k] ?? 0;
        const y = b.rank[k] ?? 0;
        if (x !== y) return x < y ? -1 : 1;
      }
      return 0;
    })
    .map(({ g }) => g);
}

/**
 * The person's own area, by id, as Explore finds it: the one holding their community, else the
 * one with the community nearest their city, so the area that leads is the one that opens. Only
 * where no city places them, the one whose countries hold their country (where it lists a
 * community), else the one listing a community in their country; null where nothing does.
 */
export function homeArea<T extends Placed>(
  groups: readonly AreaGroup<T>[],
  areas: ReadonlyArray<{ id: string; countries: readonly string[] }>,
  { here, own, country }: Viewpoint,
): string | null {
  const mine = own ? groups.find((g) => g.rows.some((c) => c.id === own)) : undefined;
  if (mine) return mine.area;
  const nearest = byNearness(groups, { here })[0];
  if (nearest?.rows.some((c) => Number.isFinite(distance(c, here)))) return nearest.area;
  if (!country) return null;
  const held = new Set(groups.map((g) => g.area));
  const named = areas.find((a) => a.countries.some((c) => sameCountry(c, country)));
  if (named && held.has(named.id)) return named.id;
  return groups.find((g) => g.rows.some((c) => sameCountry(c.country, country)))?.area ?? null;
}

/**
 * The person's country, as the app takes it from the phone's region: the request's own (`known`,
 * where the edge or the browser's language names one); only where neither says, the country of
 * the nearest community within a drive of their city. A guess from a community put a city near a
 * border in the wrong country, so it is the last resort, never the first.
 */
export function countryNear(
  all: readonly Placed[],
  here: Here | null | undefined,
  known: string | null | undefined,
): string | null {
  if (known) return known;
  const id = nearIds(all, here)[0];
  return all.find((c) => c.id === id)?.country || null;
}

/** The home page starts close to the reader, then gives other areas a turn before repeating one. */
export function homePlaces<T extends Placed>(
  groups: readonly AreaGroup<T>[],
  areas: ReadonlyArray<{ id: string; countries: readonly string[] }>,
  viewpoint: Viewpoint,
): T[] {
  const home = homeArea(groups, areas, viewpoint);
  const ordered = byNearness(groups, viewpoint).sort(
    (a, b) => Number(b.area === home) - Number(a.area === home),
  );
  const rows = ordered.map((g) =>
    ownFirst(nearFirst(g.rows, viewpoint.here, { country: viewpoint.country }), viewpoint.own),
  );
  const places: T[] = [];
  const longest = Math.max(0, ...rows.map((row) => row.length));
  for (let i = 0; i < longest; i++) {
    for (const row of rows) {
      const place = row[i];
      if (place) places.push(place);
    }
  }
  return places;
}
