"use client";

import {
  Dock,
  DockButton,
  DockField,
  DockLoading,
  DockNewTab,
  DockSend,
  DockStatus,
  type DockStatusProps,
  DockTab,
  DockTabs,
  DockTabsButton,
  DockToggle,
} from "@ws/reader";
import {
  BoltGlyph,
  BookGlyph,
  Button,
  DocumentGlyph,
  HStack,
  PromptSamples,
  Rail,
  SearchGlyph,
  SparkleGlyph,
  StopGlyph,
  ThinkingStar,
  UI_COPY,
  VStack,
} from "@ws/ui";
import { type KeyboardEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { holdShownPlace } from "../../../components/reader/hold-place";
import { SettingsSheet } from "../../../components/reader/settings-sheet";
import {
  comboboxProps,
  ScopeMenu,
  SearchExamples,
  SearchOptions,
} from "../../../components/search-options";
import { ANSWERING_PROMPT, ASK_ACTION, DEEPER_COST, HELD_PROMPT } from "../../../content/assistant";
import { EXAMPLES } from "../../../content/search";
import { aiConfigured } from "../../../lib/ai";
import { focusComposerField, onChatDraft, sendToChat } from "../../../lib/ai/chat-composer";
import { useFast } from "../../../lib/ai/chat-fast";
import {
  type ChatPhase,
  chatPrompt,
  useChatPhase,
  useChatWorkTitle,
  useHeldMessage,
} from "../../../lib/ai/chat-hooks";
import { handScopeToChat, stopAnswer } from "../../../lib/ai/chat-session";
import { provideComposer } from "../../../lib/reader/composer";
import { DOCUMENTS, type ReaderState, readerHref, withSettings } from "../../../lib/reader/href";
import { useOverlay, useTabsHeld } from "../../../lib/reader/overlay";
import type { Overlay } from "../../../lib/reader/params";
import { barOf, sheetBarOf, titleOf } from "../../../lib/reader/places";
import { provideSettings, type SettingsScreen } from "../../../lib/reader/settings";
import { suggestionsFor } from "../../../lib/reader/suggestions";
import type { TabPlace } from "../../../lib/reader/tabs";
import { useWide } from "../../../lib/reader/wide";
import type { Work } from "../../../lib/reader/work";
import { claimSearch, SEARCH_KEY } from "../../../lib/search/open";
import { type Scope, type ScopeId, scopedSearchHref } from "../../../lib/search/scopes";
import { useScopes } from "../../../lib/search/scopes-context";
import {
  askOption,
  everythingOption,
  scopeOptions,
  scriptureOption,
  searchAndAsk,
  searchOption,
  siteExamples,
  sitePlaceholder,
  wholeWordOption,
} from "../../../lib/search/targets";
import type { SearchSuggestion } from "../../../lib/search/types";
import type { Navigate, ReaderPage } from "./reader-shell";

/** A line in the dock's tray: a kept tab, or the page in the sheet when it is not kept yet. */
export interface TrayRow {
  id: string;
  place: TabPlace;
  selected: boolean;
}

/** A sura as the capsule names it: by its names, whatever layout it is in. */
type SuraPlace = Omit<Extract<TabPlace, { kind: "chapter" }>, "mode">;

/**
 * Where the dock speaks from: the top sheet while one is up (a document, a sura, a verse, a root,
 * the chat, Bookmarks), else the page. A verse, a root or Bookmarks is a study: named as its
 * sheet's bar names it.
 */
type DockPlace =
  | Exclude<TabPlace, { kind: "chapter" }>
  | SuraPlace
  | { kind: "study"; title: string; caption?: string | undefined };

/** The top sheet as a place, so the capsule names what is being read rather than what is beneath. */
function placeOfTop(work: Work, top: Overlay | undefined, page: ReaderPage): DockPlace {
  if (!top) return page.place;
  const sura = (n: number) => page.chapters.find((c) => c.number === n);
  switch (top.kind) {
    case "chat":
      return { kind: "chat" };
    case "document":
      // As the document's own page names itself: the name over its place in the run.
      return top.number === 0
        ? { kind: "document", title: DOCUMENTS.introduction, caption: DOCUMENTS.book }
        : {
            kind: "document",
            title:
              page.appendices.find((a) => a.number === top.number)?.title ??
              `Appendix ${top.number}`,
            caption: `Appendix ${top.number} of ${page.appendices.length}`,
          };
    case "sura": {
      const c = sura(top.chapter);
      if (!c) return page.place;
      return {
        kind: "chapter",
        chapter: c.number,
        title: c.title,
        transliterated: c.transliterated,
        verses: c.verses,
      };
    }
    case "verse":
    case "root":
    case "bookmarks":
    case "history":
      return { kind: "study", ...sheetBarOf(work, top, page) };
  }
}

/** The glyph that names a kind of place, in the capsule and in the tray. */
function glyphOf(place: DockPlace) {
  switch (place.kind) {
    case "index":
    case "search":
      return <SearchGlyph />;
    case "chat":
      return <SparkleGlyph />;
    case "document":
      return <DocumentGlyph />;
    default:
      return <BookGlyph />;
  }
}

/** What the closed capsule says for a place, and how a screen reader hears it. */
function statusOf(
  work: Work,
  place: DockPlace,
  phase: ChatPhase,
  workTitle: string,
): Omit<DockStatusProps, "onClick"> {
  const sura = work.labels.chapter;
  switch (place.kind) {
    case "chapter":
      // The stepper above names the sura, so the capsule gives its names. A tab kept before the
      // transliterated name was carried keeps the number.
      if (place.transliterated)
        return {
          glyph: <BookGlyph />,
          title: place.title,
          caption: place.transliterated,
          "aria-label": `${sura} ${place.chapter}, ${place.title}. Search`,
        };
      return {
        glyph: <BookGlyph />,
        title: `${sura} ${place.chapter}`,
        caption: place.title,
        "aria-label": `${sura} ${place.chapter}, ${place.title}. Search`,
      };
    case "search": {
      if (!place.query) break;
      const { title, caption } = barOf(work, place);
      return {
        glyph: <SearchGlyph />,
        title,
        caption,
        "aria-label": `Results for ${place.query}. Search again`,
      };
    }
    // Named as the sheet's bar names them, so the two never disagree.
    case "passages":
    case "chapters":
    case "document": {
      const { title, caption } = barOf(work, place);
      return {
        glyph: glyphOf(place),
        title,
        caption,
        "aria-label": `${title}${caption ? `, ${caption}` : ""}. Search`,
      };
    }
    case "chat":
      return {
        glyph: <SparkleGlyph />,
        title: chatPrompt(phase, workTitle),
        prompt: true,
        "aria-label": chatPrompt(phase, workTitle),
      };
    case "study":
      return {
        glyph: <BookGlyph />,
        title: place.title,
        caption: place.caption,
        "aria-label": `${place.title}${place.caption ? `, ${place.caption}` : ""}. Search`,
      };
  }
  return {
    glyph: <SearchGlyph />,
    title: <PromptSamples lead="Search" samples={EXAMPLES} shortcut={SEARCH_KEY} />,
    prompt: true,
    "aria-label": "Search",
  };
}

/** A search's results page in the same settings. */
const searchAt = (work: Work, state: ReaderState, query: string) =>
  work.readerHref({ ...state, route: { kind: "search", query } });

/**
 * The reader's dock for a work, which names its parts. Closed, it says where the reader is: the
 * sura by its names, the query with its count, the set of passages, the document. Tapping it, `/`,
 * or Cmd K opens the field, holding the query on a results page. Suggestions rise above as the query
 * is typed; the arrow keys move through them and Enter takes the one marked, which opens in the
 * sheet. It holds the reader's settings, which a sura's row of modes and a results sheet's menu
 * open (`openSettings`). A navigation in flight turns the glyph into the spinner.
 */
export function ReaderDock({
  work,
  page,
  navigate,
  pending,
  arriving,
  tabs: rows,
  onOpenTab,
  onCloseTab,
  onNewTab,
  onClearTabs,
}: {
  work: Work;
  page: ReaderPage;
  navigate: Navigate;
  pending: boolean;
  /** A sheet is up and its page is on the way: the capsule waits with the tracing star. */
  arriving: boolean;
  /**
   * The tray's rows. None on the front page with nothing kept, and the button beside the capsule
   * goes; with a sheet up there is always its own row, so the button is there to find.
   */
  tabs: TrayRow[];
  onOpenTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  /** Keep the page in the sheet and lower it; the field opens once the front page is back. */
  onNewTab: () => void;
  /** Let every kept page go, and lower the sheet if one is up. */
  onClearTabs: () => void;
}) {
  // A surface over the page (the Daily deck) holds the tabs away: its raised chat lowers back into it.
  const tabs = useTabsHeld() ? [] : rows;
  const { state, chapters, appendices } = page;
  const overlay = useOverlay();
  // The capsule names the top sheet while one is up (and is the chat's composer while the chat is
  // on top), whatever page is beneath; the settings keep the page's own place.
  const place: DockPlace = placeOfTop(work, overlay.stack.at(-1), page);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [marked, setMarked] = useState(0);
  const [settings, setSettings] = useState<SettingsScreen | null>(null);
  const [tray, setTray] = useState(false);
  // Kept pages are a wider screen's: a phone reads one page at a time, with no tabs to switch.
  const keepsTabs = useWide() && tabs.length > 0;
  const trayButton = useRef<HTMLButtonElement>(null);
  // A new tab was asked for from a sheet: the field opens when the front page arrives.
  const searchOnArrival = useRef(false);
  const statusRef = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const trayId = useId();
  const placeKey = JSON.stringify(place);

  // In the chat, the dock is the chat's composer: no suggestions, and Enter sends.
  // Composing: the composer was asked for on the way to the chat, which has not arrived yet.
  const [composing, setComposing] = useState(false);
  const chatting = place.kind === "chat" || composing;
  const [fast, setFast] = useFast();
  const phase = useChatPhase();
  // The work a chat was begun about from its page, which its prompt names.
  const workTitle = useChatWorkTitle();
  const scopes = useScopes();
  const answering = chatting && phase === "answering";
  // Inside the reader a search looks in the Quran unless the reader widens it.
  const [scope, setScope] = useState<ScopeId>("scripture");
  // One row of chips: the search in the Quran (or the scope chosen) and SubmissionAI (leading
  // when the words read as a question), the search in the open sura, the word alone, then what
  // the words name (a sura, a verse, a document), and the search in each other scope. A query
  // that names a place outright offers only the place. The marked option moves through them in
  // that order.
  const suggestions =
    open && !chatting
      ? scoped(query, scope, scopes, suggestionsFor(query, state, chapters, appendices), state)
      : [];
  const selected = Math.min(marked, Math.max(0, suggestions.length - 1));

  const show = useCallback(() => {
    // A modal dialog has the page; the Daily deck is not modal, and its raised chat takes the field.
    if (document.querySelector("dialog:modal")) return;
    setQuery(place.kind === "search" ? place.query : "");
    setMarked(0);
    setTray(false);
    setOpen(true);
  }, [place]);
  const hide = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => statusRef.current?.focus({ preventScroll: true }));
  }, []);
  const go = (href: string) => {
    setOpen(false);
    // A question for SubmissionAI raises the chat over this page, asked in the scope searched.
    const ask = suggestions.find((s) => s.kind === "ask" && s.href === href);
    if (ask) {
      handScopeToChat(scope);
      overlay.open({ kind: "chat" }, ask.label);
      return;
    }
    navigate(href);
  };
  const run = () => {
    if (chatting) {
      // One answer at a time: the next message can be written while this one arrives, and Enter
      // holds it in the field until the answer is in, then sends it.
      if (answering) return held.hold();
      // The message goes to the chat and the field lets go, so the answer can be read.
      if (query.trim() && sendToChat(query)) {
        setQuery("");
        setOpen(false);
      }
      return;
    }
    const pick = suggestions[selected];
    if (pick) go(pick.href);
    else if (query.trim())
      go(
        scope === "scripture"
          ? searchAt(work, state, query.trim())
          : scopedSearchHref(query.trim(), scope, state),
      );
  };

  const held = useHeldMessage(chatting, run);
  // Stop ends the answer and keeps a held message in the field, for the reader to send or change.
  const stop = () => {
    held.drop();
    stopAnswer();
  };

  // A new place closes the field. Decided while rendering, so no frame paints the old state.
  const [seen, setSeen] = useState(placeKey);
  if (seen !== placeKey) {
    setSeen(placeKey);
    // The composer asked for on the way stays open as the chat arrives, the caret still in it;
    // a chat that arrives any other way opens its composer too.
    const kept = composing && place.kind === "chat";
    if (!kept) {
      setOpen(place.kind === "chat");
      if (place.kind === "chat") setQuery("");
    }
    if (kept || place.kind !== "index") setComposing(false);
    setTray(false);
    if (searchOnArrival.current && place.kind === "index") {
      searchOnArrival.current = false;
      setQuery("");
      setMarked(0);
      setOpen(true);
    }
  }
  // The last tab let go, or a phone's width, takes the tray with it.
  if (tray && !keepsTabs) setTray(false);

  const closeTray = useCallback(() => {
    setTray(false);
    requestAnimationFrame(() => trayButton.current?.focus({ preventScroll: true }));
  }, []);

  // The composer, asked for by a link to the chat, takes its shape at once and stays open as the
  // chat arrives. Rendered inside the tap, so the field's focus is the tap's and a phone raises
  // its keyboard.
  useEffect(
    () =>
      provideComposer(() =>
        flushSync(() => {
          setQuery("");
          setTray(false);
          setComposing(true);
          setOpen(true);
        }),
      ),
    [],
  );

  // A question handed to the chat (an opening, Ask on a verse) waits in this field, the caret
  // after it, for the reader to send.
  useEffect(
    () =>
      onChatDraft((text) => {
        setTray(false);
        setOpen(true);
        setQuery(text);
        focusComposerField();
      }),
    [],
  );

  // The navbar's search glyph, Cmd K and `/` open this field while the reader is on screen.
  useEffect(() => claimSearch(show), [show]);

  // The settings, opened from the pages and applied in one navigation that keeps the place and
  // the sheets over the page.
  useEffect(
    () =>
      provideSettings({
        open: setSettings,
        apply: (next) => {
          if (readerHref(next) === readerHref(state)) return;
          holdShownPlace();
          navigate(withSettings(`${window.location.pathname}${window.location.search}`, next));
        },
      }),
    [state, navigate],
  );

  const status = statusOf(work, place, phase, workTitle);

  // Before anything is typed: the way to ask rather than search, as the site search opens, then
  // a few to try. The chat rises over this page, asked in the scope the field is set to.
  const ask = () => {
    setOpen(false);
    handScopeToChat(scope);
    overlay.open({ kind: "chat" });
  };
  const panel = suggestions.length ? (
    <SearchOptions
      id={listId}
      suggestions={suggestions}
      selected={selected}
      onMark={setMarked}
      onChoose={go}
    />
  ) : (
    <VStack spacing="md">
      {aiConfigured ? (
        <Rail className="gap-xs">
          <Button variant="glass" onClick={ask}>
            <SparkleGlyph color="accent" />
            {ASK_ACTION}
          </Button>
        </Rail>
      ) : null}
      <SearchExamples
        examples={scope === "scripture" ? EXAMPLES : siteExamples(scope)}
        hrefFor={(ex) =>
          scoped(ex, scope, scopes, suggestionsFor(ex, state, chapters, appendices), state)[0]
            ?.href ?? searchAt(work, state, ex)
        }
        onChoose={go}
      />
    </VStack>
  );

  return (
    <>
      <Dock
        label={work.name}
        open={open}
        onClose={hide}
        contentKey={open ? "field" : arriving ? "arriving" : placeKey}
        // Said from the dock's one status region, so the stars below and in the sheets keep quiet.
        waiting={
          answering
            ? held.held
              ? HELD_PROMPT
              : ANSWERING_PROMPT
            : pending || arriving
              ? UI_COPY.loading
              : undefined
        }
        panel={chatting ? null : panel}
        scrim={!chatting}
        tray={
          tray ? (
            <DockTabs
              id={trayId}
              label="Tabs"
              count={tabs.length}
              onClear={() => {
                setTray(false);
                onClearTabs();
              }}
            >
              <DockNewTab
                onClick={() => {
                  if (place.kind === "index") return show();
                  setTray(false);
                  searchOnArrival.current = true;
                  onNewTab();
                }}
              />
              {tabs.map((t) => {
                const bar = barOf(work, t.place);
                return (
                  <DockTab
                    key={t.id}
                    glyph={glyphOf(t.place)}
                    title={bar.title ?? titleOf(work, t.place)}
                    caption={bar.caption}
                    selected={t.selected}
                    label={titleOf(work, t.place)}
                    onOpen={() => {
                      setTray(false);
                      onOpenTab(t.id);
                    }}
                    onDismiss={() => onCloseTab(t.id)}
                  />
                );
              })}
            </DockTabs>
          ) : null
        }
        onCloseTray={closeTray}
        // The kept pages stand after the capsule, as the app's tabs do; in the chat the switch
        // between quick and deep answers stands before them, and while an answer is on its way,
        // the way to stop it before that. The languages do not apply in the chat.
        trailing={
          chatting || keepsTabs ? (
            <HStack>
              {chatting && answering ? (
                <DockButton aria-label="Stop the answer" title="Stop" onClick={stop}>
                  <StopGlyph />
                </DockButton>
              ) : null}
              {chatting ? (
                <DockToggle
                  pressed={fast}
                  onClick={() => setFast(!fast)}
                  glyph={<BoltGlyph />}
                  label="Fast"
                  title={
                    fast
                      ? "Fast. Quicker answers; turn off for deeper ones"
                      : `Fast off. ${DEEPER_COST}`
                  }
                />
              ) : null}
              {keepsTabs ? (
                <DockTabsButton
                  ref={trayButton}
                  count={tabs.length}
                  expanded={tray}
                  aria-controls={tray ? trayId : undefined}
                  onClick={() => setTray((t) => !t)}
                />
              ) : null}
            </HStack>
          ) : null
        }
      >
        {open ? (
          <DockField
            value={query}
            onChange={(v) => {
              setQuery(v);
              setMarked(0);
            }}
            autoFocus
            placeholder={
              chatting
                ? chatPrompt(phase, workTitle)
                : scope !== "scripture"
                  ? sitePlaceholder(scope, scopes)
                  : place.kind === "chapter"
                    ? `Words, 2:255, or a verse of ${work.labels.chapter} ${place.chapter}`
                    : `Words, a phrase, 2:255, or a ${work.labels.counted[0]}`
            }
            aria-label={chatting ? chatPrompt(phase, workTitle) : "Search"}
            aria-busy={answering || undefined}
            {...(chatting
              ? {
                  // A message field, not a search over options: plain text, and Enter sends.
                  type: "text",
                  glyph: answering ? <ThinkingStar announce={false} /> : <SparkleGlyph />,
                  enterKeyHint: "send" as const,
                  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    run();
                  },
                }
              : comboboxProps({
                  listId,
                  count: suggestions.length,
                  selected,
                  onMark: setMarked,
                  onEnter: run,
                }))}
            action={
              // Where the search looks, the Quran here or wider, or in the chat what its answers
              // draw on. Without an AI service only the Quran can be searched, so there is nothing
              // to narrow.
              // The chat's own is chosen in its toolbar, not here.
              !aiConfigured || chatting ? undefined : (
                <ScopeMenu
                  scope={scope}
                  onChange={(s) => {
                    setScope(s);
                    setMarked(0);
                  }}
                />
              )
            }
            send={
              // Send, for a hand on a phone as Enter is for a keyboard; while an answer is
              // written, Stop stands where Send does.
              aiConfigured && chatting ? (
                answering ? (
                  <DockSend stop onClick={stop} />
                ) : (
                  <DockSend disabled={!query.trim()} onClick={run} />
                )
              ) : undefined
            }
            onFocus={(e) => e.currentTarget.select()}
          />
        ) : arriving ? (
          <DockLoading onClick={show} />
        ) : (
          <DockStatus
            ref={statusRef}
            {...status}
            searchHint={place.kind !== "index" && !chatting}
            busy={pending || answering}
            onClick={show}
          />
        )}
      </Dock>
      <SettingsSheet
        state={state}
        place={page.place}
        open={settings !== null}
        start={settings ?? "settings"}
        onClose={() => setSettings(null)}
        onApply={navigate}
      />
    </>
  );
}

/**
 * The reader's options in a scope. In the Quran they are the reader's own (the search in the
 * Quran and in the open sura, then the names); in any other scope the one search there takes the
 * place of both. SubmissionAI follows the search when the words read as a question. A query that
 * names a place outright (a verse key, a sura number) offers only the place.
 */
function scoped(
  query: string,
  scope: ScopeId,
  scopes: ReadonlyArray<Scope>,
  base: SearchSuggestion[],
  state: ReaderState,
): SearchSuggestion[] {
  const searches = base.filter((s) => s.kind === "search");
  if (!searches.length) return base;
  const named = base.filter((s) => s.kind !== "search");
  const q = query.trim();
  const [search, ...narrower] = scope === "scripture" ? searches : [searchOption(q, scope, scopes)];
  if (!search) return base;
  // The word alone searches the reader's own results page, as the search above it does.
  const whole = wholeWordOption(
    q,
    scope,
    scopedSearchHref(`"${q}"`, scope, state, { reader: true }),
  );
  return [
    ...searchAndAsk(search, askOption(q)),
    ...everythingOption(q, scope, scopes),
    ...scriptureOption(q, scope, scopes),
    ...narrower,
    ...(whole ? [whole] : []),
    ...named,
    ...scopeOptions(q, scope, scopes),
  ];
}
