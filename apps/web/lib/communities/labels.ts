import type { Contact, PublicCommunity } from "./index";

/** A contact the public page can show: one with at least one way to reach them. */
export const reachable = (t: Contact) => Boolean(t.phone || t.email || t.instagram || t.discord);

/**
 * The other ids a community's address answers to: the ids it had before a change and any added
 * (`communities.aliases`). None from a database the column has not reached, which `pnpm dev:prod`
 * reads between a commit and its migration.
 */
export const aliasesOf = (c: { aliases?: readonly string[] | null }): readonly string[] =>
  c.aliases ?? [];

/**
 * What a community is called: its own name, which may name two cities ("Provo / Orem") or a
 * region ("Virginia") where its place's locality would name one; the locality stands in only for a
 * community with no name. The flag says the country.
 */
export const cityOf = (c: Pick<PublicCommunity, "name" | "locality">) => c.name || c.locality;

/**
 * Where a community is, as its own page says it beneath its name: the place's locality where the
 * name is not it, then the region, so "Virginia" reads Fairfax, Virginia. A locality or region that
 * only repeats the name or the part before it is left out (Los Angeles, California; Istanbul alone).
 */
export const placeOf = (c: Pick<PublicCommunity, "name" | "locality" | "region">) => {
  const same = (a: string, b: string) =>
    a.localeCompare(b, undefined, { sensitivity: "base" }) === 0;
  const parts: string[] = [];
  const add = (part: string | null | undefined) => {
    if (part && !same(part, parts.at(-1) ?? "")) parts.push(part);
  };
  if (c.locality && !same(c.locality, c.name)) add(c.locality);
  if (c.region && (parts.length > 0 || !same(c.region, c.name))) add(c.region);
  return parts.join(", ");
};

/**
 * The state or region beneath the city, or nothing where it only names the city again, as a
 * province that is the city does (Istanbul, Dubai), whatever its accents.
 */
export const stateOf = (c: Pick<PublicCommunity, "name" | "locality" | "region">) =>
  c.region && c.region.localeCompare(cityOf(c), undefined, { sensitivity: "base" }) !== 0
    ? c.region
    : "";

export const PLATFORM: Record<string, string> = {
  discord: "Discord",
  whatsapp: "WhatsApp",
  facebook: "Facebook",
  reddit: "Reddit",
};

/** A group's row on the groups' page, by id: where a search for it opens. */
export const groupAnchor = (id: string) => `group-${id}`;
