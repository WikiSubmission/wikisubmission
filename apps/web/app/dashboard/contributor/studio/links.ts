import { isUuid } from "@ws/db";
import { toolById } from "../../../../lib/dashboard/tools";
import { isShelf, isState, type Shelf, type State, shelves } from "../../../../lib/studio";

const { href } = toolById("studio");

export const studioHome = href;
export const filePage = (id: string) => `${href}/${id}`;
/** What leads Studio's front and in what order, with what is looked for to add to it. */
export const featuredPage = (q = "") =>
  `${href}/featured${q ? `?${new URLSearchParams({ q })}` : ""}`;
/** Several files set at once. */
export const setPage = (ids: readonly string[]) => `${href}/set?files=${ids.join(",")}`;

/** What the home shows, kept in its address so a file's page goes back to it as it was. */
export interface Filters {
  q: string;
  /** One shelf alone, a page at a time. */
  shelf: Shelf | null;
  /** One collection alone, by its id. */
  album: string | null;
  /** Where the files stand; without one, all of them. */
  state: State | null;
  page: number;
}

export function filtersOf(params: Record<string, string | string[] | undefined>): Filters {
  const one = (key: string) => (typeof params[key] === "string" ? params[key] : "");
  const shelf = one("shelf");
  const state = one("state");
  const album = one("collection");
  return {
    q: one("q").trim().slice(0, 100),
    shelf: isShelf(shelf) ? shelf : null,
    album: isUuid(album) ? album : null,
    state: isState(state) ? state : null,
    page: Math.max(1, Math.floor(Number(one("page"))) || 1),
  };
}

export function homeHref(f: Partial<Filters>) {
  const next = new URLSearchParams();
  if (f.q) next.set("q", f.q);
  if (f.shelf) next.set("shelf", f.shelf);
  if (f.album) next.set("collection", f.album);
  if (f.state) next.set("state", f.state);
  if (f.page && f.page > 1) next.set("page", String(f.page));
  return next.size ? `${href}?${next}` : href;
}
/** A collection's page, showing where its files stand as the page before it did. */
export const collectionPage = (id: string, state: State | null = null) =>
  homeHref({ album: id, state });
/** The way down to a collection's files: its category, then itself. */
export const wayTo = (c: { id: string; title: string; shelf: Shelf } | undefined) =>
  c
    ? [
        { label: shelves[c.shelf], href: homeHref({ shelf: c.shelf }) },
        { label: c.title, href: collectionPage(c.id) },
      ]
    : [];
