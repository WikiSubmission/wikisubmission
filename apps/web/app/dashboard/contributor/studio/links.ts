import { isUuid } from "@ws/db";
import { toolById } from "../../../../lib/dashboard/tools";
import { isShelf, isState, type Shelf, type State } from "../../../../lib/studio";

const { href } = toolById("studio");

export const studioHome = href;
export const filePage = (id: string) => `${href}/${id}`;
/** Several files set at once. */
export const setPage = (ids: readonly string[]) => `${href}/set?files=${ids.join(",")}`;

/** What the home shows, kept in its address so a file's page goes back to it as it was. */
export interface Filters {
  q: string;
  /** One shelf alone, a page at a time. */
  shelf: Shelf | null;
  /** One album alone, by its id. */
  album: string | null;
  /** Where the files stand; without one, all but what is put away. */
  state: State | null;
  page: number;
}

export function filtersOf(params: Record<string, string | string[] | undefined>): Filters {
  const one = (key: string) => (typeof params[key] === "string" ? params[key] : "");
  const shelf = one("shelf");
  const state = one("state");
  const album = one("album");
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
  if (f.album) next.set("album", f.album);
  if (f.state) next.set("state", f.state);
  if (f.page && f.page > 1) next.set("page", String(f.page));
  return next.size ? `${href}?${next}` : href;
}
