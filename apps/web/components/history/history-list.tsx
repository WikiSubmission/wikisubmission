"use client";

import { PageSheetActions, PageSheetButton, useInPageSheet } from "@ws/reader";
import { site } from "@ws/site";
import {
  BookGlyph,
  ChevronGlyph,
  Chip,
  ChipGroup,
  CloseGlyph,
  cn,
  DocumentGlyph,
  EllipsisGlyph,
  EmptyState,
  FieldDialog,
  focusRing,
  GlyphButton,
  HStack,
  Menu,
  Option,
  OptionList,
  SearchField,
  SearchGlyph,
  SparkleGlyph,
  Table,
  TableRow,
  Text,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  HISTORY,
  HISTORY_ALL,
  HISTORY_ASKED,
  HISTORY_CHATS_KEPT,
  HISTORY_EMPTY,
  HISTORY_FIND,
  HISTORY_FORGET,
  HISTORY_FORGET_ALL,
  HISTORY_FORGET_HOUR,
  HISTORY_FORGET_NOTE,
  HISTORY_FORGET_ONE,
  HISTORY_FORGET_TODAY,
  HISTORY_GUEST,
  HISTORY_LISTENED,
  HISTORY_LISTENING,
  HISTORY_MENU,
  HISTORY_NOT_DONE,
  HISTORY_PAUSE,
  HISTORY_PAUSED,
  HISTORY_QUESTIONS,
  HISTORY_READING,
  HISTORY_RESUME,
  HISTORY_SEARCHED,
  HISTORY_SEARCHES,
} from "../../content/history";
import { type ChatQuestions, chatQuestions } from "../../lib/ai/chat-saved";
import { openSavedChat } from "../../lib/ai/chat-session";
import { browserAuth } from "../../lib/auth/client";
import { agoShort } from "../../lib/format";
import { byWhen, type SearchEntry, spent, type Visit } from "../../lib/history";
import { browserQuran } from "../../lib/quran/browser";
import {
  type AppendixSummary,
  type ChapterSummary,
  chatHref,
  type ReaderState,
} from "../../lib/reader/href";
import { keptScopeLabel, keptSearchHref } from "../../lib/search/scopes";
import { useScopes } from "../../lib/search/scopes-context";
import { useAsync } from "../../lib/use-async";
import { Failure } from "../failure";
import { SignInNote } from "../sign-in-note";
import { matches } from "./facts";
import { useHistory } from "./history";
import { visitRow } from "./visit-row";

/** A row's forget, its glyph at the card's text inset from the edge rather than a target's half-width further in. */
const FORGET = "-me-sm";

/**
 * One entry as History's row sets it, as the app's rows are: its kind's glyph in the third ink
 * level with its first line, then its name, the words beneath where it has them (two lines of a
 * verse name it; a long one whole drowned the rows around it), and its facts in the caption.
 */
function HistoryRow({
  glyph,
  title,
  about,
  facts,
}: {
  glyph: ReactNode;
  title: string;
  about?: string | undefined;
  facts: string;
}) {
  return (
    <span className="flex items-start gap-sm">
      <Text as="span" color="tertiary" aria-hidden className="flex h-lh shrink-0 items-center">
        {glyph}
      </Text>
      <span className="flex min-w-0 flex-col">
        <span>{title}</span>
        {about ? (
          <Text as="span" font="subhead" color="secondary" className="line-clamp-2">
            {about}
          </Text>
        ) : null}
        <Text as="span" font="caption" color="tertiary">
          {facts}
        </Text>
      </span>
    </span>
  );
}

/** What the list reads in the browser to name what was read. */
interface Named {
  verses: Map<string, string>;
  works: Map<string, string>;
  suras: Map<number, string>;
  appendices: Map<number, string>;
}

type Forgetting = "hour" | "today" | "all";

/**
 * What the one list holds: everything, the visits, the visits listened to, the searches, or the
 * questions asked of SubmissionAI.
 */
type Filter = keyof typeof HISTORY_EMPTY;

const FILTERS: ReadonlyArray<[Filter, string]> = [
  ["all", HISTORY_ALL],
  ["reading", HISTORY_READING],
  ["listening", HISTORY_LISTENING],
  ["searches", HISTORY_SEARCHES],
  ["questions", HISTORY_QUESTIONS],
];

/** A row of the list: a visit, a search, or a chat's questions on a day, by when last made. */
type Entry =
  | { visit: Visit; at: string }
  | { search: SearchEntry; at: string }
  | { asked: ChatQuestions; at: string };

/** What the list says when the account's history could not be read. */
const HISTORY_FAILED = "Your history could not be loaded. Reload to try again.";

/** A moment as a row gives it: how long ago (`agoShort`), the same in every period, as the app's. */
const when = (iso: string) => agoShort(iso);

/**
 * What the reader has read, listened to and searched, as docs/Features/history.md sets it: one
 * list, visits and searches together, grouped by when (Today, Yesterday, Previous 7 Days, Previous
 * 30 Days, then each month), the latest first, narrowed by its chips (All, Reading, Listening,
 * Searches, Questions), with a field that finds within it. A
 * visit's row names what was read and opens it where the reader left it, with when, how long and
 * how far beneath; a search's runs it again; signed in, a chat's questions on a day are one row,
 * the latest of them, resuming the chat, under All and Questions. Each row is forgotten from its x; the menu forgets the
 * last hour, today or everything (asked first) and pauses or resumes history. Opening the list
 * reads the account's again, so what was read in the app or another tab is in it.
 */
export function HistoryList({
  state,
  chapters,
  appendices,
}: {
  state: ReaderState;
  chapters?: readonly ChapterSummary[] | undefined;
  appendices?: readonly AppendixSummary[] | undefined;
}) {
  const history = useHistory();
  const scopes = useScopes();
  const [filter, setFilter] = useState<Filter>("all");
  const router = useRouter();
  // Signed in, the questions asked of SubmissionAI, beside the searches; a guest's chats are kept
  // nowhere to read back.
  const [asked, setAsked] = useState<ChatQuestions[]>([]);
  const signedIn = history?.signedIn === true;
  useEffect(() => {
    if (!signedIn) return;
    chatQuestions()
      .then(setAsked)
      .catch(() => setAsked([]));
  }, [signedIn]);
  // An address may name the filter to open on (`?view=searches`), as the app's link to History
  // from its search does; the app reads the same address.
  useEffect(() => {
    const view = new URLSearchParams(window.location.search).get("view");
    const named = FILTERS.find(([id]) => id === view);
    if (named) setFilter(named[0]);
  }, []);
  /** The periods folded away by their headings' chevrons. */
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const fold = (title: string) =>
    setFolded((was) => {
      const next = new Set(was);
      if (!next.delete(title)) next.add(title);
      return next;
    });
  const [query, setQuery] = useState("");
  const [menu, setMenu] = useState(false);
  const [forgetting, setForgetting] = useState<Forgetting | null>(null);
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const control = useRef<HTMLSpanElement>(null);
  // In a sheet the menu is the bar's ellipsis, as the app's bar holds it; else it stands by the chips.
  const inSheet = useInPageSheet();
  const refresh = history?.refresh;
  useEffect(() => {
    refresh?.(true);
  }, [refresh]);

  const visits = history?.visits ?? null;
  const verseKeys = [
    ...new Set((visits ?? []).filter((v) => v.kind === "verse").map((v) => v.ref)),
  ];
  const slugs = [...new Set((visits ?? []).filter((v) => v.kind === "work").map((v) => v.ref))];
  const suras = !chapters && (visits ?? []).some((v) => v.kind === "chapter");
  const documents = !appendices && (visits ?? []).some((v) => v.kind === "appendix");
  const wanted = visits
    ? JSON.stringify([state.primary, verseKeys.sort(), slugs.sort(), suras, documents])
    : null;
  const named = useAsync<Named>(wanted && `history ${wanted}`, async () => {
    const quran = browserQuran();
    const [verses, works, suraList, appendixList] = await Promise.all([
      quran.verseTexts(verseKeys, state.primary),
      slugs.length
        ? browserAuth().from("library_catalog").select("slug, title").in("slug", slugs)
        : Promise.resolve({ data: [] as Array<{ slug: string | null; title: string | null }> }),
      suras ? quran.chapters(state.primary) : [],
      documents ? quran.appendices() : [],
    ]);
    return {
      verses: new Map(verses.map((v) => [v.key, v.text])),
      works: new Map((works.data ?? []).map((w) => [w.slug ?? "", w.title ?? ""])),
      suras: new Map(suraList.map((c) => [c.number, c.title])),
      appendices: new Map(appendixList.map((a) => [a.number, a.title])),
    };
  });
  // The names last read stand while a change reads them again, so a row does not blank.
  const last = useRef<Named | null>(null);
  if (named.state === "done") last.current = named.value;
  const names = last.current;

  // The account's history could not be read: said, rather than an empty list that says nothing
  // was kept. Opening the list again reads it again.
  if (history?.failed) return <EmptyState>{HISTORY_FAILED}</EmptyState>;
  if (!history || visits === null || history.searches === null) return null;
  if (!names && named.state === "loading") return null;

  const suraName = (n: number) =>
    chapters ? chapters.find((c) => c.number === n)?.title : names?.suras.get(n);
  const appendixName = (n: number) =>
    appendices ? appendices.find((a) => a.number === n)?.title : names?.appendices.get(n);

  /** A visit as its row reads: its name, what it is, the words beneath, where it opens, how far. */
  const rowOf = (v: Visit) =>
    visitRow(v, state, {
      sura: suraName,
      appendix: appendixName,
      verse: (key) => names?.verses.get(key),
      work: (slug) => names?.works.get(slug),
    });

  // Every word typed, anywhere in the row's text together, as the app's field finds.
  const found = (...parts: Array<string | undefined>) => matches(query, ...parts);
  const kept = filter === "listening" ? visits.filter((v) => v.listened) : visits;
  const shownVisits =
    filter === "searches" || filter === "questions"
      ? []
      : kept.filter((v) => {
          const r = rowOf(v);
          return found(r.title, r.what, r.about);
        });
  const shownSearches =
    filter === "all" || filter === "searches" ? history.searches.filter((s) => found(s.query)) : [];
  const shownAsked =
    filter === "all" || filter === "questions" ? asked.filter((a) => found(a.latest)) : [];
  const entries: Entry[] = [
    ...shownVisits.map((visit) => ({ visit, at: visit.last_at })),
    ...shownSearches.map((search) => ({ search, at: search.searched_at })),
    ...shownAsked.map((a) => ({ asked: a, at: a.at })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const empty =
    filter === "all"
      ? !visits.length && !history.searches.length && !asked.length
      : filter === "reading"
        ? !visits.length
        : filter === "listening"
          ? !visits.some((v) => v.listened)
          : filter === "searches"
            ? !history.searches.length
            : !asked.length;
  const now = Date.now();

  /** A visit's row: what was read, opening where it was left, with when, how long and how far. */
  const visitEntry = (v: Visit) => {
    const r = rowOf(v);
    const facts = [
      r.what,
      when(v.last_at),
      spent(v.seconds),
      r.far,
      v.listened ? HISTORY_LISTENED : undefined,
    ].filter(Boolean);
    return (
      <TableRow
        key={v.id}
        href={r.href}
        cells={{
          title: (
            <HistoryRow
              glyph={v.kind === "chapter" || v.kind === "verse" ? <BookGlyph /> : <DocumentGlyph />}
              title={r.title}
              about={r.about}
              facts={facts.join(" · ")}
            />
          ),
          forget: (
            <GlyphButton
              aria-label={`${HISTORY_FORGET_ONE}, ${r.title}`}
              title={HISTORY_FORGET_ONE}
              className={FORGET}
              onClick={async () => {
                if (!(await history.forgetEntry("reading", v.id)))
                  setWhy("History could not be changed. Try again.");
              }}
            >
              <CloseGlyph />
            </GlyphButton>
          ),
        }}
      />
    );
  };

  /** A search's row: its words, where it ran and when, running it again. */
  const searchEntry = (s: SearchEntry) => {
    const scope = keptScopeLabel(scopes, s.scope);
    return (
      <TableRow
        key={s.id}
        href={keptSearchHref(s, state)}
        cells={{
          title: (
            <HistoryRow
              glyph={<SearchGlyph />}
              title={s.query}
              facts={[HISTORY_SEARCHED, scope, when(s.searched_at)].join(" · ")}
            />
          ),
          forget: (
            <GlyphButton
              aria-label={`${HISTORY_FORGET_ONE}, ${s.query}`}
              title={HISTORY_FORGET_ONE}
              className={FORGET}
              onClick={async () => {
                if (!(await history.forgetEntry("searches", s.id)))
                  setWhy("History could not be changed. Try again.");
              }}
            >
              <CloseGlyph />
            </GlyphButton>
          ),
        }}
      />
    );
  };

  /** A chat's questions on a day: the latest, how many, and when, resuming the chat in its sheet. */
  const askedEntry = (a: ChatQuestions) => (
    <TableRow
      key={a.id}
      onSelect={() => {
        // A chat removed since, or one that cannot be read now, is said in the list's own line.
        void openSavedChat(a.conversation).then(
          () => router.push(chatHref(state)),
          () => setWhy("That chat could not be opened."),
        );
      }}
      cells={{
        title: (
          <HistoryRow
            glyph={<SparkleGlyph />}
            title={a.latest}
            facts={[
              a.count > 1 ? `${HISTORY_ASKED}, ${a.count} questions` : HISTORY_ASKED,
              when(a.at),
            ].join(" · ")}
          />
        ),
        // A chat is removed from Chats, with its answers, not from here.
        forget: null,
      }}
    />
  );

  const forget = async (what: Forgetting) => {
    setBusy(true);
    const since =
      what === "all"
        ? null
        : what === "hour"
          ? new Date(now - 3_600_000)
          : new Date(new Date().setHours(0, 0, 0, 0));
    const done = await history.forget("all", since);
    setBusy(false);
    if (done) setForgetting(null);
    else setWhy(HISTORY_NOT_DONE);
  };

  const pause = async () => {
    setMenu(false);
    const done = await history.setPaused(!history.paused);
    if (!done) setWhy(HISTORY_NOT_DONE);
  };

  const choose = (what: Forgetting) => {
    setMenu(false);
    setWhy(null);
    setForgetting(what);
  };

  const options = (
    <span ref={control} className="inline-flex">
      {inSheet ? (
        <PageSheetButton
          aria-label={HISTORY_MENU}
          title={HISTORY_MENU}
          aria-haspopup="dialog"
          aria-expanded={menu}
          onClick={() => setMenu((m) => !m)}
        >
          <EllipsisGlyph />
        </PageSheetButton>
      ) : (
        <GlyphButton
          aria-label={HISTORY_MENU}
          title={HISTORY_MENU}
          aria-haspopup="dialog"
          aria-expanded={menu}
          onClick={() => setMenu((m) => !m)}
        >
          <EllipsisGlyph />
        </GlyphButton>
      )}
    </span>
  );

  return (
    <VStack spacing="md">
      <HStack spacing="sm">
        <ChipGroup label={HISTORY} scroll className="flex-1">
          {FILTERS.map(([id, name]) => (
            <Chip key={id} selected={filter === id} onClick={() => setFilter(id)}>
              {name}
            </Chip>
          ))}
        </ChipGroup>
        {inSheet ? <PageSheetActions>{options}</PageSheetActions> : options}
        <Menu
          anchor={control}
          open={menu}
          onClose={() => setMenu(false)}
          trailing
          aria-label={HISTORY_MENU}
        >
          <OptionList>
            <Option
              title={history.paused ? HISTORY_RESUME : HISTORY_PAUSE}
              onClick={() => void pause()}
            />
            <Option title={HISTORY_FORGET_HOUR} onClick={() => choose("hour")} />
            <Option title={HISTORY_FORGET_TODAY} onClick={() => choose("today")} />
            <Option title={HISTORY_FORGET_ALL} destructive onClick={() => choose("all")} />
          </OptionList>
        </Menu>
      </HStack>
      {history.paused ? <Text font="caption">{HISTORY_PAUSED}</Text> : null}
      {why && !forgetting ? <Failure why={why} /> : null}
      {empty ? (
        <EmptyState>{HISTORY_EMPTY[filter]}</EmptyState>
      ) : (
        <>
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder={HISTORY_FIND}
            aria-label={HISTORY_FIND}
          />
          {byWhen(entries, (e) => e.at, now).map((group) => {
            const open = !folded.has(group.title);
            return (
              <VStack key={group.title} spacing="sm">
                {/* The period's name with the accent chevron at its end, folding its rows away.
                    It stays pinned below the sheet's bar (or the navbar, on the page) while its
                    rows pass beneath, as the app's plain list pins it (`.result-section-head`, as
                    a set of results' title is), on its surface's solid fill so no row shows
                    through. */}
                <Text
                  as="h2"
                  font="label"
                  className="result-section-head"
                  data-surface={inSheet ? "sheet" : "page"}
                >
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => fold(group.title)}
                    className={cn(
                      "flex w-full items-center justify-between gap-sm text-start",
                      focusRing,
                    )}
                  >
                    {group.title}
                    <ChevronGlyph
                      direction="down"
                      color="tertiary"
                      className={cn("transition-transform duration-settle", !open && "-rotate-90")}
                    />
                  </button>
                </Text>
                {open ? (
                  <Table
                    label={group.title}
                    // The period's heading names the card; a head on every card repeated the page's.
                    head={false}
                    columns={[
                      { key: "title", header: HISTORY, kind: "primary", size: "grow", wrap: true },
                      { key: "forget", header: "", kind: "control", alignment: "trailing" },
                    ]}
                  >
                    {group.items.map((e) =>
                      "visit" in e
                        ? visitEntry(e.visit)
                        : "search" in e
                          ? searchEntry(e.search)
                          : askedEntry(e.asked),
                    )}
                  </Table>
                ) : null}
              </VStack>
            );
          })}
        </>
      )}
      <FieldDialog
        open={forgetting !== null}
        onClose={() => setForgetting(null)}
        title={
          forgetting === "hour"
            ? HISTORY_FORGET_HOUR
            : forgetting === "today"
              ? HISTORY_FORGET_TODAY
              : HISTORY_FORGET_ALL
        }
        note={
          asked.length
            ? `${HISTORY_FORGET_NOTE[forgetting ?? "all"]} ${HISTORY_CHATS_KEPT}`
            : HISTORY_FORGET_NOTE[forgetting ?? "all"]
        }
        destructive
        busy={busy}
        error={forgetting ? why : null}
        saveLabel={HISTORY_FORGET}
        onSave={() => {
          if (forgetting) void forget(forgetting);
        }}
      />
      {history.signedIn ? null : <SignInNote title={HISTORY_GUEST} next={site.history} />}
    </VStack>
  );
}
