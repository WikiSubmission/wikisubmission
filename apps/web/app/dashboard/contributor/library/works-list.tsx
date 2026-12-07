"use client";

import { atLeast, LIBRARY_GAPS, type LibraryEntry, type LibraryGap } from "@ws/db";
import {
  ButtonLink,
  CheckGlyph,
  Chip,
  ChipGroup,
  EmptyState,
  GlobeGlyph,
  Hint,
  HStack,
  Pagination,
  Pill,
  PlusGlyph,
  Segmented,
  SegmentedItem,
  Table,
  TableRow,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { Failure } from "../../../../components/failure";
import { LibrarySearch } from "../../../../components/library-search";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { toolById } from "../../../../lib/dashboard/tools";
import { count, dayOf } from "../../../../lib/format";
import { hostedKind } from "../../../../lib/library/labels";
import { useDragOrder } from "../../_frame/drag-order";
import { EditOnly, useEditAccess } from "../../_frame/edit-access";
import { useDashboardAccess } from "../../_frame/frame";
import { LiveSwitch } from "../../_frame/live-switch";
import { TrailAside } from "../../_frame/tool-panel";
import { reorderWorks } from "./actions/shelves";
import { setWorkListed } from "./actions/works";
import { PAGE_SIZE, type WorksFilters, type WorksPage } from "./filters";
import { addHref, workHref } from "./links";

/** The address of the list with some of its choices changed; a new choice starts on page one. */
function listHref(
  filters: WorksFilters,
  change: { [K in keyof WorksFilters]?: string | undefined },
) {
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, page: undefined, ...change }))
    if (value) next.set(key, value);
  const path = toolById("library-works").href;
  return next.size ? `${path}?${next}` : path;
}

/**
 * What a row says beside its title: nothing when readers see it, else the exception. Where the
 * viewer edits, the row's own Listed switch says whether it is listed, so no pill repeats it.
 */
function exception(w: LibraryEntry, switched: boolean) {
  if (w.status !== "published")
    return switched ? null : (
      <Pill size="small" className="shrink-0">
        Unlisted
      </Pill>
    );
  if (w.access === "staff")
    return (
      <Pill size="small" className="shrink-0">
        Staff only
      </Pill>
    );
  if (w.attention)
    return (
      <Pill size="small" tone="danger" className="shrink-0">
        Check
      </Pill>
    );
  return null;
}

/** A work's title with its exception beside it, the pill going under the title when narrow. */
function titled(w: LibraryEntry, switched: boolean) {
  const mark = exception(w, switched);
  return mark ? (
    <HStack spacing="xs" wrap>
      <span>{w.title}</span>
      {mark}
    </HStack>
  ) : (
    w.title
  );
}

/** What a shelf with none of a gap says, when the gap is chosen. */
const NO_GAP: Record<LibraryGap, (shelf: string) => string> = {
  file: (shelf) => `Every work on ${shelf} has a file.`,
  credit: (shelf) => `Every work on ${shelf} is credited.`,
  description: (shelf) => `Every work on ${shelf} has a description.`,
  ai: (shelf) => `Every work on ${shelf} is in AI.`,
  check: (shelf) => `Nothing on ${shelf} needs a check.`,
};

/**
 * What the Library holds of a work, as a mark at the row's end that explains itself on hover: a
 * check for a file hosted here, a globe for a link only, nothing for a work with no source.
 */
function holding(w: LibraryEntry) {
  const hosted = w.hosted ?? [];
  const linked = w.linked ?? [];
  if (hosted.length)
    return (
      <Hint glyph={<CheckGlyph color="success" aria-hidden />}>
        {`${hosted.map(hostedKind).join(", ")} hosted here`}
      </Hint>
    );
  if (linked.length)
    return (
      <Hint glyph={<GlobeGlyph color="tertiary" aria-hidden />}>Link only. No copy hosted.</Hint>
    );
  return null;
}

/** The gaps that are a choice rather than something missing: a work kept out of AI. */
const SOFT_GAPS: readonly LibraryGap[] = ["ai"];

/**
 * Works: one search over every title and credit, the sections as a segmented choice with how many
 * works each holds, the chosen section's series as chips, and the chosen shelf as a table a page at
 * a time in the shelf's own order, each row with its Listed switch for an editor and marked at its
 * end with what is held of it. + Work at the trail adds one to the
 * shelf in view.
 */
export function WorksList({ filters, page }: { filters: WorksFilters; page: WorksPage }) {
  const router = useRouter();
  const admin = atLeast(useDashboardAccess().role, "admin");
  // The gaps on offer: one with any work, or the one chosen. What is missing leads; a work kept
  // out of AI follows, for an admin alone, since the switch is an admin's.
  const offered = (gap: LibraryGap) => page.gaps[gap] > 0 || filters.gap === gap;
  const urgent = (Object.keys(LIBRARY_GAPS) as LibraryGap[]).filter(
    (gap) => !SOFT_GAPS.includes(gap) && offered(gap),
  );
  const shownGaps = [...urgent, ...SOFT_GAPS.filter((gap) => admin && offered(gap))];
  const { section, shelf, counts } = page;
  const series = section && shelf && shelf.id !== section.id ? section.series : [];
  const dated = shelf?.sort === "date_asc" || shelf?.sort === "date_desc";
  const add = shelf ? `${addHref}?shelf=${shelf.id}` : addHref;
  const pages = Math.ceil((shelf ? (counts[shelf.id] ?? 0) : 0) / PAGE_SIZE);
  // A shelf in the custom order: its works are dragged into place by their grips, a page at a
  // time, as the shelves are; the row in hand fades, the row it is over takes the fill as the
  // place it will land, and the order is saved as it lands, going back with the reason if not.
  // Read only where the viewer holds no grant for this part (`EditGate`): no grip and no Add.
  // No grip under a search or a gap either: the rows are then a part of the page, and an order
  // saved from them would number that part from the page's start, over the works left out.
  const editsHere = useEditAccess();
  const custom = editsHere && shelf?.sort === "custom" && !filters.q && !filters.gap;
  // The catalog is a view, whose columns are all nullable by type; a work always has its id.
  const rows = page.rows.map((w) => ({ ...w, id: w.id ?? "" }));
  const order = useDragOrder(rows, {
    shape: JSON.stringify(page.rows),
    name: (w) => w.title ?? "",
    // The page's first row stands at the page's offset on the shelf, which the save numbers from.
    save: async (ids) =>
      shelf ? reorderWorks(shelf.id, ids, (page.page - 1) * PAGE_SIZE) : NOT_SAVED_SHORT,
  });
  return (
    <>
      <TrailAside>
        <EditOnly>
          {" "}
          <ButtonLink variant="primary" href={add}>
            <PlusGlyph aria-hidden />
            Work
          </ButtonLink>
        </EditOnly>
      </TrailAside>
      <VStack spacing="lg">
        <VStack spacing="md">
          <LibrarySearch
            path={toolById("library-works").href}
            filters={filters}
            placeholder="Title or credit"
          />
          {/* What the whole Library lacks, at the head: each gap with how many works have it, among
            the works the search finds. One chosen narrows every count below to those works and
            opens on the first shelf that holds one; chosen again, it is let go. What is missing
            (a file, a credit, a description, a check) is Needs attention; a work kept out of AI
            is a choice, so it follows them in the row for an admin, whose switch it is, and with
            nothing missing the row has no visible name. The rail draws a chip's focus ring inside
            its edge, so no inset is needed for it. */}
          {shownGaps.length ? (
            <ChipGroup
              label={urgent.length ? "Needs attention" : "Narrow the works"}
              visibleLabel={urgent.length > 0}
              scroll
            >
              {shownGaps.map((gap) => (
                <Chip
                  key={gap}
                  selected={filters.gap === gap}
                  count={count(page.gaps[gap])}
                  onClick={() =>
                    router.push(
                      listHref(filters, {
                        section: section?.slug,
                        shelf: shelf?.slug,
                        gap: filters.gap === gap ? undefined : gap,
                      }),
                      { scroll: false },
                    )
                  }
                >
                  {LIBRARY_GAPS[gap]}
                </Chip>
              ))}
            </ChipGroup>
          ) : null}
          {page.sections.length ? (
            <Segmented aria-label="Section" size="large" className="self-start">
              {page.sections.map((s) => (
                <SegmentedItem
                  key={s.id}
                  href={listHref(filters, { section: s.slug, shelf: undefined })}
                  scroll={false}
                  selected={s.id === section?.id}
                  count={count(s.total)}
                >
                  {s.title}
                </SegmentedItem>
              ))}
            </Segmented>
          ) : null}
          {series.length ? (
            <ChipGroup label="Series" visibleLabel scroll>
              {series.map((s) => (
                <Chip
                  key={s.id}
                  selected={s.id === shelf?.id}
                  count={count(counts[s.id] ?? 0)}
                  onClick={() =>
                    router.push(listHref(filters, { section: section?.slug, shelf: s.slug }), {
                      scroll: false,
                    })
                  }
                >
                  {s.title}
                </Chip>
              ))}
            </ChipGroup>
          ) : null}
        </VStack>
        {page.rows.length && shelf ? (
          <VStack spacing="md">
            <Table
              label={shelf.title}
              columns={[
                ...(custom ? [{ key: "grip", header: "", kind: "control" as const }] : []),
                { key: "title", header: "Title", name: true },
                { key: "credit", header: "Credits", size: "flex", wide: true },
                ...(dated
                  ? [{ key: "date", header: "Date", kind: "mono" as const, wide: true }]
                  : []),
                // Each work listed in the Library or not, turned here as on its own sheet, so a
                // shelf or a series can be thinned without opening each of its works.
                ...(editsHere
                  ? [{ key: "listed", header: "Listed", kind: "control" as const }]
                  : []),
                // What is held of the work, a mark at the row's end that explains itself on hover.
                {
                  key: "state",
                  header: "",
                  kind: "control" as const,
                  alignment: "trailing" as const,
                },
              ]}
            >
              {(custom ? order.ordered : rows).map((w) => (
                <TableRow
                  key={w.id}
                  href={workHref(w.id)}
                  selected={custom && order.landing(w.id)}
                  {...(custom && order.dragging === w.id ? { className: "opacity-disabled" } : {})}
                  rowProps={custom ? order.target(w.id) : {}}
                  cells={{
                    ...(custom ? { grip: order.grip(w) } : {}),
                    // An exception stands beside the title, so it shows on a phone too, where the
                    // credit column is gone and the title takes the width.
                    title: titled(w, editsHere),
                    // Who it is by, or its publisher where no one is credited; the gap still
                    // counts it as not credited.
                    credit: w.author || w.publisher || "Not credited",
                    ...(dated ? { date: w.published_on ? dayOf(w.published_on) : "" } : {}),
                    ...(editsHere
                      ? {
                          listed: (
                            <LiveSwitch
                              label={`List ${w.title}`}
                              value={w.status === "published"}
                              editable
                              save={async (next) => {
                                const why = await setWorkListed(w.id, next);
                                if (!why) router.refresh();
                                return why;
                              }}
                            />
                          ),
                        }
                      : {}),
                    state: holding(w),
                  }}
                />
              ))}
            </Table>
            {order.why ? <Failure why={order.why} /> : null}
            {pages > 1 ? (
              <Pagination
                label={`${shelf.title} pages`}
                page={page.page}
                pages={pages}
                previous={
                  page.page > 1
                    ? listHref(filters, { ...filters, page: String(page.page - 1) })
                    : null
                }
                next={
                  page.more ? listHref(filters, { ...filters, page: String(page.page + 1) }) : null
                }
              />
            ) : null}
          </VStack>
        ) : (
          <EmptyState
            action={
              filters.q || filters.gap || !editsHere ? undefined : (
                <ButtonLink href={add}>Add a work</ButtonLink>
              )
            }
          >
            {filters.gap && !filters.q && filters.gap in NO_GAP
              ? NO_GAP[filters.gap as LibraryGap](shelf?.title ?? "this shelf")
              : filters.q
                ? `Nothing on ${shelf?.title ?? "this shelf"} matches "${filters.q}".`
                : `Nothing on ${shelf?.title ?? "this shelf"} yet.`}
          </EmptyState>
        )}
      </VStack>
    </>
  );
}
