"use client";

import {
  BookGlyph,
  Button,
  ChevronGlyph,
  ChipLink,
  DocumentGlyph,
  HStack,
  Menu,
  NavLink,
  Option,
  OptionList,
  Rail,
  SearchGlyph,
  Spacer,
  SparkleGlyph,
  Text,
  VStack,
} from "@ws/ui";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import { ASK_ACTION } from "../content/assistant";
import {
  HISTORY_FORGET_ALL,
  HISTORY_FORGET_NOTE,
  HISTORY_FORGET_ONE,
  HISTORY_NOT_DONE,
} from "../content/history";
import { BEFORE_SEARCH } from "../content/search";
import { aiConfigured } from "../lib/ai";
import { listSavedChats, type SavedChat } from "../lib/ai/chat-saved";
import { chatAnew, handScopeToChat, openSavedChat } from "../lib/ai/chat-session";
import { browserAuth } from "../lib/auth/client";
import { useViewer } from "../lib/auth/viewer";
import { browserQuran } from "../lib/quran/browser";
import { chatHref, chatsHref, plainState, readerStateFrom } from "../lib/reader/href";
import { openOverlay, useAddressSearch } from "../lib/reader/overlay";
import { quranQuery } from "../lib/reader/params";
import { latestRecents, pillTitle } from "../lib/search/before";
import { EVERYTHING, type ScopeId, scopedSearchHref, scopeLabel } from "../lib/search/scopes";
import { useScopes } from "../lib/search/scopes-context";
import { useAsync } from "../lib/use-async";
import { useHistory } from "./history/history";
import { visitRow } from "./history/visit-row";

/** How many of history's latest stand before a search; the rest are History's. */
const SHOWN = 5;
/** How many of the account's latest chats the row offers. */
const CHATS = 8;

/** What names the latest visits: the suras', appendices' and works' titles, a verse's words. */
interface Named {
  suras: Map<number, string>;
  appendices: Map<number, string>;
  verses: Map<string, string>;
  works: Map<string, string>;
}

/**
 * What stands before a search, as the app's search holds it (`BeforeSearch`): the way to ask
 * SubmissionAI rather than search, with the account's latest chats beside it, each picking its
 * chat up where it was left, after Chats (the whole list); then Recent, history's latest few of
 * every kind as a row of chips like the rows around it, each with its kind's glyph and what it is
 * in the quieter ink, a thing looked at opening where it was left and a search running again,
 * each forgotten on its own from its x, all of them with Clear (asked first), and the heading's
 * chevron to History. In the site search's dock (`dock`) the controls take the glass and a choice
 * goes through `onChoose`, which closes the dock; on the empty results page they are the page's
 * own.
 */
export function BeforeSearch({
  scope = EVERYTHING,
  dock = false,
  onChoose,
  onLeave,
}: {
  /** Where an answer draws on, as the search was set. */
  scope?: ScopeId;
  dock?: boolean;
  /** Opens an address from the dock, which closes it. */
  onChoose?: (href: string) => void;
  /** The dock closing before the chat or History rises over the page. */
  onLeave?: () => void;
}) {
  const history = useHistory();
  const scopes = useScopes();
  const { viewer } = useViewer();
  const account = viewer?.id ?? null;
  const [chats, setChats] = useState<SavedChat[]>([]);
  const [clearing, setClearing] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const clear = useRef<HTMLSpanElement>(null);
  // The reader's settings this page's address carries, so a search run again or a reading opened
  // from Recent keeps the languages it is read in.
  const state = readerStateFrom(quranQuery(new URLSearchParams(useAddressSearch())));

  // Read again each time this is shown, so a chat just had leads the row.
  useEffect(() => {
    if (!aiConfigured || !account) {
      setChats([]);
      return;
    }
    let live = true;
    listSavedChats(0)
      .then((list) => live && setChats(list.slice(0, CHATS)))
      .catch(() => live && setChats([]));
    return () => {
      live = false;
    };
  }, [account]);

  const recents =
    history && !history.paused
      ? latestRecents(history.visits ?? [], history.searches ?? [], SHOWN)
      : [];
  const visits = recents.flatMap((r) => ("visit" in r ? [r.visit] : []));
  const want = (kind: string) => visits.filter((v) => v.kind === kind).map((v) => v.ref);
  const verseKeys = want("verse");
  const slugs = want("work");
  const suras = want("chapter").length > 0;
  const documents = want("appendix").length > 0;
  const named = useAsync<Named>(
    visits.length ? `before ${JSON.stringify([verseKeys, slugs, suras, documents])}` : null,
    async () => {
      const quran = browserQuran();
      const [verses, works, suraList, appendixList] = await Promise.all([
        verseKeys.length ? quran.verseTexts(verseKeys, plainState.primary) : [],
        slugs.length
          ? browserAuth().from("library_catalog").select("slug, title").in("slug", slugs)
          : Promise.resolve({ data: [] as Array<{ slug: string | null; title: string | null }> }),
        suras ? quran.chapters(plainState.primary) : [],
        documents ? quran.appendices() : [],
      ]);
      return {
        verses: new Map(verses.map((v) => [v.key, v.text])),
        works: new Map((works.data ?? []).map((w) => [w.slug ?? "", w.title ?? ""])),
        suras: new Map(suraList.map((c) => [c.number, c.title])),
        appendices: new Map(appendixList.map((a) => [a.number, a.title])),
      };
    },
  );
  const names = named.state === "done" ? named.value : null;

  // A link chosen in the dock goes through it, so the dock closes as it opens.
  const through = (href: string) =>
    onChoose
      ? {
          onClick: (e: MouseEvent) => {
            e.preventDefault();
            onChoose(href);
          },
        }
      : {};

  const ask = () => {
    onLeave?.();
    chatAnew();
    handScopeToChat(scope);
    openOverlay({ kind: "chat" });
  };
  const resume = (id: string) => {
    onLeave?.();
    void openSavedChat(id).then(
      () => openOverlay({ kind: "chat" }),
      () => undefined,
    );
  };
  const forgetAll = async () => {
    setClearing(false);
    setWhy((await history?.forget("all", null)) ? null : HISTORY_NOT_DONE);
  };

  const glass = dock ? ({ variant: "glass" } as const) : {};

  return (
    <VStack spacing="md">
      {aiConfigured ? (
        <Rail className="gap-xs">
          <Button {...glass} onClick={ask}>
            <SparkleGlyph color="accent" />
            {ASK_ACTION}
          </Button>
          {chats.length ? (
            <>
              <ChipLink {...glass} href={chatsHref(plainState)} {...through(chatsHref(plainState))}>
                {BEFORE_SEARCH.chats}
                <ChevronGlyph />
              </ChipLink>
              {chats.map((chat) => (
                <ChipLink
                  {...glass}
                  key={chat.id}
                  href={chatHref(plainState)}
                  onClick={(e: MouseEvent) => {
                    e.preventDefault();
                    resume(chat.id);
                  }}
                >
                  {pillTitle(chat.title, BEFORE_SEARCH.untitled)}
                </ChipLink>
              ))}
            </>
          ) : null}
        </Rail>
      ) : null}
      {recents.length && history ? (
        <VStack spacing="xs">
          <HStack spacing="sm" alignment="baseline">
            <NavLink
              as="button"
              type="button"
              font="label"
              color="primary"
              className="gap-xs"
              onClick={() => {
                onLeave?.();
                history.open();
              }}
            >
              {BEFORE_SEARCH.recent}
              <ChevronGlyph color="accent" />
            </NavLink>
            <Spacer />
            {/* A small pill, so it stands on the dock's glass and the page alike. */}
            <span ref={clear} className="inline-flex">
              <Button
                {...glass}
                size="small"
                aria-haspopup="menu"
                aria-expanded={clearing}
                onClick={() => setClearing((c) => !c)}
              >
                {BEFORE_SEARCH.clear}
              </Button>
            </span>
            <Menu
              anchor={clear}
              open={clearing}
              onClose={() => setClearing(false)}
              trailing
              aria-label={BEFORE_SEARCH.clear}
            >
              <OptionList>
                <Option
                  title={HISTORY_FORGET_ALL}
                  subtitle={HISTORY_FORGET_NOTE.all}
                  destructive
                  onClick={() => void forgetAll()}
                />
              </OptionList>
            </Menu>
          </HStack>
          {why ? (
            <Text font="caption" color="danger" role="status">
              {why}
            </Text>
          ) : null}
          <Rail className="gap-xs" aria-label={BEFORE_SEARCH.recent}>
            {recents.map((r) => {
              if ("visit" in r) {
                const v = r.visit;
                const row = visitRow(v, state, {
                  sura: (n) => names?.suras.get(n),
                  appendix: (n) => names?.appendices.get(n),
                  verse: (key) => names?.verses.get(key),
                  work: (slug) => names?.works.get(slug),
                });
                const meta = row.about ?? row.what;
                return (
                  <ChipLink
                    {...glass}
                    key={v.id}
                    href={row.href}
                    {...through(row.href)}
                    onDismiss={() => history.forgetEntry("reading", v.id)}
                    dismissLabel={`${HISTORY_FORGET_ONE}, ${row.title}`}
                  >
                    {v.kind === "appendix" || v.kind === "introduction" ? (
                      <DocumentGlyph />
                    ) : (
                      <BookGlyph />
                    )}
                    {row.title}
                    {meta ? (
                      <Text as="span" font="label-sm" weight="regular" color="tertiary">
                        {pillTitle(meta, "")}
                      </Text>
                    ) : null}
                  </ChipLink>
                );
              }
              const s = r.search;
              const where = s.scope || EVERYTHING;
              const href = scopedSearchHref(s.query, where, state);
              return (
                <ChipLink
                  {...glass}
                  key={s.id}
                  href={href}
                  {...through(href)}
                  onDismiss={() => history.forgetEntry("searches", s.id)}
                  dismissLabel={`${HISTORY_FORGET_ONE}, ${s.query}`}
                >
                  <SearchGlyph />
                  {pillTitle(s.query, "")}
                  {where === EVERYTHING ? null : (
                    <Text as="span" font="label-sm" weight="regular" color="tertiary">
                      {scopeLabel(scopes, where)}
                    </Text>
                  )}
                </ChipLink>
              );
            })}
          </Rail>
        </VStack>
      ) : null}
    </VStack>
  );
}
