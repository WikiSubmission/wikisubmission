import "server-only";

import {
  Breadcrumbs,
  CardLink,
  ChevronGlyph,
  EmptyState,
  Grid,
  HStack,
  MeasurePreview,
  MeasureTiles,
  Spacer,
  Text,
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
  toolsFor,
} from "../../../lib/dashboard/tools";
import { plural } from "../../../lib/format";
import { DashboardBody, DashboardHeader, groupIntro } from "./dashboard-header";
import { DashboardTrend } from "./dashboard-trend";
import { NeedList } from "./need-list";
import { OverviewFigure } from "./overview-figure";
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
  const state = await overviewState(viewer, only);
  const shown = only ? groups.filter((group) => group.id === only) : groups;
  const needs = only ? state.needs.filter((need) => need.group === only) : state.needs;
  const title = only ? (shown[0]?.title ?? OVERVIEW.title) : OVERVIEW.title;
  return (
    <TabMain>
      {only ? (
        <>
          <DashboardHeader
            title={title}
            heading={
              <Breadcrumbs
                heading="hero"
                items={[{ label: OVERVIEW.title, href: OVERVIEW.href }, { label: title }]}
              />
            }
            lede={groupIntro[only]}
          />
          <DashboardBody>
            <Attention needs={needs} />
            {shown.map((group) => (
              <Group key={group.id} id={`overview-${group.id}`} title="Sections">
                <GroupBody group={group} state={state} viewer={viewer} />
              </Group>
            ))}
          </DashboardBody>
        </>
      ) : (
        <OverviewSwitcher
          allNeeds={needs.length ? <Attention needs={needs} /> : null}
          groups={shown.map((group) => {
            const groupNeeds = needs.filter((need) => need.group === group.id);
            return {
              id: group.id,
              title: group.title,
              needs: groupNeeds.length ? (
                <Attention id={`overview-needs-${group.id}`} needs={groupNeeds} />
              ) : null,
              content: (
                <Group key={group.id} id={`overview-${group.id}`} title={group.title}>
                  <GroupBody group={group} state={state} viewer={viewer} />
                </Group>
              ),
            };
          })}
        />
      )}
    </TabMain>
  );
}

function Attention({
  needs,
  id = "overview-needs",
}: {
  needs: OverviewState["needs"];
  id?: string;
}) {
  if (!needs.length) return null;
  const title = "Needs attention";
  return (
    <Group
      id={id}
      title={title}
      mark={
        <Text as="span" font="caption">
          {plural(needs.length, "item", "items")}
        </Text>
      }
    >
      <NeedList label={title} needs={needs} />
    </Group>
  );
}

/**
 * One group: sections with figures first, then the remaining sections, each opening from its card.
 */
function GroupBody({
  group,
  state,
  viewer,
}: {
  group: DashboardGroup;
  state: OverviewState;
  viewer: Viewer;
}) {
  const charted = group.tabs.filter((tab) => state.insights[tab.id]);
  const plain = group.tabs.filter((tab) => !state.insights[tab.id]);
  return (
    <VStack spacing="md">
      {charted.length ? (
        <Grid cols={2} base={1}>
          {charted.map((tab) => (
            <SectionChart
              key={tab.id}
              tab={tab}
              href={toolsFor(viewer, tab.id)[0]?.href ?? tab.href}
              insight={state.insights[tab.id]}
            />
          ))}
        </Grid>
      ) : null}
      {plain.length ? (
        <Grid cols={2} base={1}>
          {plain.map((tab) => {
            const Glyph = GLYPH[tab.glyph];
            const pages = toolsFor(viewer, tab.id);
            return (
              <CardLink
                key={tab.id}
                href={pages[0]?.href ?? tab.href}
                className="flex min-w-0 items-center gap-sm"
              >
                <Glyph aria-hidden />
                <span className="flex min-w-0 flex-1 flex-col gap-xs">
                  <Text as="span" font="label">
                    {tab.title}
                  </Text>
                  {pages.length > 1 ? (
                    <Text as="span" font="caption" color="secondary">
                      {pages.map((page) => page.title).join(" · ")}
                    </Text>
                  ) : null}
                </span>
                <ChevronGlyph color="tertiary" aria-hidden className="shrink-0" />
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
function SectionChart({
  tab,
  href,
  insight,
}: {
  tab: Tab;
  href: string;
  insight: Insight | undefined;
}) {
  const Glyph = GLYPH[tab.glyph];
  if (!insight) return null;
  if (
    tab.id === "app-activity" ||
    tab.id === "members" ||
    tab.id === "ai" ||
    tab.id === "notifications"
  ) {
    return (
      <TrendCard
        href={href}
        tab={tab}
        value={insight.value}
        note={insight.note}
        context={insight.context}
        label={insight.label}
        bars={insight.bars}
      />
    );
  }
  return (
    <CardLink
      href={href}
      aria-label={`${tab.title}: ${insight.value}, ${insight.note}`}
      className="flex min-w-0 flex-col gap-md"
    >
      <OverviewFigure
        icon={<Glyph aria-hidden />}
        title={tab.title}
        value={insight.value}
        note={insight.note}
      />
      <div className="mt-auto min-w-0">
        {tab.id === "music" ? (
          insight.recent?.length ? (
            <VStack spacing="sm">
              {insight.recent.map((track) => (
                <HStack key={track.id} className="min-w-0" spacing="sm" alignment="baseline">
                  <Text as="span" font="label-sm" className="min-w-0 text-pretty">
                    {track.title}
                  </Text>
                  <Spacer />
                  <Text as="span" font="caption" className="shrink-0">
                    {track.detail}
                  </Text>
                </HStack>
              ))}
            </VStack>
          ) : (
            <EmptyState>No tracks yet.</EmptyState>
          )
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
          <DashboardTrend label={insight.label} bars={insight.bars} />
        )}
      </div>
    </CardLink>
  );
}
