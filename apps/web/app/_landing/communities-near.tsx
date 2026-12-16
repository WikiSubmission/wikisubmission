"use client";

import { site } from "@ws/site";
import {
  type GeometryTone,
  GlyphButton,
  HStack,
  SearchGlyph,
  Segmented,
  SegmentedItem,
  Shelf,
  Spacer,
  Text,
  TextLink,
  VStack,
} from "@ws/ui";
import { type ReactNode, useState } from "react";
import { openCommunitiesSearch } from "../../components/communities/communities-search";
import { CommunityTile } from "../../components/communities/community-tile";
import { AreaSentence, FoldTitle } from "../../components/communities/fold-title";
import { VicinityTile } from "../../components/communities/vicinity-tile";
import { COMMUNITIES_FULL_LIST, COMMUNITIES_GROWING } from "../../content/communities";
import type { PublicCommunity, Vicinity } from "../../lib/communities";
import { areaHref } from "../../lib/communities/areas";
import { byNearness, countryNear, homeArea, nearFirst, ownFirst } from "../../lib/communities/near";
import type { CommunityEntry } from "../../lib/communities/search-entries";
import { areaSummary, placed } from "../../lib/communities/summary";
import { countryName } from "../../lib/communities/time";
import { useHere } from "../../lib/communities/use-here";
import { useViewpoint } from "../../lib/communities/use-viewpoint";
import { listedPlaces } from "../../lib/communities/vicinities";
import { AllCommunities, LONG } from "../communities/all-communities";

/**
 * An area as the home lists it: its id, title, tone, its places kept together, and whether it is
 * one country's own (`areaIsCountry`).
 */
export interface HomeArea {
  area: string;
  title: string;
  tone: GeometryTone;
  rows: PublicCommunity[];
  country: boolean;
}

/**
 * The communities as the app's Explore shows them: Physical or Online as chips where there are
 * groups online, the search of the places at the row's end, then for the places every area in the
 * reader's order (`byNearness`). Their own area (the one holding their community, else the one
 * their country falls in) shows its places as a row of tiles, their community first, then those
 * within a drive, nearest first, then the rest in the order a keeper set; every other area is its name and chevron, which opens it, so the row is about where
 * they are. Where nothing places them every area keeps its row. In an area of many countries
 * (Europe) each card says its country in place of its state, as the communities' page has it.
 */
export function CommunitiesNear({
  areas,
  vicinities,
  areaCountries,
  online,
  entries,
}: {
  areas: HomeArea[];
  /** The wider places communities share: those that share one stand as its one tile. */
  vicinities: readonly Vicinity[];
  areaCountries: ReadonlyArray<{ id: string; countries: readonly string[] }>;
  /** The groups online as their list, drawn on the server; null where there are none. */
  online: ReactNode;
  entries: CommunityEntry[];
}) {
  // The page is built ahead for everyone, so where the reader is comes once it is in the browser.
  const { here: kept, signedIn, own, country } = useViewpoint();
  const here = useHere(kept, signedIn);
  const [kind, setKind] = useState<"physical" | "online">("physical");
  // Each choice draws its rows anew, so their cards rise in again.
  const [turn, setTurn] = useState(0);
  // The areas the reader has turned from where they start, as the communities' page keeps them.
  const [turned, setTurned] = useState<ReadonlySet<string>>(new Set());
  const fold = (area: string) =>
    setTurned((was) => {
      const next = new Set(was);
      if (!next.delete(area)) next.add(area);
      return next;
    });
  const all = areas.flatMap((a) => a.rows);
  const viewpoint = { here, own, country: countryNear(all, here, country) };
  const ordered = byNearness(areas, viewpoint);
  const home = homeArea(ordered, areaCountries, viewpoint);
  // Every area as the sheet under a long row lists it, each in the order its row has it.
  const listed = ordered.map((g) => ({
    ...g,
    rows: ownFirst(nearFirst(g.rows, here, { country: viewpoint.country }), own),
  }));
  const choose = (next: typeof kind) => {
    if (next === kind) return;
    setKind(next);
    setTurn((n) => n + 1);
  };
  return (
    // The areas a step under the switch, as far as each stands under the one before, as the
    // app's Explore sets them.
    <VStack spacing="lg">
      {/* The whole row's width, so the search stands at its trailing edge. */}
      <HStack spacing="sm" className="w-full">
        {/* The same switch as the communities' own page, as buttons since the choice is here. */}
        {online ? (
          <Segmented aria-label="Communities" size="large">
            <SegmentedItem
              as="button"
              selected={kind === "physical"}
              onClick={() => choose("physical")}
            >
              Physical
            </SegmentedItem>
            <SegmentedItem
              as="button"
              selected={kind === "online"}
              onClick={() => choose("online")}
            >
              Online
            </SegmentedItem>
          </Segmented>
        ) : null}
        <Spacer />
        <GlyphButton
          variant="glass"
          aria-label="Search communities"
          onClick={() => openCommunitiesSearch(entries)}
        >
          <SearchGlyph />
        </GlyphButton>
      </HStack>
      {kind === "online" && online ? (
        <div key={`online-${turn}`}>{online}</div>
      ) : (
        <VStack
          key={`physical-${turn}`}
          spacing="lg"
          {...(turn ? { className: "shelf-arrive" } : {})}
        >
          {ordered.map((g) => {
            const opens = home === null || home === g.area;
            const open = turned.has(g.area) ? !opens : opens;
            const id = `home-area-${g.area || "elsewhere"}`;
            const rows = listed.find((l) => l.area === g.area)?.rows ?? g.rows;
            // Those that share a vicinity stand as its one tile, as the communities' page has
            // them, where the first of them in the reader's order would.
            const places = listedPlaces(rows, vicinities);
            return (
              <VStack key={g.area || "elsewhere"} spacing="md">
                <FoldTitle
                  as="h3"
                  id={`${id}-title`}
                  controls={id}
                  open={open}
                  onToggle={() => fold(g.area)}
                  count={places.length}
                  summary={
                    <AreaSentence
                      // Each community by its own name, never the vicinity a tile gathers it
                      // under. An area of many countries says each one's country in brackets.
                      summary={areaSummary(
                        rows.map((c) =>
                          g.country ? c.name : placed(c.name, countryName(c.country)),
                        ),
                      )}
                      {...(g.area ? { href: areaHref(g.area) } : {})}
                    />
                  }
                >
                  {g.title}
                </FoldTitle>
                <VStack id={id} spacing="sm" hidden={!open}>
                  <Shelf label={g.title} size="extraLarge">
                    {places.map((p) =>
                      p.kind === "vicinity" ? (
                        <VicinityTile
                          key={p.vicinity.id}
                          vicinity={p.vicinity}
                          members={p.members}
                          tone={g.tone}
                          yours={p.members.some((c) => c.id === own)}
                        />
                      ) : (
                        <CommunityTile
                          key={p.community.id}
                          community={p.community}
                          tone={g.tone}
                          yours={p.community.id === own}
                          named={!g.country}
                        />
                      ),
                    )}
                  </Shelf>
                  {places.length > LONG ? (
                    <AllCommunities
                      areas={listed}
                      focus={g.area}
                      vicinities={vicinities}
                      own={own}
                    />
                  ) : null}
                </VStack>
              </VStack>
            );
          })}
          <Growing />
        </VStack>
      )}
    </VStack>
  );
}

/**
 * Under the last area: the list grows and more is coming for communities, the way to add one, and
 * the way to every one on the Communities page.
 */
function Growing() {
  const [before, link, after] = COMMUNITIES_GROWING;
  return (
    <Text font="caption" width="reading">
      {before}{" "}
      <TextLink href={`mailto:${site.contact}`} font="caption">
        {link}
      </TextLink>{" "}
      {after}{" "}
      <TextLink href="/communities" font="caption">
        {COMMUNITIES_FULL_LIST}
      </TextLink>
    </Text>
  );
}
