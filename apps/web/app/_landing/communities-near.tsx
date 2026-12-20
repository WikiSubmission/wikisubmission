"use client";

import { site } from "@ws/site";
import {
  Footnotes,
  type GeometryTone,
  Segmented,
  SegmentedItem,
  Shelf,
  TextLink,
  VStack,
} from "@ws/ui";
import { type ReactNode, useState } from "react";
import { CommunityTile } from "../../components/communities/community-tile";
import { AreaSentence, FoldTitle } from "../../components/communities/fold-title";
import { VicinityTile } from "../../components/communities/vicinity-tile";
import {
  COMMUNITIES_FULL_LIST,
  COMMUNITIES_GROWING,
  COMMUNITIES_WRITE,
} from "../../content/communities";
import type { PublicCommunity, Vicinity } from "../../lib/communities";
import { areaHref } from "../../lib/communities/areas";
import { byNearness, countryNear, homeArea, nearFirst, ownFirst } from "../../lib/communities/near";
import { useHere } from "../../lib/communities/use-here";
import { useViewpoint } from "../../lib/communities/use-viewpoint";
import { listedPlaces } from "../../lib/communities/vicinities";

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
}: {
  areas: HomeArea[];
  /** The wider places communities share: those that share one stand as its one tile. */
  vicinities: readonly Vicinity[];
  areaCountries: ReadonlyArray<{ id: string; countries: readonly string[] }>;
  /** The groups online as their list, drawn on the server; null where there are none. */
  online: ReactNode;
}) {
  // The page is built ahead for everyone, so where the reader is comes once it is in the browser.
  const { here: kept, signedIn, own, country } = useViewpoint();
  const here = useHere(kept, signedIn);
  const [kind, setKind] = useState<"physical" | "online">("physical");
  // Each choice draws its rows anew, so their cards rise in again.
  const [turn, setTurn] = useState(0);
  // The areas the reader opened or folded, each as they left it, so one opened by hand stays open
  // when a city chosen after makes it the area that starts open.
  const [turned, setTurned] = useState<ReadonlyMap<string, boolean>>(new Map());
  const fold = (area: string, open: boolean) => setTurned((was) => new Map(was).set(area, open));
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
      {online ? (
        <Segmented aria-label="Communities" size="large" className="self-start">
          <SegmentedItem
            as="button"
            selected={kind === "physical"}
            onClick={() => choose("physical")}
          >
            Physical
          </SegmentedItem>
          <SegmentedItem as="button" selected={kind === "online"} onClick={() => choose("online")}>
            Online
          </SegmentedItem>
        </Segmented>
      ) : null}
      {kind === "online" && online ? (
        <div key={`online-${turn}`}>{online}</div>
      ) : (
        <VStack
          key={`physical-${turn}`}
          spacing="lg"
          {...(turn ? { className: "shelf-arrive" } : {})}
        >
          {ordered.map((g) => {
            const open = turned.get(g.area) ?? (home === null || home === g.area);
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
                  onToggle={() => fold(g.area, !open)}
                  summary={
                    <AreaSentence
                      communities={rows}
                      country={g.country}
                      {...(g.area ? { href: areaHref(g.area) } : {})}
                    />
                  }
                >
                  {g.title}
                </FoldTitle>
                <VStack id={id} spacing="sm" hidden={!open}>
                  <Shelf label={g.title} size="large" className="place-shelf">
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

function Growing() {
  return (
    <Footnotes
      numbered={false}
      items={[
        COMMUNITIES_GROWING,
        <>
          Read the{" "}
          <TextLink href={site.listings} font="caption">
            {COMMUNITIES_WRITE.standard}
          </TextLink>
          .{" "}
          <TextLink href={`mailto:${site.contact}`} font="caption">
            {COMMUNITIES_WRITE.write}
          </TextLink>{" "}
          to add yours.
        </>,
        <TextLink key="directory" href="/communities" font="caption">
          {COMMUNITIES_FULL_LIST}
        </TextLink>,
      ]}
    />
  );
}
