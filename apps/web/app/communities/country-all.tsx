"use client";

import { Button, ChevronGlyph, type GeometryTone, Sheet } from "@ws/ui";
import { useState } from "react";
import type { PublicCommunity, Vicinity } from "../../lib/communities";
import { AreaGrid } from "./area-grid";

/**
 * A row of more than this many tiles, twice what a desk shows at once, ends on See all, since
 * the rest of a long row is reached only by scrolling it.
 */
export const LONG = 6;

/**
 * The footnote under a country's long row, and under an area's on the home: See all, a small glass pill with a chevron, which
 * raises a sheet of every one of them as a grid under a field that finds one by city,
 * region or name (`AreaGrid`, as an area's own page sets them), since a row past a few tiles
 * hides more than it shows. Two to a row, the tiles go without their foot pills (Selected,
 * Nearby, a vicinity's places), which a cell that narrow squeezed onto two lines.
 */
export function CountryAll({
  name,
  rows,
  tone,
  vicinities,
  near,
  own,
  named = false,
}: {
  name: string;
  rows: PublicCommunity[];
  tone: GeometryTone;
  vicinities: readonly Vicinity[];
  near?: ReadonlySet<string> | undefined;
  own?: string | null | undefined;
  /** Each tile says its country in place of its state, as the row's cards do. */
  named?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div>
        <Button variant="glass" size="small" onClick={() => setOpen(true)}>
          See all
          <ChevronGlyph aria-hidden />
        </Button>
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title={name} anchor="top">
        <AreaGrid
          communities={rows}
          tone={tone}
          label={name}
          vicinities={vicinities}
          near={near}
          own={own}
          columns={{ base: 2, cols: 2 }}
          feet={false}
          named={named}
        />
      </Sheet>
    </>
  );
}
