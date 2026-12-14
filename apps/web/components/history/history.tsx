"use client";

import { site } from "@ws/site";
import { useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { browserAuth } from "../../lib/auth/client";
import { useViewer } from "../../lib/auth/viewer";
import {
  continuing,
  DWELL,
  earlier,
  IDLE_MS,
  isReadingRef,
  keepSearch,
  keepVisit,
  MERGE_MS,
  noteVisit,
  type ReadingTarget,
  SEARCH_MIN,
  SEND_EVERY,
  type SearchEntry,
  sameSearch,
  THRESHOLD,
  type Visit,
} from "../../lib/history";
import {
  forgetAccount,
  forgetAccountEntry,
  readAccount,
  readGuest,
  readGuestPaused,
  recordSearch as recordAccountSearch,
  recordGuest,
  recordReading,
  recordReadingLeaving,
  setAccountPaused,
  writeGuest,
  writeGuestPaused,
} from "../../lib/history/store";
import { forgetLastVerse } from "../reader/verse-in-view";

/** What a part of the history's view asks to forget: one list or both. */
export type HistoryPart = "reading" | "searches";

/** Where a page stands in what it shows, read as the reader goes: how far, and the place to resume. */
export interface Reach {
  progress?: number | null;
  reached?: string | null;
}

/** One thing on screen being read, as a page or a sheet holds it while it is mounted. */
export interface Holder {
  /** Where the reader stands in it now; asked every few seconds while it counts. */
  measure?: (() => Reach | null) | undefined;
  /** Its recitation or recording is playing: time counts without a touch, and it was listened to. */
  listening: boolean;
  /** The verse holding the middle of the screen now, for a sura: held long enough, it is a visit. */
  focus?: (() => number | null) | undefined;
}

export interface HistoryValue {
  /** The visits, the latest first; null until it is known whose they are. */
  visits: Visit[] | null;
  /** The searches, the latest first; null until it is known whose they are. */
  searches: SearchEntry[] | null;
  /**
   * The account's history could not be read: the lists stay unknown (null), never empty, until a
   * later read brings them.
   */
  failed: boolean;
  /** Whether the history is the account's, or this browser's for a guest. */
  signedIn: boolean;
  paused: boolean;
  /** Pause or resume; resolves false where the setting was not kept. */
  setPaused: (on: boolean) => Promise<boolean>;
  /** Forget a list or both since a moment, or all of it; resolves false where it was not. */
  forget: (what: HistoryPart | "all", since: Date | null) => Promise<boolean>;
  forgetEntry: (what: HistoryPart, id: string) => Promise<boolean>;
  /** A search the reader ran, with the result they opened from it where they opened one. */
  recordSearch: (query: string, scope: string, opened?: string | null) => void;
  /** Count `target` while `holder` holds it; returns the letting go. */
  watch: (target: ReadingTarget, holder: Holder) => () => void;
  /** A verse looked at (landed on, opened, copied, kept, asked about, played): a visit at once. */
  noteVerse: (chapter: number, verse: number) => void;
  /** Open History: as a sheet over what is open where a page hosts the sheets, else its page. */
  open: () => void;
  openWith: (open: () => void) => () => void;
  /** Read the account's history again, at most once in `REFRESH_MS` unless `now`. */
  refresh: (now?: boolean) => void;
}

/** A visit being counted: its totals so far, whether it has begun, and what holds it. */
interface Live {
  visit: Visit;
  counted: boolean;
  /** The seconds it had when last sent. */
  sent: number;
  ticks: number;
  holders: Set<Holder>;
  /** For a sura: the verse holding the middle of the screen, and for how many active seconds. */
  dwell: { verse: number; seconds: number } | null;
  /** For a sura: the verses already kept for holding it, each once while the visit lasts. */
  dwelt: Set<number>;
}

const REFRESH_MS = 30_000;
/** How often, in ticks of a second, a page is asked where the reader stands. */
const MEASURE_EVERY = 5;

const HistoryContext = createContext<HistoryValue | null>(null);

const keyOf = (t: ReadingTarget) => `${t.kind}:${t.ref}`;
const newId = () => crypto.randomUUID();
const iso = (ms: number) => new Date(ms).toISOString();
/** The scope as the table takes it: Everything is none. */
const scopeOf = (scope: string) =>
  scope === "everything" || !/^[a-z-]{0,40}$/.test(scope) ? "" : scope;

/**
 * The reader's history for the whole site, counted as docs/Features/history.md sets it. Each page
 * or sheet that reads something holds it (`useReadingVisit`); a clock of a second counts the time
 * while the tab is in front and the reader is with it (a scroll, a tap or a key within three
 * minutes, or its recitation playing). A visit begins at its kind's threshold and grows while the
 * reader stays or comes back within half an hour; it is sent as it begins, every thirty seconds of
 * reading after, and as the tab goes to the background or the page goes away, which a request
 * that outlives the page carries. A guest's lives in this browser and goes up to the account on
 * sign-in, each keeping its own id and times.
 */
export function HistoryProvider({ children }: { children: ReactNode }) {
  const { viewer, loading } = useViewer();
  const router = useRouter();
  const id = viewer?.id ?? null;
  const [visits, setVisits] = useState<Visit[] | null>(null);
  const [searches, setSearches] = useState<SearchEntry[] | null>(null);
  const [paused, setPausedState] = useState(false);
  const [failed, setFailed] = useState(false);
  // What the clock and the sends read, ahead of a render.
  const visitsNow = useRef<Visit[]>([]);
  const searchesNow = useRef<SearchEntry[]>([]);
  // Set while the account's lists could not be read: what is counted meanwhile is kept and sent,
  // but the lists shown stay unknown rather than holding only what this tab counted.
  const unread = useRef(false);
  const pausedNow = useRef(false);
  const whose = useRef(id);
  whose.current = id;
  const ready = useRef(false);
  const lives = useRef(new Map<string, Live>());
  const touched = useRef(Date.now());
  const token = useRef<string | null>(null);
  const opener = useRef<(() => void) | null>(null);
  const reading = useRef(false);
  const lastRead = useRef(0);
  /** Looks asked before it was known whose history it is, kept once it is. */
  const waiting = useRef<ReadingTarget[]>([]);
  const noting = useRef<((target: ReadingTarget) => void) | null>(null);
  /**
   * It is known whose history it is: what began counting before (a page counts from its first
   * moment, ahead of the history's read) carries on the visit it returns to, as it would have had
   * the history been there, and the looks that waited are kept.
   */
  const begin = useCallback(() => {
    ready.current = true;
    const now = Date.now();
    for (const live of lives.current.values()) {
      if (live.counted) continue;
      const kept = continuing(visitsNow.current, live.visit, now);
      if (!kept) continue;
      live.visit = {
        ...kept,
        last_at: live.visit.last_at,
        seconds: Math.min(86_400, kept.seconds + live.visit.seconds),
      };
      live.counted = true;
      live.sent = kept.seconds;
    }
    for (const target of waiting.current.splice(0)) noting.current?.(target);
  }, []);

  const putVisits = useCallback((next: Visit[]) => {
    visitsNow.current = next;
    if (!unread.current) setVisits(next);
  }, []);
  const putSearches = useCallback((next: SearchEntry[]) => {
    searchesNow.current = next;
    if (!unread.current) setSearches(next);
  }, []);
  /** Whether the account's lists are known; once they are, the lists are shown again. */
  const markRead = useCallback((read: boolean) => {
    unread.current = !read;
    setFailed(!read);
  }, []);

  // Whose history it is: a guest's from this browser; an account's once a guest's has gone up.
  useEffect(() => {
    if (loading) return;
    // The visits being counted stay: a page's holders register before this runs, and a guest's
    // visit goes on as the account's once they sign in.
    ready.current = false;
    markRead(true);
    if (!id) {
      const guest = readGuest();
      putVisits(guest.visits);
      putSearches(guest.searches);
      pausedNow.current = readGuestPaused();
      setPausedState(pausedNow.current);
      token.current = null;
      begin();
      return;
    }
    setVisits(null);
    setSearches(null);
    let live = true;
    const db = browserAuth();
    void db.auth.getSession().then(({ data }) => {
      token.current = data.session?.access_token ?? null;
    });
    const { data: sub } = db.auth.onAuthStateChange((_event, session) => {
      token.current = session?.access_token ?? null;
    });
    (async () => {
      const guest = readGuest();
      if (guest.visits.length || guest.searches.length) {
        const left = await recordGuest(guest);
        writeGuest(left.visits, left.searches);
      }
      const account = await readAccount();
      if (!live) return;
      // A read that failed leaves the lists unknown rather than empty: History says it could not
      // be read, not that nothing was kept. Counting goes on, and the next read brings the lists.
      if (!account) markRead(false);
      putVisits(account?.visits ?? []);
      putSearches(account?.searches ?? []);
      pausedNow.current = account?.paused ?? false;
      setPausedState(pausedNow.current);
      lastRead.current = Date.now();
      begin();
    })();
    return () => {
      live = false;
      sub.subscription.unsubscribe();
    };
  }, [id, loading, putVisits, putSearches, begin, markRead]);

  /** A visit kept here and where it lives: the account's, or this browser's. */
  const send = useCallback(
    (live: Live, leaving = false) => {
      if (pausedNow.current || !ready.current) return;
      live.sent = live.visit.seconds;
      const v = { ...live.visit };
      putVisits(keepVisit(visitsNow.current, v));
      if (!whose.current) {
        writeGuest(visitsNow.current, searchesNow.current);
        return;
      }
      if (leaving) recordReadingLeaving(token.current, v);
      else recordReading(v);
    },
    [putVisits],
  );

  const measure = useCallback((live: Live) => {
    for (const h of live.holders) {
      const at = h.measure?.();
      if (!at) continue;
      // Where it began: the lowest verse measured, or the first place given.
      if (at.reached) live.visit.began = earlier(live.visit.began, at.reached.slice(0, 40));
      if (typeof at.progress === "number") {
        const p = Math.min(1, Math.max(0, at.progress));
        if (live.visit.progress === null || p >= live.visit.progress) {
          live.visit.progress = p;
          if (at.reached !== undefined && at.reached !== null)
            live.visit.reached = at.reached.slice(0, 40);
        }
      } else if (at.reached && live.visit.reached === null) {
        live.visit.reached = at.reached.slice(0, 40);
      }
    }
  }, []);

  /**
   * A look at `target` without time on screen: the visit within the merge window grows to now, else
   * one begins, kept at once. Asked before it is known whose history it is (a page landing on a
   * verse as it loads), it waits until it is.
   */
  const note = useCallback(
    (target: ReadingTarget) => {
      if (!isReadingRef(target.kind, target.ref)) return;
      if (!ready.current) {
        waiting.current.push(target);
        return;
      }
      if (pausedNow.current) return;
      const key = keyOf(target);
      const now = Date.now();
      let live = lives.current.get(key);
      if (live && now - Date.parse(live.visit.last_at) <= MERGE_MS) {
        live.visit.last_at = iso(now);
        live.counted = true;
      } else {
        const visit = noteVisit(visitsNow.current, target, now, newId());
        live = {
          visit: { ...visit },
          counted: true,
          sent: visit.seconds,
          ticks: 0,
          holders: new Set(),
          dwell: null,
          dwelt: new Set(),
        };
        lives.current.set(key, live);
      }
      send(live);
    },
    [send],
  );
  noting.current = note;

  const noteVerse = useCallback(
    (chapter: number, verse: number) => note({ kind: "verse", ref: `${chapter}:${verse}` }),
    [note],
  );

  /** A second of a sura read: the verse in the middle held for `DWELL` seconds is a visit too. */
  const dwellOn = useCallback(
    (live: Live) => {
      let verse: number | null = null;
      for (const h of live.holders) verse ??= h.focus?.() ?? null;
      if (verse === null) {
        live.dwell = null;
        return;
      }
      live.dwell =
        live.dwell?.verse === verse
          ? { verse, seconds: live.dwell.seconds + 1 }
          : { verse, seconds: 1 };
      if (live.dwell.seconds >= DWELL && !live.dwelt.has(verse)) {
        live.dwelt.add(verse);
        noteVerse(Number(live.visit.ref), verse);
      }
    },
    [noteVerse],
  );

  // The clock: a second at a time, while the tab is in front and something is held.
  useEffect(() => {
    const touch = () => {
      touched.current = Date.now();
    };
    const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    for (const e of events) window.addEventListener(e, touch, { passive: true, capture: true });
    // A sheet scrolls in its own body, whose scroll does not bubble: caught on the way down.
    document.addEventListener("scroll", touch, { passive: true, capture: true });
    const clock = window.setInterval(() => {
      if (pausedNow.current || !ready.current || document.visibilityState !== "visible") return;
      const now = Date.now();
      const present = now - touched.current < IDLE_MS;
      for (const [key, live] of lives.current) {
        if (!live.holders.size) {
          if (now - Date.parse(live.visit.last_at) > MERGE_MS) lives.current.delete(key);
          continue;
        }
        const listening = [...live.holders].some((h) => h.listening);
        if (!present && !listening) continue;
        live.visit.seconds = Math.min(86_400, live.visit.seconds + 1);
        live.visit.last_at = iso(now);
        if (listening) live.visit.listened = true;
        live.ticks += 1;
        if (live.ticks % MEASURE_EVERY === 0) measure(live);
        if (live.visit.kind === "chapter") dwellOn(live);
        if (!live.counted && live.visit.seconds >= THRESHOLD[live.visit.kind]) {
          live.counted = true;
          measure(live);
          send(live);
        } else if (live.counted && live.visit.seconds - live.sent >= SEND_EVERY) {
          send(live);
        }
      }
    }, 1000);
    // As the tab goes to the background or the page away, every visit read since its last send.
    const flush = () => {
      for (const live of lives.current.values())
        if (live.counted && live.visit.seconds > live.sent) {
          measure(live);
          send(live, true);
        }
    };
    const onHidden = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", flush);
    return () => {
      for (const e of events) window.removeEventListener(e, touch, { capture: true });
      document.removeEventListener("scroll", touch, { capture: true });
      window.clearInterval(clock);
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", flush);
    };
  }, [measure, send, dwellOn]);

  const watch = useCallback(
    (target: ReadingTarget, holder: Holder) => {
      const key = keyOf(target);
      const now = Date.now();
      let live = lives.current.get(key);
      if (!live || now - Date.parse(live.visit.last_at) > MERGE_MS) {
        const kept = continuing(visitsNow.current, target, now);
        live = kept
          ? {
              visit: { ...kept },
              counted: true,
              sent: kept.seconds,
              ticks: 0,
              holders: new Set(),
              dwell: null,
              dwelt: new Set(),
            }
          : {
              visit: {
                id: newId(),
                kind: target.kind,
                ref: target.ref,
                started_at: iso(now),
                last_at: iso(now),
                seconds: 0,
                progress: null,
                reached: null,
                began: null,
                listened: false,
              },
              counted: false,
              sent: 0,
              ticks: 0,
              holders: new Set(),
              dwell: null,
              dwelt: new Set(),
            };
        lives.current.set(key, live);
      }
      const held = live;
      held.holders.add(holder);
      // Arriving is a sign of the reader: the first seconds count without a scroll.
      touched.current = now;
      return () => {
        held.holders.delete(holder);
        if (!held.holders.size && held.counted && held.visit.seconds > held.sent) {
          measure(held);
          send(held);
        }
      };
    },
    [measure, send],
  );

  const recordSearch = useCallback(
    (query: string, scope: string, opened: string | null = null) => {
      const words = query.trim().slice(0, 200);
      if (words.length < SEARCH_MIN || pausedNow.current || !ready.current) return;
      const now = Date.now();
      const s = scopeOf(scope);
      const path = opened?.startsWith("/") ? opened.slice(0, 300) : null;
      const was = sameSearch(searchesNow.current, words, s, now);
      const entry: SearchEntry = was
        ? { ...was, opened: path ?? was.opened }
        : { id: newId(), query: words, scope: s, searched_at: iso(now), opened: path };
      if (was && was.opened === entry.opened) return;
      putSearches(keepSearch(searchesNow.current, entry));
      if (!whose.current) writeGuest(visitsNow.current, searchesNow.current);
      else recordAccountSearch(entry);
    },
    [putSearches],
  );

  /** A visit counting now whose row is forgotten begins again, so a send does not bring it back. */
  const restart = useCallback((gone: (v: Visit) => boolean) => {
    const now = Date.now();
    for (const live of lives.current.values())
      if (gone(live.visit)) {
        live.visit = {
          ...live.visit,
          id: newId(),
          started_at: iso(now),
          last_at: iso(now),
          seconds: 0,
          progress: null,
          reached: null,
          began: null,
          listened: false,
        };
        live.counted = false;
        live.sent = 0;
        live.dwell = null;
        live.dwelt = new Set();
      }
  }, []);

  const forget = useCallback(
    async (what: HistoryPart | "all", since: Date | null) => {
      const from = since?.getTime() ?? Number.NEGATIVE_INFINITY;
      if (whose.current && !(await forgetAccount(what, since))) return false;
      if (what !== "searches") {
        const gone = (v: Visit) => Date.parse(v.last_at) >= from;
        restart(gone);
        putVisits(visitsNow.current.filter((v) => !gone(v)));
        // The place Continue opens on goes with the reading: it is the latest of it.
        forgetLastVerse();
      }
      if (what !== "reading")
        putSearches(searchesNow.current.filter((s) => Date.parse(s.searched_at) < from));
      if (!whose.current) writeGuest(visitsNow.current, searchesNow.current);
      return true;
    },
    [putSearches, putVisits, restart],
  );

  const forgetEntry = useCallback(
    async (what: HistoryPart, entry: string) => {
      const account = whose.current;
      if (account) {
        const forgotten = await forgetAccountEntry(what, entry);
        if (!forgotten || whose.current !== account) return false;
      }
      if (what === "reading") {
        restart((v) => v.id === entry);
        putVisits(visitsNow.current.filter((v) => v.id !== entry));
      } else putSearches(searchesNow.current.filter((s) => s.id !== entry));
      if (!account) writeGuest(visitsNow.current, searchesNow.current);
      return true;
    },
    [putSearches, putVisits, restart],
  );

  const setPaused = useCallback(async (on: boolean) => {
    if (whose.current) {
      if (!(await setAccountPaused(on))) return false;
    } else writeGuestPaused(on);
    pausedNow.current = on;
    setPausedState(on);
    return true;
  }, []);

  const refresh = useCallback(
    (now = false) => {
      const account = whose.current;
      if (!ready.current || !account || reading.current) return;
      if (!now && Date.now() - lastRead.current < REFRESH_MS) return;
      reading.current = true;
      lastRead.current = Date.now();
      void readAccount().then(
        (read) => {
          reading.current = false;
          if (!read || whose.current !== account) return;
          markRead(true);
          // What is counting here now stands over what the account had of it.
          let next = read.visits;
          for (const live of lives.current.values())
            if (live.counted) next = keepVisit(next, live.visit);
          putVisits(next);
          putSearches(read.searches);
          pausedNow.current = read.paused;
          setPausedState(read.paused);
        },
        () => {
          reading.current = false;
        },
      );
    },
    [putSearches, putVisits, markRead],
  );

  const openWith = useCallback((open: () => void) => {
    opener.current = open;
    return () => {
      if (opener.current === open) opener.current = null;
    };
  }, []);
  const open = useCallback(() => {
    if (opener.current) opener.current();
    else router.push(site.history);
  }, [router]);

  const value = useMemo<HistoryValue>(
    () => ({
      visits,
      searches,
      failed,
      signedIn: Boolean(id),
      paused,
      setPaused,
      forget,
      forgetEntry,
      recordSearch,
      watch,
      noteVerse,
      open,
      openWith,
      refresh,
    }),
    [
      visits,
      searches,
      failed,
      id,
      paused,
      setPaused,
      forget,
      forgetEntry,
      recordSearch,
      watch,
      noteVerse,
      open,
      openWith,
      refresh,
    ],
  );

  return <HistoryContext.Provider value={value}>{children}</HistoryContext.Provider>;
}

/** The reader's history; null outside the provider. */
export const useHistory = () => useContext(HistoryContext);

/** Keep a verse looked at (landed on, opened, copied, kept, asked about, played); nothing outside the provider. */
export function useNoteVerse(): (chapter: number, verse: number) => void {
  const noteVerse = useHistory()?.noteVerse;
  return useCallback((chapter: number, verse: number) => noteVerse?.(chapter, verse), [noteVerse]);
}

/** Keep verses looked at by their keys ("2:255"), as a selection or a copy names them. */
export function useNoteVerses(): (keys: Iterable<string>) => void {
  const noteVerse = useNoteVerse();
  return useCallback(
    (keys: Iterable<string>) => {
      for (const key of keys) {
        const m = /^(\d{1,3}):(\d{1,3})$/.exec(key);
        if (m) noteVerse(Number(m[1]), Number(m[2]));
      }
    },
    [noteVerse],
  );
}

/** Open History with `open` while this is mounted, rather than as a page of its own; null stands down. */
export function useHistoryOpener(open: (() => void) | null) {
  const openWith = useHistory()?.openWith;
  useEffect(() => (open ? openWith?.(open) : undefined), [openWith, open]);
}

/**
 * Counts `target` as read while this is mounted, by the history's rules: `measure` says where the
 * reader stands in it, `listening` that its recitation or recording is playing. Null holds nothing.
 */
export function useReadingVisit(
  target: ReadingTarget | null,
  options: {
    measure?: () => Reach | null;
    listening?: boolean;
    focus?: () => number | null;
  } = {},
) {
  const watch = useHistory()?.watch;
  // One holder for the whole time it is held, its measure and listening kept current each render.
  const holder = useRef<Holder>({ listening: false });
  holder.current.measure = options.measure;
  holder.current.listening = options.listening ?? false;
  holder.current.focus = options.focus;
  const kind = target?.kind;
  const ref = target?.ref;
  useEffect(() => {
    if (!watch || !kind || !ref) return;
    return watch({ kind, ref }, holder.current);
  }, [watch, kind, ref]);
}
