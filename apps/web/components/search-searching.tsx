import { Chip, Rail, SearchGlyph, VStack } from "@ws/ui";
import type { CSSProperties } from "react";
import { OverviewWriting } from "./ai-overview";

/** A place the search looks in, as its chip will name it once the search is in. */
export interface SearchingPlace {
  id: string;
  label: string;
  /** Once landed, how many it holds, where its chip will say so (Best matches). */
  count?: number | undefined;
  /** A set searched on its own, marked with the magnifier as its filter will be. */
  opens?: boolean;
}

/** The lines a placeholder result is drawn with: its name, then its words, each a share shorter. */
const LINES = [
  ["w-1/4", "w-full", "w-5/6"],
  ["w-1/3", "w-full", "w-3/4"],
  ["w-2/5", "w-11/12", "w-2/3"],
] as const;

/**
 * A search under way, as the app's Search shows it: the row of filters at once, each place being
 * searched a chip pulsing in turn, a wave across the row; once the search is in, each settles to
 * what its filter will say (Best matches its count, a body its magnifier) and a place that found
 * nothing leaves, so the row the results bring is the one already standing. Beneath it, three
 * results' cards with a light passing over their lines, and the overview's beside them on a wide
 * page, which the results and the overview take the place of. Said to a
 * screen reader by the status beside it, not by these.
 */
export function SearchingPlaces({ places, landed }: { places: SearchingPlace[]; landed: boolean }) {
  return (
    <div aria-hidden className="pointer-events-none">
      <div className="results-bar sheet-lead mb-md flex items-center gap-xs py-sm">
        <Rail className="flex-1 gap-xs">
          {places.map((p, i) => (
            <Chip
              key={p.id}
              tabIndex={-1}
              count={landed ? p.count : undefined}
              className={landed ? undefined : "searching-place"}
              style={{ "--place": i } as CSSProperties}
            >
              {p.label}
              {p.opens ? <SearchGlyph /> : null}
            </Chip>
          ))}
        </Rail>
      </div>
      <div className="results-layout">
        <div className="results-aside max-md:hidden">
          <OverviewWriting />
        </div>
        <VStack spacing="sm">
          {LINES.map((widths) => (
            <VStack key={widths.join(" ")} spacing="sm" className="card-surface rounded-card p-md">
              {widths.map((w, i) => (
                <span
                  key={w}
                  className={`skeleton block rounded-control ${i === 0 ? "h-icon-md" : "h-icon-sm"} ${w}`}
                />
              ))}
            </VStack>
          ))}
        </VStack>
      </div>
    </div>
  );
}
