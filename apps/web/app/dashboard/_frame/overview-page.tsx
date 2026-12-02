import "server-only";

import {
  Breadcrumbs,
  CardLink,
  Grid,
  HStack,
  MeasurePreview,
  MeasureTiles,
  Metric,
  Text,
  TrendLine,
  VStack,
} from "@ws/ui";
import type { Viewer } from "../../../lib/auth/server";
import { GLYPH } from "../../../lib/dashboard/glyphs";
import {
  type DashboardGroup,
  type DashboardGroupId,
  dashboardGroupsFor,
  OVERVIEW,
  type Tab,
} from "../../../lib/dashboard/tools";
import { NeedList } from "./need-list";
import { type Insight, type OverviewState, overviewState } from "./overview-reads";
import { OverviewSwitcher } from "./overview-switcher";
import { Group, TabMain } from "./tab-page";
import { TrendCard } from "./trend-card";

/**
 * The dashboard's front, whole or narrowed to one work group (the sidebar's group names open
 * each): what needs someone first, only when something does; then each group's sections, every
 * one with its pages a press away, and the ones with something to show on a card, one figure
 * with a view of its data (who joined, what was sent and asked each day, how far each language has
 * come, what the Library's works lack, where the communities are).
 */
export async function OverviewPage({
  viewer,
  only,
}: {
  viewer: Viewer;
  /** The one group shown; every group the viewer opens where none is named. */
  only?: DashboardGroupId;
}) {
  const groups = dashboardGroupsFor(viewer);
  const state = await overviewState(viewer);
  const shown = only ? groups.filter((group) => group.id === only) : groups;
  const needs = only ? state.needs.filter((need) => need.group === only) : state.needs;
  const title = only ? (shown[0]?.title ?? OVERVIEW.title) : OVERVIEW.title;
  return (
    <TabMain>
      <VStack spacing="lg" className="flex-1">
        <Breadcrumbs
          heading
          items={
            only
              ? [{ label: OVERVIEW.title, href: OVERVIEW.href }, { label: title }]
              : [{ label: title }]
          }
        />
        {only ? (
          <>
            {needs.length ? (
              <Group id="overview-needs" title="Needs someone">
                <NeedList label="Needs someone" needs={needs} />
              </Group>
            ) : null}
            {shown.map((group) => (
              <GroupBody key={group.id} group={group} state={state} />
            ))}
          </>
        ) : (
          <OverviewSwitcher
            allNeeds={
              needs.length ? (
                <Group id="overview-needs" title="Needs someone">
                  <NeedList label="Needs someone" needs={needs} />
                </Group>
              ) : null
            }
            groups={shown.map((group) => {
              const groupNeeds = needs.filter((need) => need.group === group.id);
              return {
                id: group.id,
                title: group.title,
                needs: groupNeeds.length ? (
                  <Group id={`overview-needs-${group.id}`} title="Needs someone">
                    <NeedList label="Needs someone" needs={groupNeeds} />
                  </Group>
                ) : null,
                content: (
                  <Group key={group.id} id={`overview-${group.id}`} title={group.title}>
                    <GroupBody group={group} state={state} />
                  </Group>
                ),
              };
            })}
          />
        )}
      </VStack>
    </TabMain>
  );
}

/**
 * One group: sections with figures first, then the remaining sections, each opening from its card.
 */
function GroupBody({ group, state }: { group: DashboardGroup; state: OverviewState }) {
  const charted = group.tabs.filter((tab) => state.insights[tab.id]);
  const plain = group.tabs.filter((tab) => !state.insights[tab.id]);
  return (
    <VStack spacing="md">
      {charted.length ? (
        <Grid cols={2} base={1}>
          {charted.map((tab) => (
            <SectionChart key={tab.id} tab={tab} insight={state.insights[tab.id]} />
          ))}
        </Grid>
      ) : null}
      {plain.length ? (
        <Grid cols={2} base={1}>
          {plain.map((tab) => {
            const Glyph = GLYPH[tab.glyph];
            return (
              <CardLink
                key={tab.id}
                href={tab.href}
                className="flex min-w-0 items-center gap-sm hover:bg-band"
              >
                <Glyph aria-hidden />
                <Text as="span" font="label">
                  {tab.title}
                </Text>
              </CardLink>
            );
          })}
        </Grid>
      ) : null}
    </VStack>
  );
}

/**
 * One section with something to show: a figure and a preview of its data, linked to the section.
 */
function SectionChart({ tab, insight }: { tab: Tab; insight: Insight | undefined }) {
  const Glyph = GLYPH[tab.glyph];
  if (!insight) return null;
  if (tab.id === "members" || tab.id === "ai" || tab.id === "notifications") {
    return (
      <TrendCard
        tab={tab}
        value={insight.value}
        note={insight.note}
        label={insight.label}
        bars={insight.bars}
        {...(insight.baseline !== undefined ? { baseline: insight.baseline } : {})}
      />
    );
  }
  return (
    <CardLink
      href={tab.href}
      aria-label={`${tab.title}: ${insight.value}, ${insight.note}`}
      className="flex min-w-0 flex-col gap-md hover:bg-band"
    >
      <HStack spacing="sm">
        <Glyph aria-hidden />
        <Text as="span" font="label">
          {tab.title}
        </Text>
      </HStack>
      <Metric value={insight.value} note={insight.note} />
      <div className="mt-auto min-w-0">
        {tab.id === "music" ? (
          <VStack spacing="sm">
            <Text font="caption">Recently added</Text>
            {insight.recent?.length ? (
              insight.recent.map((track) => (
                <HStack key={track.id} className="min-w-0 justify-between" spacing="sm">
                  <Text as="span" font="label-sm" className="min-w-0 truncate">
                    {track.title}
                  </Text>
                  <Text as="span" font="caption" className="shrink-0">
                    {track.detail}
                  </Text>
                </HStack>
              ))
            ) : (
              <Text font="subhead">No tracks yet.</Text>
            )}
          </VStack>
        ) : tab.id === "library" || tab.id === "quran" ? (
          <VStack spacing="sm">
            <MeasureTiles label={insight.label} bars={insight.bars} />
            {insight.latest ? (
              <Text font="caption" className="break-words">
                {insight.latest}
              </Text>
            ) : null}
          </VStack>
        ) : tab.id === "communities" ? (
          <MeasurePreview label={insight.label} bars={insight.bars} />
        ) : (
          <TrendLine label={insight.label} bars={insight.bars} />
        )}
      </div>
    </CardLink>
  );
}
