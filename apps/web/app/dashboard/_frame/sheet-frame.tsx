"use client";

import { PageSheet } from "@ws/reader";
import { designTokens } from "@ws/tokens";
import { Shell } from "@ws/ui";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { stepsBack } from "../../../lib/dashboard/sheet-history";
import { useLeave } from "./unsaved";

const LOWER_MS = designTokens.motion.duration.settle.ms;

/** What a record's page names its place in the sheet with. */
export interface Named {
  title: string;
  caption?: string | undefined;
  /** A page within the record's sheet (a source's document): where back returns to, by name. */
  back?: Back | undefined;
  /** The address the page that named it is at, so a name never outlives its page. */
  path: string;
  /** What stands between its tool and it in the trail, where a record is kept in another. */
  above?: readonly { label: string; href: string }[] | undefined;
  /** The section's own page as it was left, where that is narrower than its address. */
  section?: string | undefined;
}

export interface Back {
  label: string;
  href: string;
}

/** The sheet's bar for the page it holds: its name, a caption, and the page back returns to. */
export interface Trail {
  title: string;
  caption?: string | undefined;
  back?: Back | undefined;
}

/** An address without what follows its path. */
const pathOf = (href: string) => href.split(/[?#]/)[0] ?? href;

const NameContext = createContext<(named: Named) => void>(() => {});

/**
 * Names the page a record shows in the sheet: its title and a caption at the leading end of the
 * sheet's bar, and, for a page within a record (a source's document), the record back returns
 * to, as a round back button before the title. Renders nothing. Until a page names itself, the
 * sheet is called after its tool.
 */
export function SheetTitle({
  title,
  caption,
  back,
}: {
  title: string;
  caption?: string | undefined;
  back?: Back | undefined;
}) {
  const set = useContext(NameContext);
  const path = usePathname();
  const label = back?.label;
  const href = back?.href;
  useEffect(
    () => set({ title, caption, back: label && href ? { label, href } : undefined, path }),
    [title, caption, label, href, path, set],
  );
  return null;
}

/**
 * A base and the one page sheet that rises over it. The lower button, Escape, the scrim and a
 * pull down lower it back to the base. The sheet is up while `open`; lowering waits for it to
 * go before the address changes, and asks first where a form in it holds something unsaved
 * (`useUnsaved`), as back does. `trail` names the page from whatever name its page gave
 * (`SheetTitle`). Lowering steps back in history to the base it rose over, past every page the
 * sheet held, so the browser's Back never raises a closed sheet again; a record opened by its own
 * link is replaced by the base. A link in the sheet to its base (Cancel) lowers it too. While the sheet is up the base recedes behind it, from the middle of what is
 * on screen, and is inert; the sheet stands beside it, never inside it, since a transform on an
 * ancestor would carry a fixed sheet along.
 */
export function SheetFrame({
  baseHref,
  base,
  open,
  busy = false,
  trail,
  onNamed,
  children,
}: {
  baseHref: string;
  base: ReactNode;
  open: boolean;
  busy?: boolean;
  trail: (named: Named | null) => Trail;
  /** Hears the record the open sheet names, or null once it lowers, for the trail above the base. */
  onNamed?: ((named: Named | null) => void) | undefined;
  children: ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const leave = useLeave();
  const [lowering, setLowering] = useState(false);
  const [named, setNamed] = useState<Named | null>(null);
  const baseRef = useRef<HTMLDivElement>(null);
  const shown = open && !lowering;
  // Every address this sheet has held, which lowering steps back over.
  const held = useRef(new Set<string>());
  useEffect(() => {
    if (open) held.current.add(path);
  }, [open, path]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on every change of address
  useEffect(() => setLowering(false), [path]);
  const current = named && named.path === path ? named : null;
  useEffect(() => {
    onNamed?.(shown ? current : null);
  }, [shown, current, onNamed]);

  // The base recedes around the middle of what is on screen.
  useLayoutEffect(() => {
    if (shown)
      baseRef.current?.style.setProperty(
        "--recede-y",
        `${window.scrollY + window.innerHeight / 2}px`,
      );
  }, [shown]);

  const lower = useCallback(() => {
    if (lowering) return;
    setLowering(true);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Back to the list as the person left it: a sort or a filter the list keeps in its address
    // is carried by the record's address (a row links with it) and returned to here.
    const search = baseHref.includes("?") ? "" : window.location.search;
    window.setTimeout(
      () => {
        const steps = stepsBack(pathOf(baseHref), held.current);
        if (steps) window.history.go(-steps);
        else router.replace(`${baseHref}${search}`, { scroll: false });
      },
      reduce ? 0 : LOWER_MS,
    );
  }, [lowering, router, baseHref]);

  const lowerByLink = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest("a");
    if (!link || link.target || link.hasAttribute("download")) return;
    const url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin || url.pathname !== pathOf(baseHref)) return;
    // An address of its own (the table narrowed to one thing) is somewhere new, not a way back.
    if (url.search || url.hash) return;
    event.preventDefault();
    lower();
  };

  const bar = trail(current);
  const back = bar.back;
  return (
    <NameContext.Provider value={setNamed}>
      <div
        ref={baseRef}
        className="reader-base flex flex-1 flex-col"
        data-receded={shown}
        inert={shown}
      >
        {base}
      </div>
      <PageSheet
        open={shown}
        onClose={() => leave(lower)}
        label={bar.title}
        title={bar.title}
        caption={bar.caption}
        back={
          back
            ? {
                label: back.label,
                onBack: () => leave(() => router.push(back.href, { scroll: false })),
              }
            : undefined
        }
        busy={busy}
        pageKey={path}
      >
        <Shell onClickCapture={lowerByLink}>{children}</Shell>
      </PageSheet>
    </NameContext.Provider>
  );
}
