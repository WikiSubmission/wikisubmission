"use client";

import { type GeometryTone, Grid, SearchField, Text, VStack } from "@ws/ui";
import { type ComponentProps, useState } from "react";
import { CommunityTile } from "../../components/communities/community-tile";
import { VicinityTile } from "../../components/communities/vicinity-tile";
import type { PublicCommunity, Vicinity } from "../../lib/communities";
import { holdsEvery, placeText, wordsOf } from "../../lib/communities/match";
import { listedPlaces } from "../../lib/communities/vicinities";

/** The grid's columns: an area's page opens to four on a desk; a sheet keeps to two. */
type Columns = Pick<ComponentProps<typeof Grid>, "base" | "cols" | "lg">;
const PAGE_COLUMNS: Columns = { base: 2, cols: 3, lg: 4 };

/**
 * Every place in an area as the shelves' tiles, as the suras' grid sets its posters: a field over
 * the grid finds them by city, state or region, country or name, each word typed somewhere in
 * them. Those that share a vicinity stand as its one tile, which a search for any of them finds.
 */
export function AreaGrid({
  communities,
  tone,
  label,
  vicinities,
  near,
  own,
  named = false,
}: {
  communities: PublicCommunity[];
  vicinities: readonly Vicinity[];
  tone: GeometryTone;
  label: string;
  /** The places within a drive of the reader's city, by id, each marked so. */
  near?: ReadonlySet<string> | undefined;
  /** The reader's own community, whose tile carries the check seal. */
  own?: string | null | undefined;
  /** Each tile says its country in place of its state, for an area of many countries. */
  named?: boolean;
}) {
  const [query, setQuery] = useState("");
  const words = wordsOf(query);
  const shown = words.length
    ? communities.filter((c) => holdsEvery(placeText(c), words))
    : communities;
  return (
    <VStack spacing="md">
      <VStack width="sheet" className="w-full">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="City, region or country"
          aria-label={`Find a community in ${label}`}
        />
      </VStack>
      {shown.length ? (
        <PlaceGrid
          communities={communities}
          shown={shown}
          tone={tone}
          label={label}
          vicinities={vicinities}
          near={near}
          own={own}
          named={named}
        />
      ) : (
        <Text color="secondary">No community matches.</Text>
      )}
    </VStack>
  );
}

/**
 * Places as the shelves' tiles in a grid, each filling its cell so a row's tiles stand at one
 * height whatever each holds. Those that share a vicinity stand as its one tile, which `shown`
 * holding any of them keeps; the rest stand where `shown` holds them. An area's page and the
 * sheet of every community set theirs with it, the sheet two to a row without the tiles' foot
 * pills, which a cell that narrow squeezed onto two lines.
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
