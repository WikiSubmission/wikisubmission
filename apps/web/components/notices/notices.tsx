"use client";

import { type Notice, priorityAtLeast } from "@ws/db/contract";
import { NoticeCard, NoticeStrip, shortAgo, VStack } from "@ws/ui";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { browserAuth } from "../../lib/auth/client";
import { useViewer } from "../../lib/auth/viewer";
import { CLOSED_KEY, readClosed, writeClosed } from "../../lib/notices/closed";

/** How often an open page reads its notices again, so a change or a retirement shows without a reload. */
const REFRESH_MS = 60_000;

interface NoticesState {
  /** What this reader sees on the site now, highest priority first. */
  notices: Notice[];
  /** The ids this reader closed in this browser. */
  closed: ReadonlySet<string>;
  close: (id: string) => void;
}

const NoticesContext = createContext<NoticesState>({
  notices: [],
  closed: new Set(),
  close: () => {},
});

/* The closed ids as a store, so every strip and card, and every tab, agree on them at once. */
const listeners = new Set<() => void>();
let snapshot: string[] | null = null;
const EMPTY: string[] = [];
function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== CLOSED_KEY) return;
    snapshot = null;
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}
const closedSnapshot = () => (snapshot ??= readClosed());

/**
 * The site's notices for every page: those every visitor sees, from the server, then this
 * reader's own, read in the browser once who they are is known (a notice for members or for a
 * role) and again each minute while the page is shown and whenever it is shown again, so an
 * edit or a retirement reaches an open page within a minute under the same id.
 */
export function NoticesProvider({ initial, children }: { initial: Notice[]; children: ReactNode }) {
  const [notices, setNotices] = useState(initial);
  const { viewer, loading } = useViewer();
  const closedIds = useSyncExternalStore(subscribe, closedSnapshot, () => EMPTY);
  const closed = useMemo(() => new Set(closedIds), [closedIds]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: who is reading is the reason to read again
  useEffect(() => {
    if (loading) return;
    let live = true;
    const load = async () => {
      const { data, error } = await browserAuth().rpc("notices_for", { p_platform: "web" });
      if (live && !error && data) setNotices(data as Notice[]);
    };
    const shown = () => {
      if (document.visibilityState === "visible") void load();
    };
    void load();
    const timer = window.setInterval(shown, REFRESH_MS);
    document.addEventListener("visibilitychange", shown);
    return () => {
      live = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", shown);
    };
  }, [viewer?.id, loading]);

  const close = useCallback((id: string) => {
    const next = [...readClosed().filter((x) => x !== id), id];
    writeClosed(next);
    snapshot = next;
    for (const l of listeners) l();
  }, []);

  const value = useMemo(() => ({ notices, closed, close }), [notices, closed, close]);
  return <NoticesContext.Provider value={value}>{children}</NoticesContext.Provider>;
}

export const useNotices = () => useContext(NoticesContext);

const actionOf = (n: Notice) =>
  n.action_label && n.action_href ? { label: n.action_label, href: n.action_href } : null;

/** The strips atop every page: each notice of high priority this reader has not closed. */
export function NoticeStrips() {
  const { notices, closed, close } = useNotices();
  const strips = useRef<HTMLDivElement>(null);
  // The strips push the sticky navbar down until they scroll away; what hangs from the bar's foot
  // (the page sheet) reads how far as `--notice-offset`. It is written only when it changes: a
  // property set on the root restyles the whole page, which a long sura felt on every scroll. The
  // observer's first report takes the first measure, past the page's hydration.
  useEffect(() => {
    const el = strips.current;
    if (!el) return;
    const root = document.documentElement;
    let frame = 0;
    let written = 0;
    const measure = () => {
      frame = 0;
      const offset = Math.max(0, el.getBoundingClientRect().bottom);
      if (offset === written) return;
      written = offset;
      root.style.setProperty("--notice-offset", `${offset}px`);
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const resized = new ResizeObserver(queue);
    resized.observe(el);
    window.addEventListener("scroll", queue, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
      window.removeEventListener("scroll", queue);
      root.style.removeProperty("--notice-offset");
    };
  }, []);
  return (
    <div ref={strips}>
      {notices
        .filter((n) => n.priority === "high" && !closed.has(n.id))
        .map((n) => (
          <NoticeStrip
            key={n.id}
            id={n.id}
            body={n.body}
            action={actionOf(n)}
            onDismiss={n.dismissible ? () => close(n.id) : undefined}
          />
        ))}
    </div>
  );
}

/** Whether a notice stands as a card at the head of the profile: normal or above, and not closed. */
export const onCard = (n: Notice, closed: ReadonlySet<string>) =>
  priorityAtLeast(n.priority, "normal") && !closed.has(n.id);

/** The cards at the head of the profile, each closed by its glyph where it may be. Nothing when none. */
export function NoticeCards() {
  const { notices, closed, close } = useNotices();
  const cards = notices.filter((n) => onCard(n, closed));
  if (!cards.length) return null;
  return (
    <VStack spacing="sm">
      {cards.map((n) => (
        <NoticeCard
          key={n.id}
          title={n.title}
          body={n.body}
          action={actionOf(n)}
          when={shortAgo(n.starts_at)}
          onDismiss={n.dismissible ? () => close(n.id) : undefined}
        />
      ))}
    </VStack>
  );
}

/** The notices not on a card (those of low priority, and those closed), as cards that stay. */
export function NoticeList({ notices }: { notices: Notice[] }) {
  return (
    <VStack spacing="sm">
      {notices.map((n) => (
        <NoticeCard
          key={n.id}
          title={n.title}
          body={n.body}
          action={actionOf(n)}
          when={shortAgo(n.starts_at)}
        />
      ))}
    </VStack>
  );
}
