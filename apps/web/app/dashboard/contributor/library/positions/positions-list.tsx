"use client";

import {
  Chip,
  ChipGroup,
  ChipLink,
  EmptyState,
  HStack,
  Pagination,
  Pill,
  Segmented,
  SegmentedItem,
  Table,
  TableRow,
  Text,
  VStack,
} from "@ws/ui";
import { LibrarySearch } from "../../../../../components/library-search";
import { toolById } from "../../../../../lib/dashboard/tools";
import { count } from "../../../../../lib/format";
import { type Order, ranked, useOrder } from "../../../_frame/use-order";
import { positionHref } from "../links";
import {
  type PositionRow,
  type PositionsFilters,
  type PositionsPage,
  STATE_LABELS,
  STATES,
  VOICE_LABELS,
  type Voice,
} from "./filters";

/** The address of the board with some of its choices changed; a new choice starts on page one. */
function boardHref(
  filters: PositionsFilters,
  change: { [K in keyof PositionsFilters]?: string | undefined },
) {
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, page: undefined, ...change }))
    if (value) next.set(key, value);
  const path = toolById("library-positions").href;
  return next.size ? `${path}?${next}` : path;
}

/** The voice beside a statement, said only where it is not his own words. */
function voiceMark(voice: string) {
  if (voice === "khalifa") return null;
  const label = VOICE_LABELS[voice as Voice] ?? voice;
  return (
    <Pill size="small" tint="amber" className="shrink-0" fullText={label}>
      <Text as="span" font="badge" color="primary" className="truncate">
        {label}
      </Text>
    </Pill>
  );
}

/**
 * A statement with the work it is drawn from and its voice beside it, in pills that drop to the
 * next line when the statement takes the row; a long work title is cut short and read whole on hover.
 */
function statementCell(p: PositionRow) {
  const work = p.library_works?.title;
  const voice = voiceMark(p.voice);
  if (!work && !voice) return p.statement;
  return (
    <HStack spacing="xs" wrap className="min-w-0">
      <span className="min-w-0">{p.statement}</span>
      {work ? (
        <Pill size="small" tint="indigo" className="shrink-0" fullText={`Work: ${work}`}>
          <Text as="span" font="badge" color="primary" className="truncate">
            {work}
          </Text>
        </Pill>
      ) : null}
      {voice}
    </HStack>
  );
}

type Topic = PositionsPage["topics"][number];

/*
 * The board opens with the most positions first, marked on the count's head; a head's first
 * press gives a name its A to Z and a count its largest.
 */
const LEADS = { title: "ascending", positions: "descending" } as const;
const OWN: Order<keyof typeof LEADS> = { key: "positions", direction: "descending" };
const BY = { title: (t: Topic) => t.title, positions: (t: Topic) => t.positions };
// Equal counts keep to name order, whichever way the counts run.
const byTitle = (a: Topic, b: Topic) => a.title.localeCompare(b.title);

/**
 * The topics of a state with how many positions each holds, ordered in memory by either head,
 * the way the Library's other found tables are.
 */
function TopicsTable({
  topics,
  header,
  href,
}: {
  topics: PositionsPage["topics"];
  /** The count column's head: the state the counts are of. */
  header: string;
  href: (topic: string) => string;
}) {
  const { order, sort } = useOrder(LEADS, OWN);
  const shown = ranked(topics, order, BY, byTitle);
  return (
    <Table
      label="Topics"
      columns={[
        { key: "title", header: "Topic", name: true, sort: sort("title") },
        { key: "positions", header, kind: "mono", alignment: "trailing", sort: sort("positions") },
      ]}
    >
      {shown.map((t) => (
        <TableRow
          key={t.id}
          href={href(t.id)}
          cells={{ title: t.title, positions: count(t.positions) }}
        />
      ))}
    </Table>
  );
}

/**
 * Positions: one search over every statement, the three states as a segmented choice with how
 * many each holds, then three ways into that state's positions (by topic, with how many each
 * topic holds; every one, newest first; and the ones under no topic yet), and, for any but the
 * first or for words typed, the positions themselves a page at a time, newest first. A
 * position opens its sheet; the work it is drawn from and its voice stand beside the statement.
 */
export function PositionsList({
  filters,
  page,
}: {
  filters: PositionsFilters;
  page: PositionsPage;
}) {
  const { state, topic, q, scope } = page;
  const listing = !!(topic || q || scope);
  const lower = STATE_LABELS[state].toLowerCase();
  const pages = page.more ? page.page + 1 : page.page;
  return (
    <VStack spacing="lg">
      <LibrarySearch
        path={toolById("library-positions").href}
        filters={{ ...filters, page: undefined }}
        placeholder="Words of a statement"
      />
      <Segmented aria-label="State" size="large" className="self-start">
        {STATES.map((s) => (
          <SegmentedItem
            key={s}
            href={boardHref(filters, { state: s })}
            scroll={false}
            selected={s === state}
            aria-label={`${STATE_LABELS[s]}, ${count(page.totals[s])}`}
          >
            {STATE_LABELS[s]}
            <Text as="span" font="label-sm" color="secondary" className="ms-xs tabular-nums">
              {count(page.totals[s])}
            </Text>
          </SegmentedItem>
        ))}
      </Segmented>
      {/* Three ways into the positions of a state: by topic (the table beneath, the way the
          board opens), every one newest first, and the ones filed under no topic yet, which
          nothing listed before. */}
      <ChipGroup label="Show" visibleLabel scroll>
        <ChipLink href={boardHref(filters, { topic: undefined })} selected={!topic && !scope}>
          By topic
        </ChipLink>
        <ChipLink href={boardHref(filters, { topic: "all" })} selected={scope === "all"}>
          Newest first
        </ChipLink>
        {page.unfiled || scope === "none" ? (
          <ChipLink href={boardHref(filters, { topic: "none" })} selected={scope === "none"}>
            No topic
            <Text as="span" font="label-sm" color="secondary" className="ms-xs tabular-nums">
              {count(page.unfiled)}
            </Text>
          </ChipLink>
        ) : null}
        {topic ? <Chip selected>{topic.title}</Chip> : null}
      </ChipGroup>
      {listing ? (
        page.rows.length ? (
          <VStack spacing="md">
            <Table
              label={
                topic ? topic.title : scope === "none" ? "Positions under no topic" : "Positions"
              }
              columns={[{ key: "statement", header: "Statement", name: true, wrap: true }]}
            >
              {page.rows.map((p) => (
                <TableRow
                  key={p.id}
                  href={positionHref(p.id)}
                  cells={{ statement: statementCell(p) }}
                />
              ))}
            </Table>
            {pages > 1 || page.page > 1 ? (
              <Pagination
                label="Positions pages"
                page={page.page}
                pages={pages}
                previous={
                  page.page > 1
                    ? boardHref(filters, { ...filters, page: String(page.page - 1) })
                    : null
                }
                next={
                  page.more ? boardHref(filters, { ...filters, page: String(page.page + 1) }) : null
                }
              />
            ) : null}
          </VStack>
        ) : (
          <EmptyState>
            {q
              ? `No ${lower} position says "${q}".`
              : scope === "none"
                ? `Every ${lower} position is under a topic.`
                : scope === "all"
                  ? `Nothing ${lower} yet.`
                  : `Nothing ${lower} under ${topic?.title ?? "this topic"}.`}
          </EmptyState>
        )
      ) : page.topics.length ? (
        <TopicsTable
          topics={page.topics}
          header={STATE_LABELS[state]}
          href={(id) => boardHref(filters, { topic: id })}
        />
      ) : (
        <EmptyState>
          {`Nothing ${STATE_LABELS[state].toLowerCase()} yet. Drafts arrive with pnpm db ai:write positions; a contributor writes one on a work's sheet.`}
        </EmptyState>
      )}
    </VStack>
  );
}
