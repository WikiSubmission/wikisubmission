"use client";

import { topSheetBody } from "@ws/reader";
import { CheckGlyph, Chip, Menu, Option, OptionList, Rail, SearchGlyph, SortGlyph } from "@ws/ui";
import { createContext, useCallback, useEffect, useRef, useState } from "react";

/** How a set of word matches is ordered: the closest first, or as they stand in the book. */
export type ResultOrder = "relevance" | "verse";

const ORDERS: Record<ResultOrder, string> = { relevance: "Relevance", verse: "Verse order" };
const ORDER_NOTES: Record<ResultOrder, string> = {
  relevance: "The closest matches first",
  verse: "As they stand in the Quran",
};

/**
 * One set a reader can show: its id, its name, how many it holds where that is said (Best
 * matches), and whether it is a way into a set of its own (`opens`), marked with a magnifier that
 * turns to a filled check once chosen.
 */
export interface FilterOption {
  id: string;
  label: string;
  count?: number | undefined;
  opens?: boolean;
}

/** Back to the top of what scrolls, the sheet on top or else the page, so a set starts at its first result. */
function toTop() {
  (topSheetBody() ?? window).scrollTo({ top: 0, behavior: "smooth" });
}

/**
 * A row of filters pinned where it is read (`.results-bar`: under the navbar on a page, at the top
 * of the reader's sheet), with the place it stood before it (`.results-anchor`), so a set chosen
 * from past the row lands with its results just under it. Only from past it: a reader still above
 * the row is left where they are. At once, since a smooth scroll over results being replaced
 * stutters.
 */
export function usePinnedFilters() {
  const anchor = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLElement>(null);
  const land = useCallback(() => {
    const at = anchor.current;
    const bar = row.current;
    if (!at || !bar) return;
    if (at.getBoundingClientRect().top < bar.getBoundingClientRect().top - 1)
      at.scrollIntoView({ behavior: "instant", block: "start" });
  }, []);
  return { anchor, row, land };
}

/**
 * Where a page's header holds the filters (`FiltersSlot`): the results draw them there, under the
 * query, where the page has one, and pinned over themselves where it has none (the reader's sheet).
 */
const FILTERS_SLOT = "results-filters";

/** The header's place for a search's filters; nothing while there are none. */
export function FiltersSlot() {
  return <div id={FILTERS_SLOT} className="empty:hidden" />;
}

/** The header's slot once the page is in, or null where the page has none. */
export function useFiltersSlot(): HTMLElement | null {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setSlot(document.getElementById(FILTERS_SLOT)), []);
  return slot;
}

/**
 * The set chosen and the order, handed from the search that shows the filters to the word matches
 * beneath it, which then draw none of their own.
 */
export const ResultFilterContext = createContext<{ filter: string; order: ResultOrder } | null>(
  null,
);

/**
 * The sets of a search as one row of chips, one shown at a time: only those that hold something,
 * Best matches with its count and each other set with a magnifier after its name, which turns to a
 * filled check when it is the one chosen, the chosen chip marked. There is no All: a search shows its best matches
 * first, and each other set is a choice of its own. The order sits at the row's trailing end while
 * a set of word matches is shown, named, opening a small menu of the two orders; it is a setting,
 * not a narrowing, so it is never marked as selected. Either choice goes back to the top, or
 * `onBack` says where the set starts instead.
 */
export function ResultFilters({
  options,
  value,
  onChange,
  order,
  onOrder,
  showOrder,
  onBack = toTop,
}: {
  options: FilterOption[];
  value: string;
  onChange: (id: string) => void;
  order: ResultOrder;
  onOrder: (order: ResultOrder) => void;
  showOrder: boolean;
  /** Brings the start of the chosen set into view; the top of what scrolls without it. */
  onBack?: () => void;
}) {
  const [sorting, setSorting] = useState(false);
  const control = useRef<HTMLSpanElement>(null);
  return (
    <>
      <Rail role="group" aria-label="Show" className="flex-1 gap-xs">
        {options.map((o) => (
          <Chip
            key={o.id}
            aria-pressed={value === o.id}
            selected={value === o.id}
            count={o.count}
            onClick={() => {
              onChange(o.id);
              onBack();
            }}
          >
            {o.label}
            {o.opens ? (
              <span aria-hidden className="filter-mark" data-chosen={value === o.id}>
                <SearchGlyph className="filter-mark-open" />
                <CheckGlyph filled className="filter-mark-chosen" />
              </span>
            ) : null}
          </Chip>
        ))}
      </Rail>
      {showOrder ? (
        <>
          <span ref={control} className="inline-flex shrink-0">
            <Chip
              onClick={() => setSorting((s) => !s)}
              aria-label={`Order: ${ORDERS[order]}`}
              aria-haspopup="dialog"
              aria-expanded={sorting}
            >
              <SortGlyph />
              {ORDERS[order]}
            </Chip>
          </span>
          <Menu
            anchor={control}
            open={sorting}
            onClose={() => setSorting(false)}
            aria-label="Order"
          >
            <OptionList>
              {(Object.keys(ORDERS) as ResultOrder[]).map((o) => (
                <Option
                  key={o}
                  title={ORDERS[o]}
                  subtitle={ORDER_NOTES[o]}
                  selected={order === o}
                  onClick={() => {
                    onOrder(o);
                    setSorting(false);
                    onBack();
                  }}
                />
              ))}
            </OptionList>
          </Menu>
        </>
      ) : null}
    </>
  );
}
