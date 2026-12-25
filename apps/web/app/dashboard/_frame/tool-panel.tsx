"use client";

import { atLeast, type Role } from "@ws/db";
import {
  Breadcrumbs,
  CheckGlyph,
  ChevronGlyph,
  EyeGlyph,
  GlyphLink,
  Hint,
  HStack,
  Pill,
  Segmented,
  SegmentedItem,
  Text,
  VStack,
} from "@ws/ui";
import { useSearchParams } from "next/navigation";
import {
  createContext,
  Fragment,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useState,
} from "react";
import { BarTrail, type TrailStep } from "../../../components/bar-trail";
import { useViewer } from "../../../lib/auth/viewer";
import { CONCERNS, isConcern } from "../../../lib/dashboard/contributions";
import { roleLabel } from "../../../lib/dashboard/roles";
import {
  dashboardGroupForTab,
  hasWork,
  type Level,
  levelAt,
  OVERVIEW,
  type Tool,
  tabAt,
  tabHasPages,
  toolAt,
  toolsFor,
} from "../../../lib/dashboard/tools";
import { DashboardBody, DashboardHeader, sectionIntro, sectionPublic } from "./dashboard-header";
import { CarryEditAccess, useEditAccess, useGateDepth } from "./edit-access";
import { useDashboardAccess, useDashboardPath } from "./frame";
import type { Named } from "./sheet-frame";

const RecordContext = createContext<(named: Named | null) => void>(() => {});

/** By which a sheet tells the panel the record it holds, so the trail ends on its name. */
export const useRecordCrumb = () => useContext(RecordContext);

/** One mark at the trail's trailing end, and whether it says the part is read only. */
interface Aside {
  node: ReactNode;
  /** A part's edit access (`EditGate`): the deepest gate's alone is shown. */
  gate?: Gate | undefined;
}

/**
 * A part's edit access as its gate reports it: how deep the gate is, whether the viewer may only
 * read here, the concern it guards, and the part itself where it is one record or scope
 * ("Tucson", "Australia"), so the eye can say what the viewer's own access covers.
 */
export interface Gate {
  depth: number;
  readOnly: boolean;
  concern?: string | undefined;
  part?: string | undefined;
  /** Whether Request to edit stands at the trail's end, so the eye can point to it. */
  asks?: boolean | undefined;
}

const AsideContext = createContext<(id: string, aside: Aside | null) => void>(() => {});

/**
 * A mark at the trailing end of the panel's trail, set by a tool's page: the Pill that says which
 * backend the tool is on, a tool's Add, or a part's edit access (`gate`), where the deepest gate on
 * the page speaks for it. Renders nothing itself and clears the mark as it leaves.
 */
export function TrailAside({ children, gate }: { children: ReactNode; gate?: Gate | undefined }) {
  const set = useContext(AsideContext);
  const id = useId();
  const depth = gate?.depth;
  const readOnly = gate?.readOnly;
  const concern = gate?.concern;
  const part = gate?.part;
  const asks = gate?.asks;
  // The mark renders in the panel's head, so it takes the access of the gate it was set under.
  const editable = useEditAccess();
  const gateDepth = useGateDepth();
  useEffect(() => {
    set(id, {
      // An access with nothing to press draws nothing, so no empty row of tools is kept for it.
      node: children ? (
        <CarryEditAccess editable={editable} depth={gateDepth}>
          {children}
        </CarryEditAccess>
      ) : null,
      gate:
        depth === undefined
          ? undefined
          : { depth, readOnly: readOnly ?? false, concern, part, asks },
    });
    return () => set(id, null);
  }, [children, depth, readOnly, concern, part, asks, editable, gateDepth, id, set]);
  return null;
}

const listed = new Intl.ListFormat("en", { style: "long", type: "conjunction" });

/**
 * What the viewer edits here, in one or two sentences from their own grants: everything for a
 * developer and above; on a page a gate guards, the parts of its concern they hold ("You edit
 * Communities: United States and Tucson."), and whether that covers the record or scope in front
 * of them ("Not Sydney. Request to edit beside the title."); on a page no gate guards, the role alone.
 */
function accessWords(
  viewer: { role: Role; grants: ReadonlyArray<{ concern: string; scope: string; title: string }> },
  tool: Tool,
  gate: Gate | undefined,
): string {
  const role = roleLabel(viewer.role);
  if (tool.changes && !atLeast(viewer.role, tool.changes)) return `Your role is ${role}.`;
  const concern = gate?.concern;
  if (!concern || atLeast(viewer.role, "developer"))
    return gate?.readOnly ? `You view this as ${role}.` : "";
  const title = isConcern(concern) ? CONCERNS[concern].title : concern;
  const held = viewer.grants.filter((g) => g.concern === concern);
  const ask = gate?.asks ? " Request to edit beside the title." : "";
  if (!held.length) return `You have no permission to edit ${title}.${ask}`;
  if (held.some((g) => g.scope === "")) return `You edit all of ${title}.`;
  const names = held.map((g) =>
    g.title.startsWith(`${title}, `) ? g.title.slice(title.length + 2) : g.title,
  );
  const yours = `You edit ${title}: ${listed.format(names)}.`;
  if (!gate?.part) return gate?.readOnly ? `${yours} Adding takes a whole area.` : yours;
  if (gate.readOnly) return `${yours} Not ${gate.part}.${ask}`;
  return names.includes(gate.part) ? yours : `${yours} That covers ${gate.part}.`;
}

/**
 * What the viewer may do on a tool, as an eye at the trailing end of the trail, opening on
 * hover, focus or a tap: whether they may view and edit it or view it only, and what exactly they
 * edit here (`accessWords`), from their grants and the page's deepest gate. A page every member
 * opens goes without it, as does every page until who is signed in is known.
 */
function Access({ tool, gate }: { tool: Tool; gate: Gate | undefined }) {
  const { viewer } = useViewer();
  if (!viewer || (!tool.changes && !gate && atLeast("member", tool.minimum))) return null;
  const readOnly = gate?.readOnly ?? false;
  const edits = !readOnly && (!tool.changes || atLeast(viewer.role, tool.changes));
  const state = edits ? "Can view and edit" : "Can view only";
  const view =
    tool.grant && isConcern(tool.grant)
      ? `${roleLabel(tool.minimum)} or higher, or permission for ${CONCERNS[tool.grant].title}`
      : `${roleLabel(tool.minimum)} or higher`;
  const concern = gate?.concern;
  const edit =
    concern && isConcern(concern)
      ? `${roleLabel("developer")} or higher, or permission for ${CONCERNS[concern].title}`
      : `${roleLabel(tool.changes ?? tool.minimum)} or higher`;
  const words = accessWords(viewer, tool, gate);
  return (
    <Hint
      glyph={<EyeGlyph aria-hidden color="tertiary" />}
      // The eye itself ends where the page does, rather than the room a finger needs around it.
      className="justify-end"
      label={[`${state}. View: ${view}. Edit: ${edit}.`, words].filter(Boolean).join(" ")}
    >
      <VStack spacing="xs" alignment="leading">
        <Pill tone={edits ? "success" : "quiet"}>
          {edits ? <CheckGlyph aria-hidden /> : <EyeGlyph aria-hidden />}
          {state}
        </Pill>
        <Text font="subhead">
          <strong>View</strong> · {view}
        </Text>
        <Text font="subhead">
          <strong>Edit</strong> · {edit}
        </Text>
        {words ? (
          <Text font="caption" color="secondary">
            {words}
          </Text>
        ) : null}
      </VStack>
    </Hint>
  );
}

/**
 * The panel a tab draws one tool in: its head, the trail of where it is (the work group, which
 * opens its overview, the section, the tool, and the record open in the sheet, which the sheet
 * names) with the place's own name as the title and what the viewer may do on the tool at the
 * trail's end (`Access`); beneath it, where the section has several pages, the capsule that chooses among
 * them; then the tool. It is keyed by the tool, so changing tools resets the panel while a record opening inside
 * a tool leaves the panel in place and raises the sheet instead. The route's loading boundary owns
 * the whole wait between panels, then swaps in the finished one (`SheetFrame`).
 */
export function ToolPanel({ children }: { children: ReactNode }) {
  const path = useDashboardPath();
  const tool = toolAt(path);
  return (
    <Panel key={tool?.id ?? path} tool={tool}>
      {children}
    </Panel>
  );
}

/** Which way the page now shown was reached from the one before it: further down, or back up. */
export type Way = "down" | "up" | undefined;

const TOP: Level = { depth: 0, key: "" };

/** The level a page is at and the way it was reached, which stands until another page is. */
function useLevel(tool: Tool | undefined, path: string): Level & { way: Way } {
  const given = useSearchParams();
  const level = tool ? levelAt(tool, path, (key) => given.get(key)) : TOP;
  const [at, setAt] = useState<Level & { way: Way }>({ ...level, way: undefined });
  if (at.depth === level.depth && at.key === level.key) return at;
  const way =
    level.depth === at.depth
      ? undefined
      : level.depth > at.depth
        ? ("down" as const)
        : ("up" as const);
  const next = { ...level, way };
  setAt(next);
  return next;
}

/**
 * The way down to a page within a tool, and the way back up it: a round of glass to the page just
 * above, by name aloud and under the pointer, then every step.
 */
function Way({ steps }: { steps: TrailStep[] }) {
  const up = steps.at(-2);
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-sm">
      {up?.href ? (
        <GlyphLink
          href={up.href}
          variant="glass"
          aria-label={`Back to ${up.label}`}
          title={`Back to ${up.label}`}
        >
          <ChevronGlyph direction="back" />
        </GlyphLink>
      ) : null}
      <BarTrail steps={steps} />
    </nav>
  );
}

function Panel({ tool, children }: { tool: Tool | undefined; children: ReactNode }) {
  const path = useDashboardPath();
  const tab = tabAt(path);
  const [record, setRecord] = useState<Named | null>(null);
  const [asides, setAsides] = useState<ReadonlyArray<[string, Aside]>>([]);
  const setAside = useCallback((id: string, aside: Aside | null) => {
    setAsides((all) => {
      const rest = all.filter(([k]) => k !== id);
      return aside ? [...rest, [id, aside]] : rest;
    });
  }, []);
  // The deepest gate speaks for the page: an inner part's access over the section's around it.
  const gate = asides
    .flatMap(([, a]) => (a.gate ? [a.gate] : []))
    .reduce<Aside["gate"]>(
      (deepest, g) => (!deepest || g.depth > deepest.depth ? g : deepest),
      undefined,
    );
  const shown = asides.filter(
    ([, a]) => a.node !== null && a.node !== undefined && (!a.gate || a.gate === gate),
  );
  const access = useDashboardAccess();
  // The section's pages, chosen at the panel's head.
  const pages = toolsFor(access, tab.id);
  const choosing = pages.length > 1;
  // The trail opens on the Overview, then the sidebar's work group for the section.
  const group = dashboardGroupForTab(tab);
  // A record that is a page of its own says its name itself: the head folds away as it stood, and
  // the page opens on the way down to it, as the site's own pages do.
  const { depth, way } = useLevel(tool, path);
  const away = depth > 0;
  const over = away ? null : record;
  const items = [
    ...(hasWork(access)
      ? [
          { label: OVERVIEW.title, href: OVERVIEW.href },
          { label: group.title, href: group.href },
        ]
      : [{ label: group.title }]),
    { label: tab.title, href: pages[0]?.href ?? tab.href },
    // A section goes by its own name: among several pages the capsule beneath names the page, so
    // the title never repeats the segment chosen; the page joins the trail once a record opens.
    ...(tool && (!tool.root || tabHasPages(tab.id)) && (!choosing || over)
      ? [{ label: tool.title, href: over ? tool.href : undefined }]
      : []),
    ...(over ? [{ label: over.title }] : []),
  ];
  const marks = shown.length ? (
    <HStack spacing="sm" className="items-center">
      {shown.map(([id, a]) => (
        <Fragment key={id}>{a.node}</Fragment>
      ))}
    </HStack>
  ) : null;
  return (
    <RecordContext.Provider value={setRecord}>
      <AsideContext.Provider value={setAside}>
        <DashboardHeader
          title={tab.title}
          actions={away ? null : marks}
          lede={sectionIntro[tab.id]}
          open={sectionPublic[tab.id]}
          away={away}
          heading={
            <Breadcrumbs
              heading="hero"
              items={items}
              trailing={tool ? <Access tool={tool} gate={gate} /> : null}
            />
          }
        >
          {choosing ? (
            <Segmented aria-label={`${tab.title} pages`} className="self-start">
              {pages.map((page) => (
                <SegmentedItem
                  key={page.id}
                  href={page.href}
                  selected={page.id === tool?.id}
                  scroll={false}
                >
                  {page.title}
                </SegmentedItem>
              ))}
            </Segmented>
          ) : null}
        </DashboardHeader>
        <DashboardBody close={away} way={way}>
          {away && tool ? (
            <HStack spacing="sm" className="dashboard-trail enter min-h-hit">
              <Way
                steps={[
                  // The section's own page goes by the section's name, as its address does.
                  { label: tab.title, href: record?.section ?? tab.href },
                  ...(tool.root ? [] : [{ label: tool.title, href: tool.href }]),
                  ...(record?.above ?? []),
                  ...(record ? [{ label: record.title }] : []),
                ]}
              />
              <Access tool={tool} gate={gate} />
              {marks}
            </HStack>
          ) : null}
          {children}
        </DashboardBody>
      </AsideContext.Provider>
    </RecordContext.Provider>
  );
}
