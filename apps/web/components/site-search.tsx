"use client";

import { inSura, isRange, parseChapter, parseVerseKey } from "@ws/quran";
import { Dock, DockButton, DockField, DockSend, DockStatus, DockToggle } from "@ws/reader";
import { site } from "@ws/site";
import {
  BoltGlyph,
  HStack,
  NavLink,
  SearchGlyph,
  SparkleGlyph,
  StopGlyph,
  Text,
  ThinkingStar,
  VStack,
} from "@ws/ui";
import { usePathname, useRouter } from "next/navigation";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ANSWERING_PROMPT,
  ASK_ACTION,
  ASSISTANT,
  DEEPER_COST,
  HELD_PROMPT,
} from "../content/assistant";
import { aiConfigured } from "../lib/ai";
import { focusComposerField, onChatDraft, sendToChat } from "../lib/ai/chat-composer";
import { useFast } from "../lib/ai/chat-fast";
import { chatPrompt, useChatPhase, useChatSubject, useHeldMessage } from "../lib/ai/chat-hooks";
import { handScopeToChat, stopAnswer } from "../lib/ai/chat-session";
import { chatHref, plainState, suraHref, verseHref } from "../lib/reader/href";
import { openOverlay, showSheets, useAddressSearch } from "../lib/reader/overlay";
import { quranQuery } from "../lib/reader/params";
import { sheetBarOf } from "../lib/reader/places";
import { resultSheetHref } from "../lib/reader/verse-link";
import { inWork, quranWork } from "../lib/reader/work";
import {
  type OwnSearch,
  openSearch,
  provideSiteSearch,
  restingSearch,
  SEARCH_KEY,
  subscribeResting,
} from "../lib/search/open";
import { EVERYTHING, type ScopeId, scopedSearchHref, scopeLabel } from "../lib/search/scopes";
import { useScopes } from "../lib/search/scopes-context";
import {
  loadTargets,
  siteExamples,
  sitePlaceholder,
  siteSuggestions,
  TARGETS,
  type TargetContexts,
} from "../lib/search/targets";
import type { SearchSuggestion } from "../lib/search/types";
import { useHistory } from "./history/history";
import { useMusic } from "./music/music";
import { NowPlayingBar } from "./music/now-playing-bar";
import { BeforeSearch } from "./search-before";
import { comboboxProps, ScopeMenu, SearchExamples, SearchOptions } from "./search-options";

/** A key typed into a field is the field's own; `/` only opens search from the page. */
const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/**
 * Site search: the Quran reader's dock, called up anywhere. Mounted once for the whole site and
 * hidden until the navbar's search glyph, Cmd or Ctrl K, or `/` opens it, unless the page has
 * claimed search for a field of its own (the reader's dock, inside the Quran). It opens near the
 * center of the page with the field, the scope it searches (Everything, or one body of material) in
 * the field's trailing slot, and as a query is typed the options: what the query names outright,
 * the search in the scope, SubmissionAI for a question, and what the words name by title. On a
 * results page it rests as that search, its query and scope, and opens on them. While the chat is
 * up over a page outside the reader, or on its own page (`/chat`), it is the chat's composer, as the
 * reader's dock is inside it:
 * the conversation's prompt, Enter sends, and Stop while an answer is on its way. Under any other
 * sheet it keeps out of sight. While a track is in the player it stays at the foot as the player
 * alone (`bare`), or the player above the search where the page rests one; the reader's own dock
 * carries the player inside the Quran.
 */
/** The sheets that hold a passage of the Quran, over which the dock rests naming the passage. */
const READING_SHEETS = new Set(["sura", "verse", "document", "root"]);

export function SiteSearch() {
  const reader = inWork(quranWork, usePathname());
  return (
    <>
      <SearchDock />
      {reader ? null : <NowPlayingBar />}
    </>
  );
}

function SearchDock() {
  const router = useRouter();
  const scopes = useScopes();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<ScopeId>(EVERYTHING);
  // The page's own search the dock opened on, from its prompt; none when it searches the site.
  const [own, setOwn] = useState<OwnSearch | null>(null);
  const [marked, setMarked] = useState(0);
  const [contexts, setContexts] = useState<TargetContexts>({});
  const restingHere = useSyncExternalStore(subscribeResting, restingSearch, () => null);
  // The sheets over the page, outside the reader, whose own dock composes for its chat.
  const address = useAddressSearch();
  const path = usePathname();
  const reader = inWork(quranWork, path);
  const sheets = reader ? [] : (quranQuery(new URLSearchParams(address)).open ?? []);
  // The chat's own page, with nothing over it, takes the dock as its composer as its sheet does.
  const chatPage = path === site.chat && !sheets.length;
  const chatting = aiConfigured && (sheets.at(-1)?.kind === "chat" || chatPage);
  // While a track is in the player the dock stays up as the player alone, with no search.
  const playing = Boolean(useMusic()?.current) && !reader && !sheets.length;
  const resting = sheets.length ? null : restingHere;
  // A passage read in a sheet over the page (a sura, a verse, an appendix, a root): the dock rests
  // naming it and searches the Quran from there, as the reader's own dock does over its sheets,
  // rather than leaving the reader with no dock at all.
  const top = sheets.at(-1);
  const reading = top && READING_SHEETS.has(top.kind) ? sheetBarOf(quranWork, top) : null;
  const readingNow = useRef(reading);
  readingNow.current = reading;
  const phase = useChatPhase();
  // The work or the verse a chat was begun about, which its prompt names.
  const subject = useChatSubject();
  const answering = chatting && phase === "answering";
  const [fast, setFast] = useFast();
  // Read by the opener registered once below, which must know what the field is for right now.
  const composing = useRef(chatting);
  composing.current = chatting;
  const listId = useId();
  // What had focus when search opened, given it back when search closes.
  const opener = useRef<HTMLElement | null>(null);

  useEffect(
    () =>
      provideSiteSearch((how) => {
        if (document.querySelector("dialog:modal")) return;
        opener.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        // A results page opens on its own search; anywhere else, and in the chat's composer, the
        // field starts empty, searching everything. A page's bar opens it on the page's search
        // (`openPageSearch`); the navbar and the keyboard open on everything.
        // The page's own resting search is the page's; over a passage in a sheet, the sheet's is.
        const rest = composing.current || readingNow.current ? null : restingSearch();
        const r = how.everywhere && !rest?.query ? null : rest;
        setQuery(r?.query ?? "");
        // Over a passage read in a sheet, search opens on the Quran it is in.
        setScope(r?.scope ?? (readingNow.current ? "scripture" : EVERYTHING));
        setOwn(r?.own ?? null);
        // With no words, a page's own search shows where to start and marks none for Enter.
        setMarked(r?.own ? -1 : 0);
        setOpen(true);
      }),
    [],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === SEARCH_KEY.toLowerCase();
      const slash = e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e.target);
      if (!k && !slash) return;
      e.preventDefault();
      openSearch({ everywhere: true });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The names that make suggestions (suras, appendices) come from the database; without them
  // the field still searches, and the sheet says why the names are missing. A target that failed
  // to load is left out of what loadTargets answers rather than failing it.
  const [namesFailed, setNamesFailed] = useState(false);
  useEffect(() => {
    if (!open) return;
    loadTargets().then((c) => {
      setContexts(c);
      setNamesFailed(TARGETS.some((t) => !(t.id in c)));
    });
  }, [open]);

  const suggestions =
    open && !chatting
      ? own
        ? ownSuggestions(own, query)
        : siteSuggestions(query, contexts, scope, scopes)
      : [];
  const selected = Math.min(marked, suggestions.length ? suggestions.length - 1 : 0);

  const close = () => {
    setOpen(false);
    requestAnimationFrame(() => opener.current?.focus({ preventScroll: true }));
  };
  const recordSearch = useHistory()?.recordSearch;
  const go = (href: string) => {
    setOpen(false);
    // Kept in the reader's history: a result opened from the words typed, or the search run.
    const pick = suggestions.find((s) => s.href === href && s.kind !== "ask");
    if (pick && own) {
      if (own.scope && query.trim()) recordSearch?.(query, own.scope, href);
    } else if (pick) recordSearch?.(query, scope, href);
    else if (!suggestions.some((s) => s.href === href)) recordSearch?.(query, scope);
    // A question for SubmissionAI raises the chat over this page, answered from where it was
    // searched.
    const ask = suggestions.find((s) => s.kind === "ask" && s.href === href);
    if (ask) {
      handScopeToChat(scope);
      openOverlay({ kind: "chat" }, ask.label);
      return;
    }
    // Over a passage read in a sheet, a verse or a sura found opens in the sheets too, over the
    // page it was searched from, as a citation on the page does; anything else goes to its page.
    if (readingNow.current) {
      const into = resultSheetHref(
        quranWork,
        new URL(href, window.location.origin),
        new URL(window.location.href),
      );
      if (into) {
        showSheets(into);
        return;
      }
    }
    router.push(href);
  };
  // The chat's composer: one answer at a time, and the field lets go once a message is sent so
  // the answer can be read. Enter while an answer is written holds the message in the field until
  // the answer is in, then sends it.
  const send = () => {
    if (answering) return held.hold();
    if (query.trim() && sendToChat(query)) {
      setQuery("");
      setOpen(false);
    }
  };
  const held = useHeldMessage(chatting, send);
  // Stop ends the answer and keeps a held message in the field, for the reader to send or change.
  const stop = () => {
    held.drop();
    stopAnswer();
  };

  // The chat rising opens the field as its composer, the caret in it, and the chat falling
  // closes it; the field is a search or a composer by what is up. A question handed over just
  // before the chat rose (an opening tapped on the page) is what the composer opens holding.
  const [seenChat, setSeenChat] = useState(chatting);
  const chattingNow = useRef(chatting);
  chattingNow.current = chatting;
  const drafted = useRef("");
  if (seenChat !== chatting) {
    setSeenChat(chatting);
    setOpen(chatting);
    setQuery(chatting ? drafted.current : "");
    drafted.current = "";
  }
  // A question handed to the chat waits in this field, as the chat's composer, for the reader.
  // Before the chat is up it is held for the rise, which would otherwise empty the field, and the
  // field's own focus as it opens keeps the rising sheet from taking the caret.
  useEffect(
    () =>
      onChatDraft((text) => {
        if (!chattingNow.current) {
          drafted.current = text;
          return;
        }
        setOpen(true);
        setQuery(text);
        focusComposerField();
      }),
    [],
  );
  const run = () => {
    // Over a passage in a sheet, a reference typed ("2:255", "18") opens there at once, as the
    // reader's own field opens one, rather than a page of results for it.
    if (readingNow.current) {
      const key = parseVerseKey(query);
      const chapter = key && inSura(key) ? key.chapter : parseChapter(query);
      if (chapter) {
        const verse = key && inSura(key) ? (isRange(key) ? key.from : key.verse) : null;
        go(verse ? verseHref(plainState, chapter, verse) : suraHref(plainState, chapter));
        return;
      }
    }
    const pick = suggestions[selected];
    if (pick) go(pick.href);
    // A page's own search has no results page: Enter with nothing found stays in the field.
    else if (query.trim() && !own) go(scopedSearchHref(query.trim(), scope));
  };
  const restingLabel = scopeLabel(scopes, resting?.scope ?? EVERYTHING);

  if (chatting)
    return (
      <Dock
        label={ASSISTANT}
        open={open}
        onClose={close}
        scrim={false}
        // The composer keeps its prompt in view beside the music playing.
        yields={false}
        contentKey={open ? "compose" : `chat:${phase}`}
        waiting={answering ? (held.held ? HELD_PROMPT : ANSWERING_PROMPT) : undefined}
        // Stop while an answer is on its way, then the switch between quick and deeper answers, as
        // the reader's dock holds it.
        trailing={
          <HStack>
            {answering ? (
              <DockButton aria-label="Stop the answer" title="Stop" onClick={stop}>
                <StopGlyph />
              </DockButton>
            ) : null}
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
          </HStack>
        }
      >
        {open ? (
          <DockField
            value={query}
            onChange={setQuery}
            autoFocus
            type="text"
            enterKeyHint="send"
            placeholder={chatPrompt(phase, subject)}
            aria-label={chatPrompt(phase, subject)}
            aria-busy={answering || undefined}
            glyph={answering ? <ThinkingStar announce={false} /> : <SparkleGlyph />}
            // What the answers draw on is chosen in the chat's toolbar, not here.
            // Send, for a hand on a phone as Enter is for a keyboard; while an answer is written,
            // Stop stands where Send does.
            send={
              answering ? (
                <DockSend stop onClick={stop} />
              ) : (
                <DockSend disabled={!query.trim()} onClick={send} />
              )
            }
            onKeyDown={(e: ReactKeyboardEvent<HTMLInputElement>) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              send();
            }}
          />
        ) : (
          <DockStatus
            glyph={answering ? <ThinkingStar announce={false} /> : <SparkleGlyph />}
            title={chatPrompt(phase, subject)}
            prompt
            busy={answering}
            aria-label={chatPrompt(phase, subject)}
            onClick={() => {
              setQuery("");
              setOpen(true);
            }}
          />
        )}
      </Dock>
    );

  return (
    <Dock
      label="Search"
      summoned={!resting && !playing && !reading}
      bare={!resting && !reading && playing}
      // A page whose search is only a prompt (the results page before a search) rests it as a round
      // button at the trailing end, which widens into the field.
      compact={Boolean(resting && !resting.query && !reading)}
      open={open}
      onClose={close}
      contentKey={
        open
          ? "field"
          : reading
            ? `reading:${reading.title}`
            : resting
              ? `rest:${resting.query}`
              : "closed"
      }
      panel={
        suggestions.length ? (
          <SearchOptions
            id={listId}
            suggestions={suggestions}
            selected={selected}
            onMark={setMarked}
            onChoose={go}
          />
        ) : own ? (
          query.trim() ? (
            <Text font="caption" className="px-md pt-sm">
              {own.empty}
            </Text>
          ) : null
        ) : (
          <VStack spacing="md">
            {namesFailed ? (
              <Text font="caption" className="px-md pt-sm">
                Sura and appendix names could not be loaded just now; searching still works.
              </Text>
            ) : null}
            {/* Before anything is typed: the way to ask, the latest chats and history's latest,
                as the app's search opens, then a few to try. */}
            {query.trim() ? null : (
              <BeforeSearch dock scope={scope} onChoose={go} onLeave={() => setOpen(false)} />
            )}
            <SearchExamples
              examples={siteExamples(scope)}
              hrefFor={(ex) =>
                siteSuggestions(ex, contexts, scope, scopes)[0]?.href ?? scopedSearchHref(ex, scope)
              }
              onChoose={go}
            />
          </VStack>
        )
      }
    >
      {open ? (
        <DockField
          value={query}
          onChange={(v) => {
            setQuery(v);
            setMarked(own && !v.trim() ? -1 : 0);
          }}
          autoFocus
          placeholder={own?.placeholder ?? sitePlaceholder(scope, scopes)}
          aria-label={own?.placeholder ?? "Search"}
          action={
            // Without an AI service only the Quran can be searched, so there is nothing to narrow;
            // a page's own search has no scope to choose.
            aiConfigured && !own ? (
              <ScopeMenu
                scope={scope}
                onChange={(s) => {
                  setScope(s);
                  setMarked(0);
                }}
              />
            ) : undefined
          }
          {...comboboxProps({
            listId,
            count: suggestions.length,
            selected,
            onMark: setMarked,
            onEnter: run,
          })}
        />
      ) : reading ? (
        <DockStatus
          glyph={<SearchGlyph />}
          title={reading.title}
          caption={reading.caption}
          aria-label={`${reading.title}. Search the Quran`}
          searchHint
          onClick={() => openSearch()}
        />
      ) : resting?.query ? (
        <DockStatus
          glyph={<SearchGlyph />}
          title={resting.query}
          caption={restingLabel}
          aria-label={`Results for ${resting.query} in ${restingLabel}. Search again`}
          searchHint
          onClick={() => openSearch()}
        />
      ) : resting ? (
        // The results page with nothing searched yet: the dock waits as the field's prompt.
        <DockStatus
          glyph={<SearchGlyph />}
          title={resting.own?.placeholder ?? sitePlaceholder(resting.scope, scopes)}
          iconOnly
          prompt
          aria-label={resting.own?.placeholder ?? "Search"}
          onClick={() => openSearch()}
        />
      ) : null}
    </Dock>
  );
}

/** What a page's own search offers: its matches, or the question its unmatched words make. */
function ownSuggestions(own: OwnSearch, query: string): SearchSuggestion[] {
  const found = own.suggest(query);
  if (found.length || !own.ask || !aiConfigured || !query.trim()) return found;
  const label = own.ask(query);
  return [{ id: "ask", label, meta: ASK_ACTION, kind: "ask", href: chatHref(plainState, label) }];
}

/** The navbar's search glyph: opens the page's own search, or the site search. */
export function SearchButton({ className, onOpen }: { className?: string; onOpen?: () => void }) {
  return (
    <NavLink
      color="primary"
      as="button"
      type="button"
      font="caption"
      onClick={() => {
        onOpen?.();
        openSearch({ everywhere: true });
      }}
      aria-label="Search"
      aria-keyshortcuts="Meta+K Control+K /"
      {...(className ? { className } : {})}
    >
      <SearchGlyph />
    </NavLink>
  );
}
