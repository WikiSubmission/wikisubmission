import { isBookmarkRef } from "../bookmarks/index.ts";

/**
 * History: what a person has read and searched, counted by the rules docs/Features/history.md
 * sets for the site and the app alike. Signed in, it lives in `reading_history` and
 * `search_history`, written through `record_reading` and `record_search`; a guest keeps it in this
 * browser in the same shape, and it goes up to the account on sign-in.
 */

export const READING_KINDS = ["chapter", "verse", "appendix", "introduction", "work"] as const;
export type ReadingKind = (typeof READING_KINDS)[number];

/** What a visit is of: a kind and a reference, as a bookmark's are, and the introduction. */
export interface ReadingTarget {
  kind: ReadingKind;
  ref: string;
}

/** A visit as the table keeps it, and as a guest's browser keeps it. */
export interface Visit extends ReadingTarget {
  id: string;
  started_at: string;
  last_at: string;
  seconds: number;
  progress: number | null;
  reached: string | null;
  /** Where it began, in the same terms: a sura's lowest verse seen, else the first place given. */
  began: string | null;
  listened: boolean;
}

/** A search as the table keeps it, and as a guest's browser keeps it. */
export interface SearchEntry {
  id: string;
  query: string;
  /** The scope searched, `quran`, a Library section, `communities`; empty for everything. */
  scope: string;
  searched_at: string;
  /** The result opened from it, the site's own path. */
  opened: string | null;
}

/**
 * Seconds on screen before a visit begins: only enough to leave out a page passed through or
 * opened by mistake, since history keeps every look; a verse's own sheet sooner still.
 */
export const THRESHOLD: Record<ReadingKind, number> = {
  chapter: 3,
  appendix: 3,
  introduction: 3,
  work: 3,
  verse: 2,
};
/** Seconds of active time a verse holds the middle of the screen before it is a visit of its own. */
export const DWELL = 10;
/** Past this long without a scroll, a tap or a key, the reader is away and time stops. */
export const IDLE_MS = 3 * 60_000;
/** Coming back within this long of a visit's last moment grows that visit. */
export const MERGE_MS = 30 * 60_000;
/** Seconds of active time between two sends of a growing visit. */
export const SEND_EVERY = 30;
/** The same words searched again within this long are the same search. */
export const SEARCH_SAME_MS = 2 * 60_000;
/** A visit this far through reads as finished. */
export const FINISHED = 0.95;
/** A search is kept from this many characters. */
export const SEARCH_MIN = 2;
/** The most a guest's browser keeps. */
export const GUEST_VISITS = 1000;
export const GUEST_SEARCHES = 300;

/** Where a guest's history and their pause are kept in this browser. */
export const HISTORY_KEY = "ws.history.guest";
export const PAUSED_KEY = "ws.history.paused";
/** The account's setting that pauses history. */
export const PAUSED_PREFERENCE = "history.paused";

const isKind = (k: unknown): k is ReadingKind =>
  typeof k === "string" && (READING_KINDS as readonly string[]).includes(k);

/** Whether a reference is one the table takes for its kind; the same rule as its check. */
export function isReadingRef(kind: ReadingKind, ref: string): boolean {
  return kind === "introduction" ? ref === "introduction" : isBookmarkRef(kind, ref);
}

const at = (iso: string) => Date.parse(iso);
const SCOPE = /^[a-z-]{0,40}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The latest first, as every list of them reads. */
export const latestVisits = (list: readonly Visit[]) =>
  [...list].sort((a, b) => at(b.last_at) - at(a.last_at));
export const latestSearches = (list: readonly SearchEntry[]) =>
  [...list].sort((a, b) => at(b.searched_at) - at(a.searched_at));

/** The visit a return to `target` at `now` grows: the latest of it within the merge window. */
export function continuing(
  visits: readonly Visit[],
  target: ReadingTarget,
  now: number,
): Visit | undefined {
  return latestVisits(visits).find(
    (v) => v.kind === target.kind && v.ref === target.ref && now - at(v.last_at) <= MERGE_MS,
  );
}

/**
 * A visit grown by what came since, as `record_reading` grows it: its last moment, active seconds
 * and progress only ever grow, `reached` follows the furthest progress, and once listened it stays.
 */
export function grow(was: Visit, next: Visit): Visit {
  const further = next.progress !== null && next.progress >= (was.progress ?? 0);
  return {
    ...was,
    last_at: at(next.last_at) > at(was.last_at) ? next.last_at : was.last_at,
    seconds: Math.max(was.seconds, next.seconds),
    progress:
      was.progress === null
        ? next.progress
        : next.progress === null
          ? was.progress
          : Math.max(was.progress, next.progress),
    reached: further ? (next.reached ?? was.reached) : (was.reached ?? next.reached),
    began: earlier(was.began, next.began),
    listened: was.listened || next.listened,
  };
}

/**
 * Where a visit began, of two: the lower of two verse numbers, as `record_reading` keeps it, else
 * the first given.
 */
export function earlier(was: string | null, next: string | null): string | null {
  if (was && next && /^\d{1,4}$/.test(was) && /^\d{1,4}$/.test(next))
    return String(Math.min(Number(was), Number(next)));
  return was ?? next;
}

/**
 * Whether a visit reads as finished: 0.95 of the way or past; a sura's only where it also began at
 * its opening (within its first verse or its first twentieth), since a stretch read near its end
 * reaches the last verse without the sura having been read. A sura with no beginning kept
 * (`began`) is not said to be finished.
 */
export function finished(v: Pick<Visit, "kind" | "progress" | "began">, verses?: number): boolean {
  if (v.progress === null || v.progress < FINISHED) return false;
  if (v.kind !== "chapter") return true;
  const from = v.began && /^\d{1,4}$/.test(v.began) ? Number(v.began) : null;
  if (from === null || !verses) return false;
  return from <= Math.max(1, Math.ceil(verses * 0.05));
}

/**
 * The verses a sura's visit read, as the reader writes a passage: "2:12-40", or "2:12" for one;
 * undefined where it says nothing of them.
 */
export function verseRange(chapter: number, began: string | null, reached: string | null) {
  const from = began && /^\d{1,4}$/.test(began) ? Number(began) : null;
  const to = reached && /^\d{1,4}$/.test(reached) ? Number(reached) : null;
  const first = from ?? to;
  const last = Math.max(from ?? 0, to ?? 0);
  if (first === null || last === 0) return undefined;
  return first === last ? `${chapter}:${first}` : `${chapter}:${first}-${last}`;
}

/** A visit put into the list, grown where it is there already, the latest first. */
export function keepVisit(list: readonly Visit[], v: Visit): Visit[] {
  const was = list.find((x) => x.id === v.id);
  return latestVisits([was ? grow(was, v) : v, ...list.filter((x) => x.id !== v.id)]);
}

/**
 * The visit a look at `target` at `now` makes, without time on screen (a verse landed on, copied,
 * kept, asked about, played): the one within the merge window, its last moment now, else a new
 * one under `id`.
 */
export function noteVisit(
  visits: readonly Visit[],
  target: ReadingTarget,
  now: number,
  id: string,
): Visit {
  const was = continuing(visits, target, now);
  const moment = new Date(now).toISOString();
  return was
    ? { ...was, last_at: moment }
    : {
        id,
        kind: target.kind,
        ref: target.ref,
        started_at: moment,
        last_at: moment,
        seconds: 0,
        progress: null,
        reached: null,
        began: null,
        listened: false,
      };
}

/** A search put into the list, its opened result kept, the latest first. */
export function keepSearch(list: readonly SearchEntry[], s: SearchEntry): SearchEntry[] {
  const was = list.find((x) => x.id === s.id);
  return latestSearches([
    was ? { ...was, opened: s.opened ?? was.opened } : s,
    ...list.filter((x) => x.id !== s.id),
  ]);
}

/** The search the same words make again within the window, in the same scope; else none. */
export function sameSearch(
  list: readonly SearchEntry[],
  query: string,
  scope: string,
  now: number,
): SearchEntry | undefined {
  const words = query.trim().toLowerCase();
  return latestSearches(list).find(
    (s) =>
      s.scope === scope &&
      s.query.toLowerCase() === words &&
      now - at(s.searched_at) <= SEARCH_SAME_MS,
  );
}

/** The groups a list falls in by when, the latest first, each named as the app names them. */
export function byWhen<T>(
  list: readonly T[],
  when: (x: T) => string,
  now = Date.now(),
): Array<{ title: string; items: T[] }> {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const day = 86_400_000;
  const start = today.getTime();
  const groups: Array<{ title: string; items: T[] }> = [];
  for (const item of list) {
    const t = at(when(item));
    const d = new Date(t);
    const title =
      t >= start
        ? "Today"
        : t >= start - day
          ? "Yesterday"
          : t >= start - 7 * day
            ? "Previous 7 Days"
            : t >= start - 30 * day
              ? "Previous 30 Days"
              : d.toLocaleDateString("en-US", {
                  month: "long",
                  ...(d.getFullYear() === today.getFullYear() ? {} : { year: "numeric" }),
                });
    const last = groups.at(-1);
    if (last?.title === title) last.items.push(item);
    else groups.push({ title, items: [item] });
  }
  return groups;
}

/**
 * How long a visit held the reader, in words: "12 min", "1 hr 5 min"; null under a minute, since a
 * glance is a look and not a stay, and a row of them saying so says nothing.
 */
export function spent(seconds: number): string | null {
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return null;
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
}

/** A guest's history as this browser kept it: anything malformed is left out, the rest capped. */
export function parseGuestHistory(raw: string | null): {
  visits: Visit[];
  searches: SearchEntry[];
} {
  const none = { visits: [], searches: [] };
  if (!raw) return none;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return none;
  }
  if (!data || typeof data !== "object") return none;
  const { visits, searches } = data as Record<string, unknown>;
  const kept: Visit[] = [];
  for (const item of Array.isArray(visits) ? visits : []) {
    if (!item || typeof item !== "object") continue;
    const v = item as Record<string, unknown>;
    if (typeof v.id !== "string" || !UUID.test(v.id)) continue;
    if (!isKind(v.kind) || typeof v.ref !== "string" || !isReadingRef(v.kind, v.ref)) continue;
    if (typeof v.started_at !== "string" || Number.isNaN(at(v.started_at))) continue;
    if (typeof v.last_at !== "string" || Number.isNaN(at(v.last_at))) continue;
    if (kept.some((k) => k.id === v.id)) continue;
    const progress = typeof v.progress === "number" ? Math.min(1, Math.max(0, v.progress)) : null;
    kept.push({
      id: v.id,
      kind: v.kind,
      ref: v.ref,
      started_at: v.started_at,
      last_at: v.last_at,
      seconds:
        typeof v.seconds === "number" ? Math.min(86_400, Math.max(0, Math.round(v.seconds))) : 0,
      progress,
      reached: typeof v.reached === "string" ? v.reached.slice(0, 40) : null,
      began: typeof v.began === "string" ? v.began.slice(0, 40) : null,
      listened: v.listened === true,
    });
  }
  const found: SearchEntry[] = [];
  for (const item of Array.isArray(searches) ? searches : []) {
    if (!item || typeof item !== "object") continue;
    const s = item as Record<string, unknown>;
    if (typeof s.id !== "string" || !UUID.test(s.id)) continue;
    if (typeof s.query !== "string") continue;
    const query = s.query.trim().slice(0, 200);
    if (query.length < SEARCH_MIN) continue;
    if (typeof s.searched_at !== "string" || Number.isNaN(at(s.searched_at))) continue;
    if (found.some((k) => k.id === s.id)) continue;
    const opened = typeof s.opened === "string" && s.opened.startsWith("/") ? s.opened : null;
    found.push({
      id: s.id,
      query,
      scope: typeof s.scope === "string" && SCOPE.test(s.scope) ? s.scope : "",
      searched_at: s.searched_at,
      opened: opened ? opened.slice(0, 300) : null,
    });
  }
  return capGuest({ visits: kept, searches: found });
}

/** A guest's history at most the browser keeps, the latest first. */
export function capGuest(h: { visits: readonly Visit[]; searches: readonly SearchEntry[] }) {
  return {
    visits: latestVisits(h.visits).slice(0, GUEST_VISITS),
    searches: latestSearches(h.searches).slice(0, GUEST_SEARCHES),
  };
}
