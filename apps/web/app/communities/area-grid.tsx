"use client";

import { type GeometryTone, Grid } from "@ws/ui";
import type { ComponentProps } from "react";
import { CommunityTile } from "../../components/communities/community-tile";
import { VicinityTile } from "../../components/communities/vicinity-tile";
import type { PublicCommunity, Vicinity } from "../../lib/communities";
import { listedPlaces } from "../../lib/communities/vicinities";

/** The grid's columns: an area's page opens to four on a desk; a sheet keeps to two. */
type Columns = Pick<ComponentProps<typeof Grid>, "base" | "cols" | "lg">;
const PAGE_COLUMNS: Columns = { base: 2, cols: 3, lg: 4 };

/**
 * Places as the shelves' tiles in a grid, each filling its cell so a row's tiles stand at one
 * height whatever each holds. Those that share a vicinity stand as its one tile, which `shown`
 * holding any of them keeps; the rest stand where `shown` holds them. An area's page and the
 * sheet of every community set theirs with it, the sheet two to a row without the tiles' foot
 * pills, which a cell that narrow squeezed onto two lines. A place is found in the Communities
 * bar's search, on an area's page as on every other, so the grid keeps no field of its own.
 */
export function PlaceGrid({
  communities,
  shown = communities,
  tone,
  label,
  vicinities,
  near,
  own,
  columns = PAGE_COLUMNS,
  feet = true,
  named = false,
}: {
  /** Every place, for the vicinities they stand under. */
  communities: PublicCommunity[];
  /** The places the grid shows, of `communities`. */
  shown?: readonly PublicCommunity[];
  vicinities: readonly Vicinity[];
  tone: GeometryTone;
  label: string;
  near?: ReadonlySet<string> | undefined;
  own?: string | null | undefined;
  columns?: Columns;
  /** The tiles' foot pills (Selected, Nearby, a vicinity's places); off where a cell is too narrow. */
  feet?: boolean;
  /** Each tile says its country in place of its state, for an area of many countries. */
  named?: boolean;
}) {
  return (
    <Grid as="ul" {...columns} aria-label={label}>
      {listedPlaces(communities, vicinities)
        .filter((p) =>
          p.kind === "vicinity"
            ? p.members.some((c) => shown.includes(c))
            : shown.includes(p.community),
        )
        .map((p) =>
          p.kind === "vicinity" ? (
            <li key={p.vicinity.id} className="flex min-w-0 flex-col [&>*]:flex-1">
              <VicinityTile
                vicinity={p.vicinity}
                members={p.members}
                tone={tone}
                near={p.members.some((c) => near?.has(c.id))}
                yours={p.members.some((c) => c.id === own)}
                foot={feet}
              />
            </li>
          ) : (
            <li key={p.community.id} className="flex min-w-0 flex-col [&>*]:flex-1">
              <CommunityTile
                community={p.community}
                tone={tone}
                near={near?.has(p.community.id) ?? false}
                yours={p.community.id === own}
                foot={feet}
                named={named}
              />
            </li>
          ),
        )}
    </Grid>
  );
}
