"use client";

import {
  ChipGroup,
  ChipLink,
  EmptyState,
  HStack,
  Pagination,
  Pill,
  Segmented,
  SegmentedItem,
  Select,
  Table,
  TableRow,
  Text,
  VStack,
} from "@ws/ui";

import { toolById } from "../../../../../lib/dashboard/tools";
import { count } from "../../../../../lib/format";
import { type Order, ranked, useOrder } from "../../../_frame/use-order";
import { positionHref } from "../links";
import { useListSearch } from "../list-search";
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

/** The voice beside a statement as a quiet pill, said only where it is not his own words. */
function voiceMark(voice: string) {
  if (voice === "khalifa") return null;
  return <Pill size="small">{VOICE_LABELS[voice as Voice] ?? voice}</Pill>;
}

/**
 * A statement, and beneath it the work it is drawn from, wrapping as the statement does, with its
 * voice beside the work.
 */
function statementCell(p: PositionRow) {
  const work = p.library_works?.title;
  const voice = voiceMark(p.voice);
  if (!work && !voice) return p.statement;
  return (
    <VStack as="span" spacing="xs" alignment="leading">
      <span>{p.statement}</span>
      <HStack as="span" spacing="xs" wrap>
        {work ? (
          <Text as="span" font="caption">
            {work}
          </Text>
        ) : null}
        {voice}
      </HStack>
    </VStack>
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
          href={href(t.code)}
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
  const { state, topic, q, scope, listing } = page;
  const { search, words, navigate } = useListSearch(q, (words) =>
    boardHref(filters, { q: words, state }),
  );
  const choices = { ...filters, q: words, state };
  const byTopic = boardHref(choices, { topic: words ? "topics" : undefined });
  const lower = STATE_LABELS[state].toLowerCase();
  return (
    <VStack spacing="lg">
      <VStack spacing="md">
        {search("Find a statement")}
        <Segmented aria-label="State" size="large" className="self-start">
          {STATES.map((s) => (
            <SegmentedItem
              key={s}
              href={boardHref(choices, { state: s })}
              scroll={false}
              selected={s === state}
              count={count(page.totals[s])}
            >
              {STATE_LABELS[s]}
            </SegmentedItem>
          ))}
        </Segmented>
        <HStack wrap spacing="sm">
          <ChipGroup label="Show statements">
            <ChipLink href={byTopic} selected={!listing}>
              By topic
            </ChipLink>
            <ChipLink
              href={boardHref(choices, { topic: topic?.code ?? "all" })}
              selected={listing && scope !== "none"}
            >
              Newest first
            </ChipLink>
            {page.unfiled || scope === "none" ? (
              <ChipLink href={boardHref(choices, { topic: "none" })} selected={scope === "none"}>
                No topic
                <Text as="span" font="label-sm" color="secondary" className="ms-xs tabular-nums">
                  {count(page.unfiled)}
                </Text>
              </ChipLink>
            ) : null}
          </ChipGroup>
          {listing && scope !== "none" && (page.topics.length || topic) ? (
            <Select
              className="min-w-0"
              aria-label="Filter statements by topic"
              value={topic?.code ?? scope ?? "all"}
              onChange={(e) => navigate(boardHref(choices, { topic: e.currentTarget.value }))}
            >
              <option value="all">All topics</option>
              {topic && !page.topics.some((t) => t.id === topic.id) ? (
                <option value={topic.code}>{topic.title} (0)</option>
              ) : null}
              {page.topics.map((t) => (
                <option key={t.id} value={t.code}>
                  {t.title} ({count(t.positions)})
                </option>
              ))}
            </Select>
          ) : null}
        </HStack>
      </VStack>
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
                  href={positionHref(p)}
                  cells={{ statement: statementCell(p) }}
                />
              ))}
            </Table>
            {page.more || page.page > 1 ? (
              <Pagination
                label="Positions pages"
                page={page.page}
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
          href={(topic) => boardHref(choices, { topic })}
        />
      ) : (
        <EmptyState>
          {q ? "No topics contain matching statements." : `Nothing ${lower} yet.`}
        </EmptyState>
      )}
    </VStack>
  );
}
