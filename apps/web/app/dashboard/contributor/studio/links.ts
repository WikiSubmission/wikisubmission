import { toolById } from "../../../../lib/dashboard/tools";
import { isState, media, type State } from "./studio";

const { href } = toolById("studio");

export const studioHome = href;
export const filePage = (id: string) => `${href}/${id}`;
/** Several files set at once. */
export const setPage = (ids: readonly string[]) => `${href}/set?files=${ids.join(",")}`;

/** What the home shows, kept in its address so a file's page goes back to it as it was. */
export interface Filters {
  q: string;
  /** A medium, or `archives` for what is from them, whatever its medium. */
  medium: string;
  /** One group alone, a page at a time. */
  state: State | null;
  page: number;
}

export function filtersOf(params: Record<string, string | string[] | undefined>): Filters {
  const one = (key: string) => (typeof params[key] === "string" ? params[key] : "");
  const medium = one("medium");
  const state = one("state");
  return {
    q: one("q").trim().slice(0, 100),
    medium: medium === "archives" || Object.hasOwn(media, medium) ? medium : "",
    state: isState(state) ? state : null,
    page: Math.max(1, Math.floor(Number(one("page"))) || 1),
  };
}

export function homeHref(f: Partial<Filters>) {
  const next = new URLSearchParams();
  if (f.q) next.set("q", f.q);
  if (f.medium) next.set("medium", f.medium);
  if (f.state) next.set("state", f.state);
  if (f.page && f.page > 1) next.set("page", String(f.page));
  return next.size ? `${href}?${next}` : href;
}
