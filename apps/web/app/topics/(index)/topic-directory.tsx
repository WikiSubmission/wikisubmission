"use client";

import {
  Button,
  CoverLink,
  EmptyState,
  GlyphButton,
  Grid,
  GridGlyph,
  HStack,
  ListGlyph,
  Menu,
  Option,
  OptionList,
  SearchField,
  Segmented,
  SegmentedItem,
  SortGlyph,
  SparkleGlyph,
  Table,
  TableRow,
  Text,
  VStack,
} from "@ws/ui";
import { useEffect, useRef, useState } from "react";
import { PinnedBar, toHead } from "../../../components/pinned-bar";
import { ASK_ACTION } from "../../../content/assistant";
import { aiConfigured } from "../../../lib/ai";
import { subjectTone } from "../../../lib/quran/chapter-tile";
import { TOPIC_SORTS, type TopicSort, topicsIn } from "../../../lib/quran/topic-order";
import type { TopicSummary } from "../../../lib/quran/topics";
import { useFindOnArrival } from "../../../lib/reader/find";
import { type ReaderState, type SheetView, topicHref } from "../../../lib/reader/href";
import { useOverlay } from "../../../lib/reader/overlay";
import { askTopic } from "../../../lib/search/questions";

/** How many topics are drawn at first, and how many more as their end nears. */
const STEP = 36;
/** More are drawn while the end is still a window's height below, so a scroll never reaches it. */
const AHEAD = "0% 0% 100% 0%";

/** How many were drawn, kept between visits, so Back from a topic finds the page as tall as it was. */
let drawnBefore = STEP;

/**
 * Every topic, as the tiles Explore draws or as a list with its counts, in the order chosen and
 * found by name. The whole set is in hand, so finding and ordering take in every topic while only
 * those scrolled to are drawn. The order and the view are kept in the address (`?sort=`,
 * `?view=list`). Their row pins beneath the navbar as the page's bar
 * (`PinnedBar`).
 */
export function TopicDirectory({
  topics,
  state,
  sort: firstSort,
  view: firstView,
}: {
  topics: TopicSummary[];
  state: ReaderState;
  sort: TopicSort;
  view: SheetView;
}) {
  const { open } = useOverlay();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState(firstSort);
  const [view, setView] = useState(firstView);
  const [drawn, setDrawn] = useState(drawnBefore);
  const [ordering, setOrdering] = useState(false);
  const field = useRef<HTMLDivElement>(null);
  const orderButton = useRef<HTMLSpanElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  useFindOnArrival(field);

  const found = topicsIn(topics, sort, query);
  const shown = found.slice(0, drawn);
  const left = found.length - shown.length;

  /** A choice starts the set again from its head. */
  const start = () => {
    drawnBefore = STEP;
    setDrawn(STEP);
    toHead(results.current);
  };
  const arrange = (next: TopicSort) => {
    setSort(next);
    keep("sort", next === "statements" ? null : next);
    start();
  };
  const show = (next: SheetView) => {
    setView(next);
    keep("view", next === "grid" ? null : next);
    toHead(results.current);
  };
  const find = (next: string) => {
    setQuery(next);
    start();
  };
  const keep = (key: string, value: string | null) => {
    const url = new URL(window.location.href);
    if (value === null) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
    window.history.replaceState(null, "", url);
  };
  const more = () =>
    setDrawn((n) => {
      drawnBefore = n + STEP;
      return n + STEP;
    });

  // biome-ignore lint/correctness/useExhaustiveDependencies: watched anew after each step, so an end still near draws the next
  useEffect(() => {
    const node = end.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) more();
      },
      { rootMargin: AHEAD },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [drawn, left > 0]);

  // Words that name no topic are still a question SubmissionAI can take.
  const ask = aiConfigured ? (
    <Button variant="primary" onClick={() => open({ kind: "chat" }, askTopic(query))}>
      <SparkleGlyph aria-hidden />
      {ASK_ACTION}
    </Button>
  ) : null;
  const order = (
    <Segmented role="radiogroup" aria-label="Order of the topics">
      {(Object.keys(TOPIC_SORTS) as TopicSort[]).map((s) => (
        <SegmentedItem key={s} as="button" selected={sort === s} onClick={() => arrange(s)}>
          {TOPIC_SORTS[s]}
        </SegmentedItem>
      ))}
    </Segmented>
  );
  const views = (
    <Segmented role="radiogroup" aria-label="How the topics are shown">
      {(["grid", "list"] as const).map((v) => (
        <SegmentedItem
          key={v}
          as="button"
          selected={view === v}
          aria-label={v === "grid" ? "Grid" : "List"}
          onClick={() => show(v)}
        >
          {v === "grid" ? <GridGlyph aria-hidden /> : <ListGlyph aria-hidden />}
        </SegmentedItem>
      ))}
    </Segmented>
  );

  // On a phone the two are a glyph each, as the Chapters heading's are, so the row is the search's.
  const other = view === "grid" ? "list" : "grid";
  const glyphs = (
    <>
      <span ref={orderButton} className="inline-flex shrink-0">
        <GlyphButton
          variant="glass"
          aria-label={`Order: ${TOPIC_SORTS[sort]}`}
          aria-haspopup="menu"
          aria-expanded={ordering}
          onClick={() => setOrdering((o) => !o)}
        >
          <SortGlyph aria-hidden />
        </GlyphButton>
      </span>
      <Menu
        anchor={orderButton}
        open={ordering}
        onClose={() => setOrdering(false)}
        trailing
        aria-label="Order of the topics"
      >
        <OptionList>
          {(Object.keys(TOPIC_SORTS) as TopicSort[]).map((s) => (
            <Option
              key={s}
              title={TOPIC_SORTS[s]}
              selected={sort === s}
              onClick={() => {
                arrange(s);
                setOrdering(false);
              }}
            />
          ))}
        </OptionList>
      </Menu>
      <GlyphButton
        variant="glass"
        aria-label={other === "grid" ? "Show as a grid" : "Show as a list"}
        onClick={() => show(other)}
      >
        {other === "grid" ? <GridGlyph aria-hidden /> : <ListGlyph aria-hidden />}
      </GlyphButton>
    </>
  );

  return (
    <PinnedBar
      label="Topics"
      title="Topics"
      finds
      controls={
        <>
          <HStack spacing="sm" className="max-md:hidden">
            {order}
            {views}
          </HStack>
          <HStack spacing="xs" className="md:hidden">
            {glyphs}
          </HStack>
        </>
      }
      search={
        <div ref={field}>
          <SearchField
            size="small"
            value={query}
            onChange={find}
            placeholder="Find a topic"
            aria-label="Find a topic by name"
          />
        </div>
      }
      content={results}
    >
      {/* While words narrow the set it keeps a window's height, so the bar they are typed in stays. */}
      <VStack spacing="md" className={query.trim() ? "min-h-dvh" : ""}>
        {view === "list" ? (
          <Table
            label="Topics"
            columns={[
              { key: "title", header: "Topic", name: true },
              { key: "positions", header: "Statements", kind: "mono", alignment: "trailing" },
              { key: "works", header: "Works", kind: "mono", alignment: "trailing", wide: true },
            ]}
            empty="No topic matches."
            emptyAction={ask}
          >
            {shown.map((t) => (
              <TableRow
                key={t.id}
                href={topicHref(state, t.slug)}
                cells={{ title: t.title, positions: String(t.positions), works: String(t.works) }}
              />
            ))}
          </Table>
        ) : shown.length ? (
          <Grid as="ul" base={2} cols={3} lg={4} aria-label="Topics">
            {shown.map((t, place) => (
              <li key={t.id} className="flex min-w-0 flex-col">
                <CoverLink
                  href={topicHref(state, t.slug)}
                  title={t.title}
                  plain
                  tone={subjectTone(place)}
                  aspect="tile"
                />
              </li>
            ))}
          </Grid>
        ) : (
          <EmptyState action={ask}>No topic matches.</EmptyState>
        )}
        {left > 0 ? (
          // Drawn before it is reached; a press does the same where the page is not scrolled.
          <HStack ref={end}>
            <Button variant="glass" onClick={more}>
              Show more
            </Button>
          </HStack>
        ) : null}
        <Text font="caption" color="tertiary" aria-live="polite">
          {query.trim() ? `${found.length} of ${topics.length} topics` : `${topics.length} topics`}
        </Text>
      </VStack>
    </PinnedBar>
  );
}
