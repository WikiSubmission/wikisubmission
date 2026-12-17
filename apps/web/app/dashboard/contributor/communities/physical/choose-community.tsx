"use client";

import { site } from "@ws/site";
import {
  Button,
  EmptyState,
  FieldDialog,
  GlyphButton,
  HStack,
  Option,
  OptionHeading,
  OptionList,
  TextLink,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { Fragment, type ReactNode, useState, useTransition } from "react";
import { NearYou } from "../../../../../components/communities/community-tile";
import { YOUR_COMMUNITY } from "../../../../../content/communities";
import { byState, choiceTitle, choiceWhere } from "../../../../../lib/communities/choices";
import { holdsEvery, wordsOf } from "../../../../../lib/communities/match";
import {
  byNearness,
  countryNear,
  type Here,
  nearFirst,
  nearIds,
} from "../../../../../lib/communities/near";
import { countryName } from "../../../../../lib/communities/time";
import type { CommunityChoice } from "../../../../../lib/dashboard/communities";
import { tried } from "../../../../../lib/dashboard/refusals";
import { DashboardSearch } from "../../../_frame/dashboard-search";
import { setMember } from "../../../_frame/member-actions";

/** A community choice as nearness reads it: its id and where it stands. */
const placed = (c: CommunityChoice) => ({ ...c, id: c.value });

/**
 * The way to say which community is yours, or to change or leave it, as the app's community step
 * chooses: a button that opens the field dialog over a search field and the communities, each
 * under its region, the person's own region first and then by how near each stands to `here` (the
 * city they keep), those within a drive leading their region with the Nearby pill, nearest first,
 * and the rest by state, then city, a vicinity's places together (`byState`). None comes
 * first while there is a community to leave. Words that find nothing say the place is not listed
 * yet, with the way to write to us to add it. A save sets the community on the viewer's profile, as
 * the account page does, and redraws the page on it.
 */
export function ChooseCommunity({
  viewer,
  value,
  label,
  choices,
  here = null,
  glyph,
}: {
  viewer: string;
  /** The community the viewer has now, or "" for none. */
  value: string;
  /** The button's words: "Choose your community", "Change". */
  label: string;
  /** Every community by name with its area, None first where there is one to leave. */
  choices: ReadonlyArray<CommunityChoice>;
  /** The city the viewer keeps, which orders the communities by nearness; none, the areas' order. */
  here?: Here | null | undefined;
  /**
   * The button as a glyph alone on the glass, its words its label, as a page's header sets its
   * own actions (a community's page, the plus that makes it yours).
   */
  glyph?: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState(value);
  const [query, setQuery] = useState("");
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const none = choices.find((c) => !c.value);
  const all = choices.filter((c) => c.value).map(placed);
  const words = wordsOf(query);
  const near = new Set(nearIds(all, here));
  // The choices come in the areas' order, so each area's rows are gathered as they come, then
  // ordered for the viewer, and kept to those holding every word typed.
  const regions = byNearness(
    [...new Set(all.map((c) => c.area))].map((area) => ({
      area,
      rows: all.filter((c) => c.area === area),
    })),
    { here, own: value, country: countryNear(all, here, null) },
  )
    .map((g) => ({
      area: g.area,
      title: g.rows[0]?.areaTitle || "Elsewhere",
      // Those within a drive first, nearest first; then the rest as a reader scans them
      // (`byState`), rather than by a distance they cannot see.
      rows: nearFirst(byState(g.rows), here).filter((c) =>
        holdsEvery(
          [c.label, c.locality, c.region, countryName(c.country), c.country, c.areaTitle].join(" "),
          words,
        ),
      ),
    }))
    .filter((g) => g.rows.length);
  const row = (c: CommunityChoice) => (
    <Option
      key={c.value || "none"}
      title={
        c.value ? (
          <HStack as="span" spacing="xs" wrap className="inline-flex">
            {choiceTitle(c)}
            {near.has(c.value) ? <NearYou /> : null}
          </HStack>
        ) : (
          c.label
        )
      }
      subtitle={c.value ? choiceWhere(c) || undefined : undefined}
      destructive={!c.value}
      selected={chosen === c.value}
      disabled={pending}
      onClick={() => setChosen(c.value)}
    />
  );
  const show = () => {
    setChosen(value);
    setQuery("");
    setWhy(null);
    setOpen(true);
  };
  return (
    <>
      {glyph ? (
        <GlyphButton variant="glass" aria-label={label} title={label} onClick={show}>
          {glyph}
        </GlyphButton>
      ) : (
        <Button onClick={show}>{label}</Button>
      )}
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title={YOUR_COMMUNITY.title}
        canSave={chosen !== value}
        busy={pending}
        error={why}
        onSave={() =>
          start(async () => {
            const error = await tried(setMember(viewer, "community_id", chosen));
            if (error) setWhy(error);
            else {
              setOpen(false);
              router.refresh();
            }
          })
        }
      >
        <VStack spacing="md">
          <DashboardSearch
            value={query}
            onChange={setQuery}
            placeholder={YOUR_COMMUNITY.search}
            aria-label={YOUR_COMMUNITY.search}
            // The dialog is a form, and Return in the field searches rather than saves.
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
          />
          {regions.length ? (
            <OptionList aria-label="Communities">
              {/* Leaving one's community undoes a choice, so it is offered only while there is one. */}
              {none && value && !words.length ? row(none) : null}
              {regions.map((g) => (
                <Fragment key={g.area || "elsewhere"}>
                  <OptionHeading>{g.title}</OptionHeading>
                  {g.rows.map(row)}
                </Fragment>
              ))}
            </OptionList>
          ) : (
            <EmptyState
              action={
                <TextLink href={`mailto:${site.contact}`} font="subhead">
                  {YOUR_COMMUNITY.write}
                </TextLink>
              }
            >
              {words.length ? YOUR_COMMUNITY.notListed(query.trim()) : YOUR_COMMUNITY.empty}
            </EmptyState>
          )}
        </VStack>
      </FieldDialog>
    </>
  );
}
