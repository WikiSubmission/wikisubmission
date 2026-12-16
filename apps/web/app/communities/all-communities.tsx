"use client";

import {
  Button,
  ChevronGlyph,
  Flag,
  type GeometryTone,
  HStack,
  SearchField,
  Segmented,
  SegmentedItem,
  Sheet,
  Text,
  VStack,
} from "@ws/ui";
import { useId, useState } from "react";
import { AreaCount } from "../../components/communities/fold-title";
import type { PublicCommunity, Vicinity } from "../../lib/communities";
import { areaFlag, type ListedArea, shownAreas } from "../../lib/communities/areas";
import { wordsOf } from "../../lib/communities/match";
import { listedPlaces } from "../../lib/communities/vicinities";
import { PlaceGrid } from "./area-grid";

/**
 * A row of more than this many tiles, twice what a desk shows at once, ends on See all, since
 * the rest of a long row is reached only by scrolling it.
 */
export const LONG = 6;

/** An area as the sheet lists it: as the page lists it, with its tone. */
export interface SheetArea extends ListedArea<PublicCommunity> {
  tone: GeometryTone;
}

/**
 * The footnote under a long row, on the communities page and the home alike: See all, a small
 * glass pill with a chevron, which raises one sheet of every community, whichever row it ends:
 * a field that finds one by city, region or name, All and each area as a choice beneath it, and
 * a section an area, its flag beside its title where it is one country's own, its places as a
 * grid (`PlaceGrid`, as an area's own page sets them). It opens on the area of the row it ended
 * (`focus`), as the app's sheet does. Two to a row, the tiles go without their foot pills
 * (Selected, Nearby, a vicinity's places), which a cell that narrow squeezed onto two lines.
 */
export function AllCommunities({
  areas,
  focus,
  vicinities,
  near,
  own,
}: {
  /** Every area in the reader's order, each with its places in the reader's order. */
  areas: readonly SheetArea[];
  /** The area of the row it ends, which the sheet opens on. */
  focus: string;
  vicinities: readonly Vicinity[];
  near?: ReadonlySet<string> | undefined;
  own?: string | null | undefined;
}) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string | null>(focus);
  const [query, setQuery] = useState("");
  const id = useId();
  const shown = shownAreas(areas, chosen, wordsOf(query));
  const raise = () => {
    setChosen(focus);
    setQuery("");
    setOpen(true);
  };
  return (
    <>
      <div>
        <Button variant="glass" size="small" onClick={raise}>
          See all
          <ChevronGlyph aria-hidden />
        </Button>
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title="Communities" anchor="top">
        <VStack spacing="lg">
          <VStack spacing="sm">
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="City, region or country"
              aria-label="Find a community"
            />
            {areas.length > 1 ? (
              <Segmented aria-label="Area">
                <SegmentedItem
                  as="button"
                  selected={chosen === null}
                  onClick={() => setChosen(null)}
                >
                  All
                </SegmentedItem>
                {areas.map((a) => (
                  <SegmentedItem
                    key={a.area || "elsewhere"}
                    as="button"
                    selected={chosen === a.area}
                    onClick={() => setChosen(a.area)}
                  >
                    {a.title}
                  </SegmentedItem>
                ))}
              </Segmented>
            ) : null}
          </VStack>
          {shown.length ? (
            shown.map((a) => {
              const flag = areaFlag(a);
              const heading = `${id}-${a.area || "elsewhere"}`;
              return (
                <VStack
                  key={a.area || "elsewhere"}
                  as="section"
                  spacing="sm"
                  aria-labelledby={heading}
                >
                  <HStack spacing="xs">
                    {/* The title names the country, so the flag says nothing more to a screen reader. */}
                    {flag ? <Flag country={flag} name="" /> : null}
                    <Text
                      as="h3"
                      id={heading}
                      font="heading"
                      className="flex min-w-0 flex-1 items-baseline gap-xs"
                    >
                      <span className="min-w-0">{a.title}</span>
                      <AreaCount font="heading" count={listedPlaces(a.rows, vicinities).length} />
                    </Text>
                  </HStack>
                  <PlaceGrid
                    communities={areas.find((all) => all.area === a.area)?.rows ?? a.rows}
                    shown={a.rows}
                    tone={a.tone}
                    label={a.title}
                    vicinities={vicinities}
                    near={near}
                    own={own}
                    columns={{ base: 2, cols: 2 }}
                    feet={false}
                    named={!a.country}
                  />
                </VStack>
              );
            })
          ) : (
            <Text color="secondary">No community matches.</Text>
          )}
        </VStack>
      </Sheet>
    </>
  );
}
