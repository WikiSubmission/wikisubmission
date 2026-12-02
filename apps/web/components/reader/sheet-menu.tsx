"use client";

import { PageSheetButton } from "@ws/reader";
import { EllipsisGlyph, Menu, Option, OptionGroup, OptionList, ShareGlyph } from "@ws/ui";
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
import { useShare } from "./use-share";

/** One thing a sheet's menu offers, as the page inside the sheet names it. */
export interface SheetMenuItem {
  id: string;
  title: string;
  /** A line beneath the title, where the state says something ("Kept"). */
  subtitle?: string | undefined;
  glyph: ReactNode;
  /** Shown chosen, as a bookmark kept is. */
  selected?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

interface Registry {
  items: Map<string, SheetMenuItem[]>;
  set: (key: string, items: SheetMenuItem[] | null) => void;
}

const SheetMenuContext = createContext<Registry | null>(null);

/**
 * The register a sheet keeps of what its page puts in the menu. One provider wraps each sheet,
 * so what a page registers reaches that sheet's menu and no other.
 */
export function SheetMenuProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Map<string, SheetMenuItem[]>>(() => new Map());
  const set = useCallback((key: string, next: SheetMenuItem[] | null) => {
    setItems((was) => {
      const map = new Map(was);
      if (next) map.set(key, next);
      else map.delete(key);
      return map;
    });
  }, []);
  const value = useMemo(() => ({ items, set }), [items, set]);
  return <SheetMenuContext.Provider value={value}>{children}</SheetMenuContext.Provider>;
}

/**
 * What a page puts in its sheet's menu, for as long as the page is shown: Bookmark and Overview
 * on a sura. The items are read on every render, so a bookmark kept shows kept at once.
 */
export function useSheetMenu(key: string, items: SheetMenuItem[]) {
  // The setter alone, which never changes, so a register updated does not run this again.
  const set = useContext(SheetMenuContext)?.set;
  const latest = useRef(items);
  latest.current = items;
  // The register is told of a change by what it would show: ids, titles, states.
  const shape = JSON.stringify(
    items.map((i) => [i.id, i.title, i.subtitle ?? "", i.selected ?? false, i.disabled ?? false]),
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: the shape stands for the items
  useEffect(() => {
    if (!set) return;
    set(key, latest.current);
    return () => set(key, null);
  }, [set, key, shape]);
}

/**
 * The sheet's menu, one round glyph in its toolbar (the three dots), so the bar holds the way
 * to play, the chevron and the close alone: what the page registered (`useSheetMenu`), an item
 * that cannot act now drawn disabled, then Share, which closes the menu and shares the page
 * through the system's share sheet or copies its link and says so in a toast. Every sheet but
 * the chat's has one.
 */
export function SheetMenu({ title }: { title: string }) {
  const registry = useContext(SheetMenuContext);
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const { share, toast } = useShare(title);
  // A register updated goes to the end of the map, so the order is set here: the page's own
  // items, then Select verses, the way to act on several of them at once.
  const items = registry
    ? [...registry.items.entries()]
        .sort(([a], [b]) => Number(a === "select") - Number(b === "select"))
        .flatMap(([, list]) => list)
    : [];
  // Rendered as the sheet's `actions`, so it stands in the toolbar itself, not through the slot a
  // page's actions take (`PageSheetActions`).
  return (
    <>
      {/* The glyph button takes no ref; the menu hangs from the span around it. */}
      <span ref={anchor} className="inline-flex">
        <PageSheetButton
          aria-label="More"
          title="More"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <EllipsisGlyph />
        </PageSheetButton>
      </span>
      <Menu anchor={anchor} open={open} onClose={() => setOpen(false)} aria-label="More">
        <OptionList>
          {items.length ? (
            <OptionGroup>
              {items.map((item) => (
                <Option
                  key={item.id}
                  title={item.title}
                  {...(item.subtitle ? { subtitle: item.subtitle } : {})}
                  leading={item.glyph}
                  {...(item.selected ? { selected: true } : {})}
                  {...(item.disabled ? { disabled: true } : {})}
                  onClick={() => {
                    if (item.disabled) return;
                    setOpen(false);
                    item.onSelect();
                  }}
                />
              ))}
            </OptionGroup>
          ) : null}
          <OptionGroup>
            <Option
              title="Share"
              leading={<ShareGlyph aria-hidden />}
              onClick={() => {
                setOpen(false);
                void share();
              }}
            />
          </OptionGroup>
        </OptionList>
      </Menu>
      {toast}
    </>
  );
}
