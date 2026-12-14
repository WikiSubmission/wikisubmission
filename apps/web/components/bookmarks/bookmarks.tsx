"use client";

import { site } from "@ws/site";
import { useToast } from "@ws/ui";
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
import { BOOKMARK_REMOVE_FAILED, BOOKMARK_VIEW, BOOKMARKED } from "../../content/bookmarks";
import { NOT_SAVED } from "../../content/errors";
import { browserAuth } from "../../lib/auth/client";
import { useViewer } from "../../lib/auth/viewer";
import {
  BOOKMARK_NOTE_LIMIT,
  BOOKMARKS_KEY,
  type Bookmark,
  type BookmarkTarget,
  newestFirst,
  parseBookmarks,
  sameTarget,
  tidyTags,
} from "../../lib/bookmarks";
import { readAll } from "../../lib/read-all";
import { localStore } from "../../lib/storage";

export interface BookmarksValue {
  /** Every bookmark, the latest kept first; null until it is known whose they are. */
  list: Bookmark[] | null;
  /** The account's list could not be read: it stays unknown (null) until a later read brings it. */
  failed: boolean;
  /** Whether the bookmarks are the account's, or this browser's for a guest. */
  signedIn: boolean;
  has: (target: BookmarkTarget) => boolean;
  /** Keep it, or forget it once kept. Keeping one says so in a toast that offers to open Bookmarks. */
  toggle: (target: BookmarkTarget) => void;
  remove: (target: BookmarkTarget) => void;
  /**
   * Change one's note and tags, tidied as the table keeps them. Resolves true once written, or at
   * once for a guest; false when the write failed, the bookmark then back as it was.
   */
  edit: (
    target: BookmarkTarget,
    change: { note: string; tags: readonly string[] },
  ) => Promise<boolean>;
  /** Open Bookmarks: as a sheet over what is open where a page hosts the sheets, else its page. */
  open: () => void;
  /**
   * Read the account's list again, so one kept elsewhere (the app, another tab or device) shows.
   * At most once in `REFRESH_MS` unless `now`, and never while a change is still being written.
   */
  refresh: (now?: boolean) => void;
  /**
   * Stand in for how Bookmarks opens, while the caller is mounted: the reader's frame and the
   * site's sheets raise it over what is open. Returns the undoing. With none, it is a page.
   */
  openWith: (open: () => void) => () => void;
}

/** The least time between two reads of the account's list on focus or a return to the page. */
const REFRESH_MS = 30_000;

const BookmarksContext = createContext<BookmarksValue | null>(null);

/** A guest's bookmarks in this browser; none where storage is refused. */
function readLocal(): Bookmark[] {
  return localStore.read(BOOKMARKS_KEY, parseBookmarks);
}

/**
 * The account's bookmarks, the latest kept first; null when any page of the read failed. An
 * account holds more than one answer's rows, so it is read a page at a time, ordered by the time
 * kept and then by what it names, so two kept in one instant never fall between two pages.
 */
async function readAccount(): Promise<Bookmark[] | null> {
  const db = browserAuth();
  try {
    return await readAll<Bookmark>((from, to) =>
      db
        .from("bookmarks")
        .select("kind, ref, note, tags, created_at")
        .order("created_at", { ascending: false })
        .order("kind")
        .order("ref")
        .range(from, to)
        .then(({ data, error }) => ({ data: data as Bookmark[] | null, error })),
    );
  } catch {
    return null;
  }
}

/** One target's key, for the writes kept in order per bookmark. */
const keyOf = (t: BookmarkTarget) => `${t.kind}:${t.ref}`;

function writeLocal(list: Bookmark[]) {
  // A browser that refuses storage keeps them for this visit alone.
  if (list.length) localStore.writeJson(BOOKMARKS_KEY, list);
  else localStore.remove(BOOKMARKS_KEY);
}

/**
 * The reader's bookmarks for the whole site. A guest's live in this browser and follow it across
 * tabs; signed in, they are the account's, written through and read again when the page comes
 * back into view or is focused, and whenever Bookmarks opens, so one kept in the app or another
 * tab shows without a reload. On sign-in a guest's go up first, each keeping the time it was
 * kept and joined to the account's rather than replacing it; those that did not go up wait under
 * the account, not in the browser's guest list. A first read that fails
 * leaves the list unknown, never empty, and says so (`failed`), until a later read brings it. A
 * toggle whose write fails is put back and said in a toast, as the editor says a note that was
 * not saved.
 */
export function BookmarksProvider({ children }: { children: ReactNode }) {
  const { viewer, loading } = useViewer();
  const router = useRouter();
  const { toast, show } = useToast();
  const [list, setList] = useState<Bookmark[] | null>(null);
  const [failed, setFailed] = useState(false);
  const id = viewer?.id ?? null;
  const opener = useRef<(() => void) | null>(null);
  // Whose list it is, for a read that lands after the viewer changed.
  const whose = useRef(id);
  whose.current = id;
  // Set once the first read for the viewer is in, so the later reads and the other tabs wait for it.
  const ready = useRef(false);
  // Writes still on their way, and every write begun: a read that began before a write it did not
  // see is dropped, so a change made meanwhile is never undone by it.
  const pending = useRef(0);
  const begun = useRef(0);
  const reading = useRef(false);
  const lastRead = useRef(0);
  // Each bookmark's writes go one after another, and only the latest change to it may put it back
  // when its write fails: an older failure landing late never undoes a newer press.
  const chains = useRef(new Map<string, Promise<unknown>>());
  const latest = useRef(new Map<string, number>());

  const openWith = useCallback((open: () => void) => {
    opener.current = open;
    return () => {
      if (opener.current === open) opener.current = null;
    };
  }, []);
  const openBookmarks = useCallback(() => {
    if (opener.current) opener.current();
    else router.push(site.bookmarks);
  }, [router]);

  useEffect(() => {
    if (loading) return;
    ready.current = false;
    setFailed(false);
    if (!id) {
      setList(readLocal());
      ready.current = true;
      return;
    }
    // Nothing to toggle until the account's list is here: a press on the guest's stale list
    // would land after the read and be written over by it.
    setList(null);
    let live = true;
    const db = browserAuth();
    (async () => {
      // The guest's bookmarks become this account's as the import begins: moved out of the
      // browser's guest list into one kept under the account, so what does not go up now is tried
      // again only at this account's next sign-in, never sent to the next person's.
      const held = `${BOOKMARKS_KEY}:import:${id}`;
      const local = [...localStore.read(held, parseBookmarks), ...readLocal()];
      if (local.length) {
        localStore.writeJson(held, local);
        writeLocal([]);
        // Joined to the account's, never in place of it: a different note is kept beneath the
        // account's own (`import_bookmark`).
        const sent = await Promise.all(
          local.map((b) =>
            db
              .rpc("import_bookmark", {
                p_kind: b.kind,
                p_ref: b.ref,
                ...(b.note ? { p_note: b.note } : {}),
                ...(b.tags.length ? { p_tags: b.tags } : {}),
                p_created_at: b.created_at,
              })
              .then(
                ({ error }) => !error,
                () => false,
              ),
          ),
        );
        // Only what did not go up stays, so a bookmark that went up and was removed since is
        // never sent again and brought back.
        const left = local.filter((_, i) => !sent[i]);
        if (left.length) localStore.writeJson(held, left);
        else localStore.remove(held);
      }
      const rows = await readAccount();
      if (!live) return;
      // A read that failed leaves the list unknown rather than empty, with nothing to toggle;
      // the list says so, and the next return to the page reads it again.
      ready.current = true;
      if (!rows) {
        setFailed(true);
        return;
      }
      setList(rows);
      lastRead.current = Date.now();
    })();
    return () => {
      live = false;
    };
  }, [id, loading]);

  const refresh = useCallback((now = false) => {
    const account = whose.current;
    if (!ready.current || !account || reading.current || pending.current > 0) return;
    if (!now && Date.now() - lastRead.current < REFRESH_MS) return;
    reading.current = true;
    lastRead.current = Date.now();
    const at = begun.current;
    void readAccount().then(
      (rows) => {
        reading.current = false;
        if (rows && whose.current === account && begun.current === at && pending.current === 0) {
          setList(rows);
          setFailed(false);
        }
      },
      () => {
        reading.current = false;
      },
    );
  }, []);

  // A phone keeps a tab for days: the list is read again as the page comes back. A guest's other
  // tabs write the same storage, and its event brings their changes here.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const onFocus = () => refresh();
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) refresh();
    };
    const onStorage = (e: StorageEvent) => {
      if (!ready.current || whose.current) return;
      if (e.key === BOOKMARKS_KEY) setList(parseBookmarks(e.newValue));
      else if (e.key === null) setList(readLocal());
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    window.addEventListener("pageshow", onShow);
    window.addEventListener("storage", onStorage);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", onShow);
      window.removeEventListener("storage", onStorage);
    };
  }, [refresh]);

  const change = useCallback(
    (target: BookmarkTarget, on: boolean) => {
      const was = list ?? [];
      const prior = was.find((b) => sameTarget(b, target));
      const next = on
        ? newestFirst([
            { ...target, note: "", tags: [], created_at: new Date().toISOString() },
            ...was.filter((b) => !sameTarget(b, target)),
          ])
        : was.filter((b) => !sameTarget(b, target));
      setList(next);
      if (!id) {
        writeLocal(next);
        return;
      }
      pending.current += 1;
      begun.current += 1;
      const key = keyOf(target);
      const turn = (latest.current.get(key) ?? 0) + 1;
      latest.current.set(key, turn);
      // A write that fails puts this one bookmark back as it was, leaving any other change alone,
      // unless the account changed or a newer change to it was made since.
      const undo = () => {
        if (whose.current !== id || latest.current.get(key) !== turn) return;
        setList((now) => {
          if (!now) return now;
          const rest = now.filter((b) => !sameTarget(b, target));
          return !on && prior ? newestFirst([prior, ...rest]) : rest;
        });
        show(on ? NOT_SAVED : BOOKMARK_REMOVE_FAILED, "danger");
      };
      const db = browserAuth();
      const write = () =>
        on
          ? db.rpc("set_bookmark", { p_kind: target.kind, p_ref: target.ref })
          : db.rpc("remove_bookmark", { p_kind: target.kind, p_ref: target.ref });
      const sent = (chains.current.get(key) ?? Promise.resolve()).then(write, write);
      chains.current.set(key, sent);
      void sent.then(
        ({ error }) => {
          pending.current -= 1;
          if (error) undo();
        },
        () => {
          pending.current -= 1;
          undo();
        },
      );
    },
    [id, list, show],
  );

  const edit = useCallback(
    async (target: BookmarkTarget, change: { note: string; tags: readonly string[] }) => {
      const prior = (list ?? []).find((b) => sameTarget(b, target));
      if (!prior) return false;
      const note = change.note.trim().slice(0, BOOKMARK_NOTE_LIMIT);
      const tags = tidyTags(change.tags);
      const put = (b: Bookmark) =>
        setList((now) => now?.map((x) => (sameTarget(x, target) ? b : x)) ?? null);
      put({ ...prior, note, tags });
      if (!id) {
        writeLocal((list ?? []).map((x) => (sameTarget(x, target) ? { ...prior, note, tags } : x)));
        return true;
      }
      pending.current += 1;
      begun.current += 1;
      const key = keyOf(target);
      const turn = (latest.current.get(key) ?? 0) + 1;
      latest.current.set(key, turn);
      const write = () =>
        browserAuth().rpc("set_bookmark", {
          p_kind: target.kind,
          p_ref: target.ref,
          p_note: note,
          p_tags: tags,
        });
      const sent = (chains.current.get(key) ?? Promise.resolve()).then(write, write);
      chains.current.set(key, sent);
      const { error } = await sent.then(
        (r) => r,
        (e: unknown) => ({ error: e }),
      );
      pending.current -= 1;
      if (error && whose.current === id && latest.current.get(key) === turn) put(prior);
      return !error;
    },
    [id, list],
  );

  const value = useMemo<BookmarksValue>(() => {
    const has = (t: BookmarkTarget) => (list ?? []).some((b) => sameTarget(b, t));
    return {
      list,
      failed,
      signedIn: Boolean(id),
      has,
      toggle: (t) => {
        const on = !has(t);
        change(t, on);
        if (on) show(BOOKMARKED, "plain", { label: BOOKMARK_VIEW, onClick: openBookmarks });
      },
      remove: (t) => change(t, false),
      edit,
      open: openBookmarks,
      refresh,
      openWith,
    };
  }, [list, failed, id, change, edit, openBookmarks, refresh, openWith, show]);

  return (
    <BookmarksContext.Provider value={value}>
      {children}
      {toast}
    </BookmarksContext.Provider>
  );
}

/** The reader's bookmarks; null outside the provider. */
export const useBookmarks = () => useContext(BookmarksContext);

/** Open Bookmarks with `open` while this is mounted, rather than as a page of its own; null stands down. */
export function useBookmarksOpener(open: (() => void) | null) {
  const openWith = useBookmarks()?.openWith;
  useEffect(() => (open ? openWith?.(open) : undefined), [openWith, open]);
}
