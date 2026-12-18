"use client";

import type { LibraryTile } from "@ws/db";
import { SCRIPTURE_LEADS_WITHIN, SEARCH_EACH, SEARCH_LIMIT, type SearchHit } from "@ws/db/contract";
import { ResultSection } from "@ws/reader";
import {
  Button,
  ButtonLink,
  ChipLink,
  EmptyState,
  Grid,
  HStack,
  List,
  MoreLink,
  Row,
  SearchGlyph,
  SparkleGlyph,
  Text,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ASK_ACTION } from "../content/assistant";
import { TRY_AGAIN } from "../content/errors";
import {
  closestOf,
  SEARCH_STATUS,
  scopeExamples,
  searchFailed,
  sectionPlace,
} from "../content/search";
import { searchEverything } from "../lib/ai";
import { handScopeToChat } from "../lib/ai/chat-session";
import { shelfLook } from "../lib/library/labels";
import { chatHref, DOCUMENTS, type ReaderState, suraHref, topicHref } from "../lib/reader/href";
import { openOverlay } from "../lib/reader/overlay";
import { bodyOf as bodyOfHit, scopeOrder } from "../lib/search/order";
import {
  EVERYTHING,
  readQuery,
  type Scope,
  type ScopeId,
  scopedSearchHref,
  scopeIn,
} from "../lib/search/scopes";
import { useScopes } from "../lib/search/scopes-context";
import type { NamedTopic } from "../lib/search/topics-named";
import type { OwnSet } from "../lib/search/types";
import { OverviewCard, OverviewWriting, useOverview } from "./ai-overview";
import { WorkCard } from "./library/work-card";
import {
  type FilterOption,
  ResultFilterContext,
  ResultFilters,
  type ResultOrder,
  useFiltersSlot,
  usePinnedFilters,
} from "./result-filters";
import { Hits } from "./search-hit";
import { SearchingPlaces } from "./search-searching";

/*
 * The search in stages: the status beneath the query, the overview, the filters and each set of
 * results. A hit's own card is `search-hit.tsx`.
 */

/**
 * A body of material among everything's results: a Library section (the hit says which its work
 * is shelved under), with the Quran's verses apart from its introduction and appendices, since the
 * Quran is the verses and the appendices explain them.
 */
type BodyId = ScopeId | "appendices";

/** A body's name as its filter says it. */
const titleOf = (scopes: ReadonlyArray<Scope>, id: BodyId) =>
  id === "appendices"
    ? DOCUMENTS.documents
    : id === "other"
      ? "Elsewhere"
      : scopeIn(scopes, id).label;

/** What a named topic is, beside its name. */
const TOPIC_KINDS = { topic: "Topic", theme: "Theme", figure: "Figure" } as const;

/** The body a hit belongs to. */
const bodyOf = (h: SearchHit): BodyId => bodyOfHit(h) as BodyId;

/**
 * Hits gathered by the body they belong to, the body with the best hit first, but Scripture first
 * where its best comes within `SCRIPTURE_LEADS_WITHIN` of the closest, and the appendices never
 * ahead of Scripture: they explain its verses, so they follow it wherever both answered.
 */
function byScope(hits: SearchHit[]): Array<[BodyId, SearchHit[]]> {
  const groups = new Map<BodyId, SearchHit[]>();
  for (const h of hits) groups.set(bodyOf(h), [...(groups.get(bodyOf(h)) ?? []), h]);
  const best = (list: SearchHit[]) => Math.max(...list.map((h) => h.score));
  const lead = ([id, list]: [BodyId, SearchHit[]]) =>
    id === "scripture" ? best(list) / SCRIPTURE_LEADS_WITHIN : best(list);
  const sorted = [...groups.entries()].sort((a, b) => lead(b) - lead(a));
  const at = sorted.findIndex(([id]) => id === "appendices");
  const quran = sorted.findIndex(([id]) => id === "scripture");
  if (at >= 0 && quran > at) sorted.splice(quran, 0, ...sorted.splice(at, 1));
  return sorted;
}

/**
 * Whether a body holds more than everything's search brought of it: under Everything each source
 * gives its best few, so a source that gave all it may has more behind it.
 */
function holdsMore(items: SearchHit[]): boolean {
  const each = new Map<string, number>();
  for (const h of items) each.set(h.source, (each.get(h.source) ?? 0) + 1);
  return [...each.values()].some((n) => n >= SEARCH_EACH);
}

/**
 * Where a body shown whole goes on from: the Quran to every match of its words, the introduction
 * and appendices to their search within the Quran, and a section not yet searched whole (or that
 * could not be) to its own search.
 */
function BodyMore({
  id,
  all,
  query,
  state,
  surface,
}: {
  id: BodyId;
  all: SearchHit[] | "failed" | undefined;
  query: string;
  state: ReaderState;
  surface: "sheet" | "page";
}) {
  const scopes = useScopes();
  const label =
    id === "scripture"
      ? "Every result in the Quran"
      : id === "appendices"
        ? "More in the appendices"
        : all === "failed"
          ? `More in ${scopeIn(scopes, id).label}`
          : null;
  if (!label) return null;
  return (
    <MoreLink
      href={scopedSearchHref(query, id === "appendices" ? "scripture" : id, state, {
        reader: surface === "sheet",
      })}
    >
      {label}
    </MoreLink>
  );
}

/** A body a search can narrow to: a Library section, which the introduction and appendices are not. */
const isSection = (id: BodyId) => id !== "appendices" && id !== "other";

/** A sura the query names by title, as its row shows it. */
export interface NamedSura {
  number: number;
  title: string;
  transliterated: string;
  verses: number;
}

/** How long the reading of a query stands before the search is shown under way. */
const READING_MS = 350;
/** How long a search runs before the status says it is still searching. */
const SLOW_MS = 3000;
/**
 * How long a search runs before it counts as failed: on a connection that trickles a read never
 * errors, and the results' shapes would stand for good.
 */
const GIVE_UP_MS = 15000;
/** The least the stages stand, so the results never flash in over them. */
const STAGED_MS = 900;
/**
 * How long the results wait, from the start, for the overview: long enough for one written ahead,
 * which settles in under half a second, and short of one being written, which takes about three.
 * Past it the results show and the overview unfolds above them when it comes.
 */
const OVERVIEW_GRACE_MS = 1200;

/** The filter for the closest matches and the suras a query names, ahead of a page's own sets. */
const BEST = "best";
/** How many of everything's results Best matches shows, the closest first, as the Quran's sheet does. */
const BEST_COUNT = 10;
/** How many of each body Best matches shows under Everything, past the top match. */
const BODY_PREVIEW = 2;

/**
 * A search that found nothing, as a state rather than a line (`NoMatches` on the Quran's own
 * results): the glyph, what was searched and where, then the ways on as buttons, SubmissionAI
 * asked the same words in the same scope leading, since a question no passage words outright may
 * still have an answer, and everything when the search was narrowed; beneath, each word on its
 * own, or for one word a search or two the scope is known to answer, as chips under their name. A
 * place in the book ("2:255") is never offered, since it is not another way to say the words.
 */
function WaysOn({
  query,
  scope,
  state,
  reader,
}: {
  query: string;
  scope: ScopeId;
  state: ReaderState;
  /** In the reader, where a search in the Quran is the reader's own. */
  reader: boolean;
}) {
  const scopes = useScopes();
  const typed = query.trim().toLowerCase();
  const words = [...new Set(typed.split(/\s+/).filter((w) => w.length > 1))];
  const tries =
    words.length > 1
      ? words.slice(0, 3)
      : scopeExamples(scope)
          .filter((e) => !/\d/.test(e) && e.toLowerCase() !== typed)
          .slice(0, 2);
  const narrowed = scope !== EVERYTHING;
  return (
    <VStack alignment="center" spacing="lg" className="enter py-section-md text-center">
      <VStack alignment="center">
        <Text as="span" font="title" color="tertiary" aria-hidden className="flex">
          <SearchGlyph className="glyph-text" />
        </Text>
        <Text as="h2" font="heading">
          No matches for “{query}”{narrowed ? ` ${sectionPlace(scopeIn(scopes, scope))}` : ""}
        </Text>
      </VStack>
      <HStack wrap className="justify-center">
        <ButtonLink
          variant="primary"
          href={chatHref(state)}
          onClick={(e) => {
            e.preventDefault();
            handScopeToChat(scope);
            openOverlay({ kind: "chat" }, query);
          }}
        >
          <SparkleGlyph />
          {ASK_ACTION}
        </ButtonLink>
        {narrowed ? (
          <ButtonLink href={scopedSearchHref(query, EVERYTHING, state, { reader })}>
            <SearchGlyph />
            Search everything
          </ButtonLink>
        ) : null}
      </HStack>
      {tries.length ? (
        <VStack alignment="center">
          <Text color="primary" as="h3" font="label">
            {words.length > 1 ? "One word at a time" : "Or try"}
          </Text>
          <fieldset aria-label="Searches to try" className="flex flex-wrap justify-center gap-xs">
            {tries.map((t) => (
              <ChipLink key={t} href={scopedSearchHref(t, scope, state, { reader })}>
                {t}
              </ChipLink>
            ))}
          </fieldset>
        </VStack>
      ) : null}
    </VStack>
  );
}

/**
 * What the search is doing, beneath the query. Under way, it is said to a screen reader alone (how
 * the query was read, the search, the overview being written), the places searched showing it to
 * the eye (`SearchingPlaces`); once the results are in, the filters name each set. A search that
 * found nothing gives way to the ways on, and one that failed is said in the results' own place,
 * with the way to ask again, as every failed read on the site is.
 */
function Status({
  query,
  scope,
  reading,
  searching,
  writing,
  nothing,
  failed,
  wordMatches,
  state,
  reader,
}: {
  query: string;
  scope: ScopeId;
  reading: boolean;
  searching: boolean;
  writing: boolean;
  /** The search is in and found nothing: the ways on stand in its place. */
  nothing: boolean;
  /** The ranked search did not answer. */
  failed: boolean;
  /** The page's own word matches are in, so a failure is of the ranking alone. */
  wordMatches: boolean;
  state: ReaderState;
  /** In the reader, where a search in the Quran is the reader's own. */
  reader: boolean;
}) {
  // One line, the stage under way or how it ended, never a list of steps.
  const stage = nothing
    ? "nothing"
    : failed
      ? "failed"
      : reading
        ? "reading"
        : searching
          ? "searching"
          : writing
            ? "writing"
            : "done";
  const scopes = useScopes();
  const busy = stage === "reading" || stage === "searching" || stage === "writing";
  // A search that runs long says it is still at it.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (stage !== "searching") return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, [stage]);
  const words =
    stage === "reading"
      ? readQuery(query)
      : stage === "searching"
        ? SEARCH_STATUS[slow ? "slow" : "searching"]
        : stage === "writing"
          ? "Writing an overview"
          : stage === "nothing"
            ? `Found nothing${scope === EVERYTHING ? "" : ` ${sectionPlace(scopeIn(scopes, scope))}`}`
            : stage === "failed"
              ? searchFailed(wordMatches)
              : SEARCH_STATUS.done;
  // An empty search is a state of its own, and a search that is in says nothing more: its
  // results, filtered and counted, say what was searched.
  if (stage === "nothing")
    return <WaysOn query={query} scope={scope} state={state} reader={reader} />;
  // Every other stage is said to a screen reader alone: under way, the places searched and the
  // results' shapes say it to the eye (`SearchingPlaces`); in, the results do; failed, the note
  // in their place does.
  return (
    <div role="status" aria-busy={busy || undefined} className="sr-only">
      {words}
    </div>
  );
}

/**
 * A search done in front of the reader, the same on the site's results page and in the Quran's
 * sheet. Beneath the query, its status: how the query was read and the search under way, each
 * ticked as it is done. The results wait until the search is in and, for a moment more, for the
 * overview (OVERVIEW_GRACE_MS), then show whole, the steps giving way to them, from the page's
 * leading edge with the overview beside them (over them on a phone); one that comes later keeps its
 * place there while it is written, and one with nothing to say gives it back. The results are
 * shown one set at a time, chosen by a row of filters over both: Best matches first, with the suras the query names and the closest results
 * (under Everything, the closest of every body together); then,
 * under Everything, each body of material that answered, with the way to all of it; then whatever
 * the page has of its own (the Quran's complete word search, `own`), which reads the choice from
 * ResultFilterContext. The filter names the set, so no title is shown over it. Results open in
 * place, as sheets over the page
 * (`data-in-context`): a verse in its sura, a document at the block found.
 */
export function StagedSearch({
  query,
  scope,
  state,
  surface,
  count,
  title,
  suras = [],
  works = [],
  topics = [],
  own = [],
  children,
}: {
  query: string;
  scope: ScopeId;
  state: ReaderState;
  /** What the page scrolls in, for the pinned titles. */
  surface: "sheet" | "page";
  /** How many documents a scope shows; the service's own bound without it. */
  count?: number;
  /** The title over a scope's one set, where the page has others beneath it. */
  title?: string;
  /**
   * The suras the query names by title ("joseph" names Sura 12): before every ranked result,
   * since a reader who types a sura's name most likely means the sura.
   */
  suras?: NamedSura[];
  /**
   * The Library's works the query names by title or credit, under a Library scope: the works
   * the index does not read (a Quran edition, a file with no text) are found by their names.
   */
  works?: LibraryTile[];
  /**
   * The topics, themes and figures the query names (`topicsNamed`), under Everything: a few, each
   * the way to its page, as a work the query names is.
   */
  topics?: NamedTopic[];
  /** The page's own sets that follow, each a filter of its own once it holds something. */
  own?: OwnSet[];
  children?: ReactNode;
}) {
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [reading, setReading] = useState(true);
  const [revealed, setRevealed] = useState(false);
  // The best matches and each set (a body of material under Everything, a set of the Quran's word
  // search) are shown one at a time, chosen in a row of filters; the filter names the set, so no
  // title repeats it.
  const [filter, setFilter] = useState<string | null>(null);
  const [order, setOrder] = useState<ResultOrder>("relevance");
  // Each section of everything's results as a whole, searched when its filter is chosen: the
  // filter shows all of the section, not the few Best matches drew from it.
  const [whole, setWhole] = useState<Record<string, SearchHit[] | "failed">>({});
  const started = useRef(Date.now());
  // Asked together with the search, so neither waits on the other, and let go when the search
  // finds nothing: an overview of nothing found has nothing to stand on.
  const overview = useOverview(query, scope, hits?.length !== 0);
  // Whether the overview was in when the results showed: if not, it unfolds when it comes.
  const withResults = useRef(false);
  // The filters, pinned, and where a set chosen from past them lands.
  const { anchor, row, land } = usePinnedFilters();
  const page = surface === "page";
  // On the site's page the filters stand in its header, under the query.
  const slot = useFiltersSlot();
  const router = useRouter();
  // Scripture under Everything is every result in the Quran: choosing it searches the Quran
  // itself rather than showing the few Everything drew from it with a way on beneath, as the app.
  const choose = (id: string) => {
    if (scope === EVERYTHING && id === "scripture")
      router.push(scopedSearchHref(query, "scripture", state, { reader: !page }));
    else setFilter(id);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: a retry repeats the same search
  useEffect(() => {
    const asking = new AbortController();
    const deadline = setTimeout(() => {
      setFailed(true);
      asking.abort();
    }, GIVE_UP_MS);
    searchEverything(query, scope, { ...(count ? { count } : {}), signal: asking.signal })
      .then((r) => setHits(r.hits))
      .catch(() => {
        if (!asking.signal.aborted) setFailed(true);
      })
      .finally(() => clearTimeout(deadline));
    return () => {
      clearTimeout(deadline);
      asking.abort();
    };
  }, [query, scope, count, attempt]);

  useEffect(() => {
    const timer = setTimeout(() => setReading(false), READING_MS);
    return () => clearTimeout(timer);
  }, []);

  const done = hits !== null || failed;
  useEffect(() => {
    if (!done || revealed) return;
    const at = overview.settled
      ? started.current + STAGED_MS
      : started.current + Math.max(STAGED_MS, OVERVIEW_GRACE_MS);
    const timer = setTimeout(
      () => {
        withResults.current = overview.answer !== null;
        setRevealed(true);
      },
      Math.max(0, at - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [done, revealed, overview.settled, overview.answer]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new search starts its sections afresh
  useEffect(() => setWhole({}), [query, scope]);

  // The overview stands beside the results, or is being written there.
  const beside = overview.answer !== null || !overview.settled;

  const retry = () => {
    setFailed(false);
    setHits(null);
    setAttempt((n) => n + 1);
  };

  const scopes = useScopes();
  const groups = hits ? byScope(hits) : [];
  const found = own.filter((t) => t.count > 0);
  // Under Everything, each body of material that answered is a filter of its own, and Best matches
  // is the closest of all of them together.
  const bodies = scope === EVERYTHING ? groups : [];
  const ranked = hits ? [...hits].sort((a, b) => b.score - a.score) : [];
  const top = ranked[0];
  // Best matches is a choice while it holds something, or says why it does not; then each body and
  // each of the page's own sets with results. The first there is stands until a reader chooses.
  const best = Boolean(
    suras.length || works.length || topics.length || hits?.length || failed || !found.length,
  );
  // Best matches says how many it holds; every other set is a way in, its name and a chevron,
  // with no count: under Everything a section's count was the few Best matches drew from it and
  // grew once it was searched whole. As the app sets them.
  const bestCount = suras.length + works.length + topics.length + (hits?.length ?? 0);
  const options: FilterOption[] = [
    ...(best ? [{ id: BEST, label: "Best matches", count: bestCount || undefined }] : []),
    ...bodies.map(([id]) => ({ id, label: titleOf(scopes, id), opens: true })),
    ...found.map((t) => ({ id: t.id, label: t.label, opens: true })),
  ];
  const filtering = options.length > 1;
  const chosen = filter && options.some((o) => o.id === filter) ? filter : (options[0]?.id ?? BEST);
  const showBest = !filtering || chosen === BEST;
  // The section chosen, searched whole once, in place.
  const wanted =
    scope === EVERYTHING && isSection(chosen) && bodies.some(([id]) => id === chosen)
      ? chosen
      : null;
  useEffect(() => {
    if (!wanted || whole[wanted]) return;
    const asking = new AbortController();
    const deadline = setTimeout(() => {
      setWhole((w) => ({ ...w, [wanted]: "failed" }));
      asking.abort();
    }, GIVE_UP_MS);
    searchEverything(query, wanted, { signal: asking.signal })
      // A section's search reaches what everything shows apart (the Quran's appendices).
      .then((r) =>
        setWhole((w) => ({ ...w, [wanted]: r.hits.filter((h) => bodyOf(h) === wanted) })),
      )
      .catch(() => {
        if (!asking.signal.aborted) setWhole((w) => ({ ...w, [wanted]: "failed" }));
      })
      .finally(() => clearTimeout(deadline));
    return () => {
      clearTimeout(deadline);
      asking.abort();
    };
  }, [wanted, whole, query]);
  // Nothing anywhere, said in the status rather than as a page of its own.
  const nothing =
    revealed &&
    hits?.length === 0 &&
    !suras.length &&
    !works.length &&
    !topics.length &&
    !found.length;
  const filters =
    filtering && revealed && !nothing ? (
      <ResultFilters
        options={options}
        value={chosen}
        onChange={choose}
        order={order}
        onOrder={setOrder}
        // Only the word search has a book order to offer.
        showOrder={found.some((t) => t.id === chosen)}
        // In the header they are the top of the page already; pinned, a set lands under the row.
        {...(slot ? {} : { onBack: land })}
      />
    ) : null;

  // While the search runs, the places it looks in, as the filters will name them; once it is in,
  // the filters themselves, settled, so the row the results bring is already standing.
  const places = done
    ? options
    : [
        { id: BEST, label: "Best matches" },
        ...(scope === EVERYTHING
          ? scopes
              .filter((s) => s.id !== EVERYTHING)
              .map((s) => ({ id: s.id, label: titleOf(scopes, s.id), opens: true }))
          : []),
        ...own.map((t) => ({ id: t.id, label: t.label, opens: true })),
      ];

  // The works the query names lead a Library section; under Everything the closest results do, and
  // the works follow them under their title.
  const after = scope === EVERYTHING && Boolean(hits?.length);
  const named = works.length ? (
    <div className={after ? "pt-lg" : "pb-lg"}>
      <ResultSection id="results-works" title="Works" surface={surface} bare={!after}>
        <Grid cols={2} base={1} lg={beside ? 2 : 3} spacing="md" className="auto-rows-fr">
          {works.map((w) => (
            <WorkCard key={w.id} work={w} look={shelfLook(works)} />
          ))}
        </Grid>
      </ResultSection>
    </div>
  ) : null;

  return (
    <>
      <Status
        query={query}
        scope={scope}
        reading={reading}
        // The search ticks the moment it is in; the overview's line stands while it is written.
        searching={!done}
        writing={!overview.settled}
        nothing={nothing}
        failed={revealed && failed}
        wordMatches={found.length > 0}
        state={state}
        reader={!page}
      />
      {revealed ? null : <SearchingPlaces places={places} landed={done} />}
      {revealed ? (
        <>
          {filters && slot ? (
            createPortal(
              <nav aria-label="Show" className="flex items-center gap-xs">
                {filters}
              </nav>,
              slot,
            )
          ) : filters ? (
            <>
              <div ref={anchor} className="results-anchor" />
              {/* Pinned, so another set is never a scroll back up away. */}
              <nav
                ref={row}
                aria-label="Show"
                className="results-bar sheet-lead mb-md flex items-center gap-xs py-sm"
              >
                {filters}
              </nav>
            </>
          ) : null}
          <div className="results-layout">
            {/* Beside every set on a wide page. On a phone it stands over the best matches alone, so
              a set chosen opens on its own first result. */}
            {overview.answer ? (
              <aside className={showBest ? "results-aside" : "results-aside max-md:hidden"}>
                <OverviewCard
                  answer={overview.answer}
                  query={query}
                  scope={scope}
                  state={state}
                  unfold={!withResults.current}
                />
              </aside>
            ) : !overview.settled && !nothing ? (
              <aside aria-hidden className="results-aside max-md:hidden">
                <OverviewWriting />
              </aside>
            ) : null}
            <div className="min-w-0">
              {/* The filter names what is shown, so no set has a title in sight. */}
              <div className="enter" data-in-context hidden={!showBest}>
                {after ? null : named}
                {topics.length ? (
                  <div className="pb-lg">
                    <ResultSection id="results-topics" title="Topics" surface={surface} bare>
                      <List>
                        {topics.map((t) => (
                          <Row
                            key={t.slug}
                            title={t.title}
                            meta={TOPIC_KINDS[t.kind]}
                            href={topicHref(state, t.slug)}
                          />
                        ))}
                      </List>
                    </ResultSection>
                  </div>
                ) : null}
                {suras.length ? (
                  <div className="pb-lg">
                    <ResultSection id="results-suras" title="Suras" surface={surface} bare>
                      <List>
                        {suras.map((c) => (
                          <Row
                            key={c.number}
                            leading={c.number}
                            title={c.title}
                            meta={c.transliterated}
                            trailing={c.verses}
                            href={suraHref(state, c.number)}
                          />
                        ))}
                      </List>
                    </ResultSection>
                  </div>
                ) : null}
                {failed ? (
                  <div className="pb-lg">
                    <EmptyState action={<Button onClick={retry}>{TRY_AGAIN}</Button>}>
                      {searchFailed(found.length > 0)}
                      {found.length ? (
                        <>
                          <br />
                          The matches of the words are in their own filters.
                        </>
                      ) : null}
                    </EmptyState>
                  </div>
                ) : null}
                {hits?.length && surface === "sheet" && state.primary !== "english" ? (
                  <Text font="caption" className="pb-sm">
                    The closest matches are from the English library.
                  </Text>
                ) : null}
                {hits?.length && scope === EVERYTHING && bodies.length > 1 ? (
                  // Under Everything, the closest result leads alone, then each body of material with
                  // its best few and the way to the rest of its set, so a search reads by kind.
                  <VStack spacing="lg">
                    {top ? (
                      <ResultSection id="results-top" title="Top match" surface={surface}>
                        <Hits hits={[top]} state={state} />
                      </ResultSection>
                    ) : null}
                    {bodies.map(([id, items]) => {
                      const rest = items.filter((h) => h !== top).slice(0, BODY_PREVIEW);
                      if (!rest.length) return null;
                      return (
                        <ResultSection
                          key={id}
                          id={`results-preview-${id}`}
                          title={titleOf(scopes, id)}
                          surface={surface}
                        >
                          <VStack spacing="sm">
                            <Hits hits={rest} state={state} />
                            {items.length >
                              rest.length + (items.includes(top as SearchHit) ? 1 : 0) ||
                            holdsMore(items) ? (
                              <MoreLink
                                as="button"
                                type="button"
                                onClick={() => {
                                  choose(id);
                                  land();
                                }}
                              >
                                All of {titleOf(scopes, id)}
                              </MoreLink>
                            ) : null}
                          </VStack>
                        </ResultSection>
                      );
                    })}
                  </VStack>
                ) : hits?.length ? (
                  <ResultSection
                    id={`results-${scope}`}
                    title={title ?? scopeIn(scopes, scope).label}
                    surface={surface}
                    bare
                  >
                    <Hits
                      hits={scope === EVERYTHING ? ranked.slice(0, BEST_COUNT) : scopeOrder(hits)}
                      state={state}
                    />
                    {scope !== EVERYTHING && !count && hits.length >= SEARCH_LIMIT ? (
                      <Text font="caption" className="pt-sm">
                        {closestOf(SEARCH_LIMIT)}
                      </Text>
                    ) : null}
                  </ResultSection>
                ) : null}
                {after ? named : null}
              </div>
              {bodies.map(([id, items]) => {
                const all = whole[id];
                const shown = Array.isArray(all) ? all : items;
                return (
                  <div key={id} className="enter" data-in-context hidden={chosen !== id}>
                    <ResultSection
                      id={`results-${id}`}
                      title={titleOf(scopes, id)}
                      surface={surface}
                      bare
                    >
                      <VStack spacing="sm">
                        <Hits hits={shown} state={state} />
                        {Array.isArray(all) && all.length >= SEARCH_LIMIT ? (
                          <Text font="caption" className="pt-sm">
                            {closestOf(SEARCH_LIMIT)}
                          </Text>
                        ) : null}
                        <BodyMore id={id} all={all} query={query} state={state} surface={surface} />
                      </VStack>
                    </ResultSection>
                  </div>
                );
              })}
              {/* The page's own sets read the filter from here; with none of them chosen they show
              nothing, and with none found there is nothing of theirs to show. */}
              {children && filtering ? (
                <div className="enter" hidden={showBest || bodies.some(([id]) => id === chosen)}>
                  <ResultFilterContext.Provider value={{ filter: chosen, order }}>
                    {children}
                  </ResultFilterContext.Provider>
                </div>
              ) : null}
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}
