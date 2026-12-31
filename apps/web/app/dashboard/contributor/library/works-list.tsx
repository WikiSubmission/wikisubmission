"use client";

import { atLeast, LIBRARY_GAPS, type LibraryEntry, type LibraryGap } from "@ws/db";
import {
  Chip,
  ChipGroup,
  HStack,
  Pagination,
  Pill,
  Select,
  Table,
  TableRow,
  Text,
  TextButton,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { Failure } from "../../../../components/failure";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { toolById } from "../../../../lib/dashboard/tools";
import { count, dayOf } from "../../../../lib/format";
import { hostedKind } from "../../../../lib/library/labels";
import { useDragOrder } from "../../_frame/drag-order";
import { useEditAccess } from "../../_frame/edit-access";
import { Flow, FlowBody } from "../../_frame/flow";
import { useDashboardAccess } from "../../_frame/frame";
import { LiveSwitch } from "../../_frame/live-switch";
import { reorderWorks } from "./actions/shelves";
import { setWorkListed } from "./actions/works";
import { AddWorks, StartAdding } from "./add";
import { PAGE_SIZE, type WorksFilters, type WorksPage } from "./filters";
import { workHref } from "./links";
import { useListSearch } from "./list-search";
import { SORT_LABELS } from "./shelves/sorts";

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

function sourceLabel(w: LibraryEntry) {
  return w.hosted?.length
    ? w.hosted.map(hostedKind).join(", ")
    : w.linked?.length
      ? "Link only"
      : "No source";
}

/** Keep the credit and source legible even where the table drops its secondary columns. */
function workCell(w: LibraryEntry, editable: boolean, showShelf: boolean) {
  const source = sourceLabel(w);
  return (
    <span className="flex min-w-0 flex-col wrap-anywhere">
      <HStack as="span" spacing="xs" wrap>
        <span>{w.title}</span>
        {!editable && w.status !== "published" ? <Pill size="small">Unlisted</Pill> : null}
        {w.access === "staff" ? <Pill size="small">Staff only</Pill> : null}
        {w.attention ? (
          <Pill size="small" tone="danger">
            Check
          </Pill>
        ) : null}
      </HStack>
      <Text as="span" font="subhead" color="secondary">
        {w.author || w.publisher || "Not credited"}
        <span className="md:hidden">
          {" "}
          ·{" "}
          {[showShelf && w.shelf_title, w.published_on && dayOf(w.published_on), source]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </Text>
    </span>
  );
}

/** The Library's works: where one is added, then all of them as a table to find one in. */
export function WorksList(props: { filters: WorksFilters; page: WorksPage }) {
  return (
    <Flow>
      <Works {...props} />
    </Flow>
  );
}

function Works({ filters, page }: { filters: WorksFilters; page: WorksPage }) {
  const router = useRouter();
  const admin = atLeast(useDashboardAccess().role, "admin");
  const { section, shelf, counts, gap, total, sort } = page;
  const { search, words, navigate } = useListSearch(filters.q, (q) => listHref(filters, { q }));
  const change = (values: Parameters<typeof listHref>[1]) =>
    navigate(listHref(filters, { q: words, ...values }));
  const offered = (Object.keys(LIBRARY_GAPS) as LibraryGap[]).filter(
    (key) => (key !== "ai" || admin) && (page.gaps[key] || key === gap),
  );
  const series = section?.series ?? [];
  const pages = Math.ceil(total / PAGE_SIZE);
  const filtered = !!(section || gap);
  const clear = () => change({ section: undefined, shelf: undefined, gap: undefined });
  const ownSort = shelf?.sort ?? "title";
  const orders = ["title", "date_desc", "date_asc"].filter((key) => key !== ownSort);
  // A shelf in the custom order: its works are dragged into place by their grips, a page at a
  // time, as the shelves are; the row in hand fades, the row it is over takes the fill as the
  // place it will land, and the order is saved as it lands, going back with the reason if not.
  // Read only where the viewer holds no grant for this part (`EditGate`): no grip and no Add.
  // No grip under a search or a gap either: the rows are then a part of the page, and an order
  // saved from them would number that part from the page's start, over the works left out.
  const editsHere = useEditAccess();
  const custom = editsHere && shelf?.sort === "custom" && !filters.q && !gap && !sort;
  const rows = page.rows;
  const order = useDragOrder(rows, {
    shape: JSON.stringify(page.rows),
    name: (w) => w.title,
    // The page's first row stands at the page's offset on the shelf, which the save numbers from.
    save: async (ids) =>
      shelf ? reorderWorks(shelf.id, ids, (page.page - 1) * PAGE_SIZE) : NOT_SAVED_SHORT,
  });
  return (
    <FlowBody>
      {!editsHere ? null : shelf ? (
        <AddWorks key={shelf.id} shelf={shelf} />
      ) : (
        <StartAdding sections={section ? [section] : page.sections} />
      )}
      <VStack spacing="md">
        <Table
          label={shelf?.title ?? section?.title ?? "Works"}
          toolbar={
            <VStack spacing="sm">
              {search("Find by title or credit")}
              <HStack spacing="sm" wrap>
                <Select
                  className="min-w-0"
                  aria-label="Section"
                  value={section?.slug ?? ""}
                  onChange={(e) => change({ section: e.currentTarget.value, shelf: undefined })}
                >
                  <option value="">
                    All sections ({count(page.sections.reduce((n, s) => n + s.total, 0))})
                  </option>
                  {page.sections.map((s) => (
                    <option key={s.id} value={s.slug}>
                      {s.title} ({count(s.total)})
                    </option>
                  ))}
                </Select>
                {series.length ? (
                  <Select
                    className="min-w-0"
                    aria-label="Series"
                    value={shelf?.slug ?? ""}
                    onChange={(e) => change({ shelf: e.currentTarget.value })}
                  >
                    <option value="">All series ({count(section?.total ?? 0)})</option>
                    {series.map((s) => (
                      <option key={s.id} value={s.slug}>
                        {s.title} ({count(counts[s.id] ?? 0)})
                      </option>
                    ))}
                  </Select>
                ) : null}
                <Select
                  aria-label="Order works"
                  value={sort === ownSort ? "" : (sort ?? "")}
                  onChange={(e) => change({ sort: e.currentTarget.value })}
                >
                  <option value="">{SORT_LABELS[ownSort]}</option>
                  {orders.map((key) => (
                    <option key={key} value={key}>
                      {SORT_LABELS[key]}
                    </option>
                  ))}
                </Select>
                {filtered ? <TextButton onClick={clear}>Clear filters</TextButton> : null}
                <Text
                  as="span"
                  font="subhead"
                  color="secondary"
                  role="status"
                  className="ms-auto tabular-nums"
                >
                  {pages > 1
                    ? `${count((page.page - 1) * PAGE_SIZE + 1)} to ${count((page.page - 1) * PAGE_SIZE + page.rows.length)} of `
                    : ""}
                  {count(total)} {total === 1 ? "work" : "works"}
                </Text>
              </HStack>
              {offered.length ? (
                <ChipGroup label="Review works" scroll>
                  {offered.map((key) => (
                    <Chip
                      key={key}
                      selected={key === gap}
                      count={count(page.gaps[key])}
                      onClick={() => change({ gap: key === gap ? undefined : key })}
                    >
                      {LIBRARY_GAPS[key]}
                    </Chip>
                  ))}
                </ChipGroup>
              ) : null}
            </VStack>
          }
          empty={
            filters.q
              ? `No works match "${filters.q}"${filtered ? " with these filters" : ""}.`
              : gap
                ? "No works match this filter."
                : shelf || section
                  ? "No works here yet."
                  : "No works yet."
          }
          columns={[
            ...(custom ? [{ key: "grip", header: "", kind: "control" as const }] : []),
            { key: "title", header: "Work", name: true, wrap: true },
            ...(!shelf
              ? [{ key: "shelf", header: "Shelf", size: "flex" as const, wide: true, wrap: true }]
              : []),
            { key: "date", header: "Published", kind: "mono", wide: true },
            { key: "source", header: "Source", size: "fit", wide: true },
            ...(editsHere ? [{ key: "listed", header: "Listed", kind: "control" as const }] : []),
          ]}
        >
          {(custom ? order.ordered : rows).map((w) => (
            <TableRow
              key={w.id}
              href={workHref(w)}
              selected={custom && order.landing(w.id)}
              {...(custom && order.dragging === w.id ? { className: "opacity-disabled" } : {})}
              rowProps={custom ? order.target(w.id) : {}}
              cells={{
                ...(custom ? { grip: order.grip(w) } : {}),
                title: workCell(w, editsHere, !shelf),
                shelf: w.shelf_title,
                date: w.published_on ? dayOf(w.published_on) : "",
                source: sourceLabel(w),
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
              }}
            />
          ))}
        </Table>
        {order.why ? <Failure why={order.why} /> : null}
        {pages > 1 ? (
          <Pagination
            label="Works pages"
            page={page.page}
            pages={pages}
            previous={
              page.page > 1 ? listHref(filters, { ...filters, page: String(page.page - 1) }) : null
            }
            next={page.more ? listHref(filters, { ...filters, page: String(page.page + 1) }) : null}
          />
        ) : null}
      </VStack>
    </FlowBody>
  );
}
