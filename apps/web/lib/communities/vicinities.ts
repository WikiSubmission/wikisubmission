import type { PublicCommunity, Vicinity } from "./index";
import { cityOf, stateOf } from "./labels.ts";
import { regionCode } from "./regions.ts";
import { listed } from "./time.ts";

/**
 * A vicinity's id, as the database holds it: two words or more joined by hyphens. A community's
 * may look the same, and the two share one address, `/communities/<id>`, so which it is comes
 * from the rows (`publishedVicinity`); the database lets no id be both.
 */
export const VICINITY_ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)+$/;

export const vicinityHref = (id: string) => `/communities/${id}`;

/** A place as a list shows it: a community by itself, or a vicinity with the ones it holds. */
export type ListedPlace<C = PublicCommunity, V = Vicinity> =
  { kind: "community"; community: C } | { kind: "vicinity"; vicinity: V; members: C[] };

/**
 * The communities as a list shows them, in the order given: those that name one vicinity stand
 * together as one entry where the first of them stood, so Toronto and Vaughan are met as Greater
 * Toronto. One community alone in its vicinity is still met by the vicinity's name (San Jose as
 * the San Francisco Bay Area), since the name says the place is for the whole of it. A vicinity
 * no row names changes nothing: that community stands by itself.
 */
export function listedPlaces<C extends { vicinity: string | null }, V extends { id: string }>(
  rows: readonly C[],
  vicinities: readonly V[],
): ListedPlace<C, V>[] {
  const out: ListedPlace<C, V>[] = [];
  const seen = new Set<string>();
  for (const c of rows) {
    const vicinity = c.vicinity ? vicinities.find((v) => v.id === c.vicinity) : undefined;
    const members = vicinity ? rows.filter((r) => r.vicinity === vicinity.id) : [];
    if (!vicinity) {
      out.push({ kind: "community", community: c });
    } else if (!seen.has(vicinity.id)) {
      seen.add(vicinity.id);
      out.push({ kind: "vicinity", vicinity, members });
    }
  }
  return out;
}

/** A new listing brings its whole vicinity forward, without taking a second spot in the row. */
export function recentlyListed(rows: readonly PublicCommunity[], vicinities: readonly Vicinity[]) {
  const newest = [...rows].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || a.id.localeCompare(b.id),
  );
  return listedPlaces(newest, vicinities).slice(0, 8);
}

/**
 * The published communities of a vicinity as its own page lists them, or none where it holds
 * fewer than two: one place alone is opened itself, so a page of one tile is never made.
 */
export function vicinityMembers(id: string, all: readonly PublicCommunity[]): PublicCommunity[] {
  const members = all.filter((c) => c.vicinity === id);
  return members.length < 2 ? [] : members;
}

const MAX_ID = 40;
const fold = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/**
 * A vicinity's id, minted once from its name and never changed: its words joined by hyphens
 * (Greater Toronto is greater-toronto), folded to ASCII lowercase. A name of one word takes
 * "area" after it (cascadia-area), since a hyphen is what a shipped build of the app knows a
 * vicinity by. One that is taken takes the next free number.
 */
export function vicinityId(title: string, taken: Iterable<string> = []): string {
  const words = fold(title)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  if (words[0] && !/^[a-z]/.test(words[0])) words.unshift("near");
  if (words.length < 2) words.push("area");
  let stem = words.join("-").slice(0, MAX_ID).replace(/-+$/, "");
  if (!VICINITY_ID.test(stem)) stem = "near-area";
  const used = new Set(taken);
  if (!used.has(stem)) return stem;
  for (let n = 2; ; n++) {
    const id = `${stem.slice(0, MAX_ID - String(n).length - 1).replace(/-+$/, "")}-${n}`;
    if (!used.has(id)) return id;
  }
}

/** A place's state as a line says it after its city: its postal code, else its name in full. */
const stateShort = (c: Pick<PublicCommunity, "name" | "locality" | "region" | "country">) =>
  regionCode(c.country, c.region) || stateOf(c);

/**
 * Where a vicinity's places are, in one line beneath its name: the cities and the state they share
 * by its code ("Salt Lake City, UT", "Los Angeles and Orange County, CA"), and across states each
 * city with its own ("Toronto, ON and Buffalo, NY").
 */
export function vicinityWhere(
  members: ReadonlyArray<Pick<PublicCommunity, "name" | "locality" | "region" | "country">>,
): string {
  const states = [...new Set(members.map(stateShort))];
  if (states.length > 1)
    return listed(
      members.map((c) => (stateShort(c) ? `${cityOf(c)}, ${stateShort(c)}` : cityOf(c))),
    );
  const cities = listed(members.map(cityOf));
  return states[0] ? `${cities}, ${states[0]}` : cities;
}
