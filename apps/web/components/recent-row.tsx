"use client";

import {
  BookGlyph,
  Button,
  CardLink,
  ChevronGlyph,
  ChipLink,
  DismissBadge,
  DocumentGlyph,
  FieldDialog,
  HStack,
  Menu,
  NavLink,
  Option,
  OptionList,
  Rail,
  SearchGlyph,
  Shelf,
  Spacer,
  SparkleGlyph,
  Text,
  VStack,
} from "@ws/ui";
import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react";
import {
  HISTORY_FORGET,
  HISTORY_FORGET_ALL,
  HISTORY_FORGET_CHATS,
  HISTORY_FORGET_CHATS_NOTE,
  HISTORY_FORGET_NOTE,
  HISTORY_FORGET_ONE,
  HISTORY_FORGET_READ,
  HISTORY_FORGET_READ_NOTE,
  HISTORY_NOT_DONE,
} from "../content/history";
import { BEFORE_SEARCH } from "../content/search";
import { aiConfigured } from "../lib/ai";
import { listSavedChats, removeSavedChats, type SavedChat } from "../lib/ai/chat-saved";
import { openSavedChat } from "../lib/ai/chat-session";
import { browserAuth } from "../lib/auth/client";
import { useViewer } from "../lib/auth/viewer";
import type { Visit } from "../lib/history";
import { browserQuran } from "../lib/quran/browser";
import { chatHref, plainState, readerStateFrom } from "../lib/reader/href";
import { openOverlay, useAddressSearch } from "../lib/reader/overlay";
import { quranQuery } from "../lib/reader/params";
import { latestRecents, pillTitle } from "../lib/search/before";
import { EVERYTHING, keptScopeLabel, keptSearchHref } from "../lib/search/scopes";
import { useScopes } from "../lib/search/scopes-context";
import { useAsync } from "../lib/use-async";
import { useHistory } from "./history/history";
import { visitRow } from "./history/visit-row";

/** How many of history's latest stand in the dock's row of chips; the rest are History's. */
const SHOWN = 5;

/** How many stand as cards on a page, as the app's shelf offers them. */
const SHOWN_CARDS = 8;

/** What names the latest visits: the suras', appendices' and works' titles, a verse's words. */
interface Named {
  suras: Map<number, string>;
  appendices: Map<number, string>;
  verses: Map<string, string>;
  works: Map<string, string>;
}

/**
 * Every name read since the site was opened, so a row opened again is drawn whole at once, with
 * only what is new to it to wait for.
 */
const known: Named = {
  suras: new Map(),
  appendices: new Map(),
  verses: new Map(),
  works: new Map(),
};

let lastChats: { account: string; chats: SavedChat[] } | null = null;

/**
 * The account's latest chats with SubmissionAI, read again each time a screen holding them is
 * shown, so a chat just had leads; none for a guest, whose chats are kept nowhere to read back.
 */
export function useLatestChats(): SavedChat[] {
  const { viewer } = useViewer();
  const account = viewer?.id ?? null;
  // Those last read stand until they are read again, so the row does not change as it is opened.
  const [chats, setChats] = useState<SavedChat[]>(() =>
    lastChats?.account === account ? lastChats.chats : [],
  );
  useEffect(() => {
    if (!aiConfigured || !account) {
      setChats([]);
      return;
    }
    let live = true;
    listSavedChats(0)
      .then((list) => {
        const chats = list.slice(0, SHOWN_CARDS);
        lastChats = { account, chats };
        if (live) setChats(chats);
      })
      .catch(() => live && setChats([]));
    return () => {
      live = false;
    };
  }, [account]);
  return chats;
}

/** The latest of what was looked at, each once: all that Recent could show of it. */
const latest = (visits: readonly Visit[] | null, shown: number) =>
  latestRecents(visits ?? [], [], [], shown).flatMap((r) => ("visit" in r ? [r.visit] : []));

/** Whether a visit would be said by its address alone, its name not read yet. */
const nameless = (v: Visit) =>
  (v.kind === "chapter" && !known.suras.has(Number(v.ref))) ||
  (v.kind === "appendix" && !known.appendices.has(Number(v.ref))) ||
  (v.kind === "verse" && !known.verses.has(v.ref)) ||
  (v.kind === "work" && !known.works.has(v.ref));

/** Reads the names these visits lack into `known`, and says whether it still is. */
function useNames(visits: readonly Visit[]): boolean {
  const lacking = visits.filter(nameless);
  const want = (kind: string) => lacking.filter((v) => v.kind === kind).map((v) => v.ref);
  const verseKeys = want("verse");
  const slugs = want("work");
  const suras = want("chapter").length > 0;
  const documents = want("appendix").length > 0;
  const read = useAsync(
    lacking.length ? `recent ${JSON.stringify([verseKeys, slugs, suras, documents])}` : null,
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
      for (const v of verses) known.verses.set(v.key, v.text);
      for (const w of works.data ?? []) known.works.set(w.slug ?? "", w.title ?? "");
      for (const c of suraList) known.suras.set(c.number, c.title);
      for (const a of appendixList) known.appendices.set(a.number, a.title);
      return true;
    },
  );
  return lacking.length > 0 && read.state === "loading";
}

/** Reads Recent's names once a page has settled, so the search opens with them already there. */
export function useRecentAhead() {
  const history = useHistory();
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const wait = window.setTimeout(() => setSettled(true), AHEAD_MS);
    return () => window.clearTimeout(wait);
  }, []);
  useNames(settled && history && !history.paused ? latest(history.visits, SHOWN) : []);
}

/** How long after a page opens Recent's names are read, past the page's own reads. */
const AHEAD_MS = 1500;

/**
 * One of Recent's low cards on a page, as the app's `ShelfCard`: what it is from the top, up to
 * two lines, what it belongs to after it in the quieter ink, and its kind's glyph at the foot's
 * trailing end, inset a step closer than a card's own so the row stays low. The whole card opens
 * it. Where it can be forgotten on its own, the x that does so stands over the card's top trailing
 * corner, as the dock's mini player carries its own (`DismissBadge`), only while the card is
 * pointed at or the x has the keyboard's focus, where the app's card offers the same when held;
 * on a phone, which points at nothing, a thing is forgotten in History.
 */
function RecentCard({
  href,
  onClick,
  glyph,
  title,
  meta,
  onForget,
  forgetLabel,
}: {
  href: string;
  onClick?: ((e: MouseEvent) => void) | undefined;
  glyph: ReactNode;
  title: string;
  meta?: string | undefined;
  onForget?: (() => void) | undefined;
  forgetLabel?: string | undefined;
}) {
  return (
    <span className="group/recent relative flex">
      <CardLink
        href={href}
        {...(onClick ? { onClick } : {})}
        className="flex min-w-0 flex-1 flex-col gap-xs p-sm"
      >
        <Text as="span" font="label" className="line-clamp-2 flex-1">
          {title}
          {meta ? (
            <>
              {" "}
              <Text as="span" font="label" weight="regular" color="tertiary">
                {meta}
              </Text>
            </>
          ) : null}
        </Text>
        <Text as="span" color="tertiary" className="flex justify-end" aria-hidden>
          {glyph}
        </Text>
      </CardLink>
      {onForget ? (
        <DismissBadge
          aria-label={forgetLabel}
          onClick={onForget}
          // Hidden, it takes no press either, so a touch on the corner opens the card.
          className="pointer-events-none opacity-0 transition-opacity focus-visible:pointer-events-auto focus-visible:opacity-100 group-hover/recent:pointer-events-auto group-hover/recent:opacity-100"
        />
      ) : null}
    </span>
  );
}

/**
 * Recent, as the app's `RecentShelf` holds it: history's latest few of every kind with the
 * account's latest chats. On a page they are a shelf of low cards (`RecentCard`), eight at most,
 * as the app sets them; in the site search's dock (`dock`) a row of chips on its glass, five at
 * most, each with its kind's glyph and what it is in the quieter ink, and a choice goes through
 * `onChoose`, which closes the dock. A thing looked at opens where it was left, a search runs
 * again and a chat is picked up where it was left. A visit or a search is forgotten on its own
 * from its x, a chat removed from the account from its own, asked first (a chip's own, a card's over its corner while pointed at), and Clear
 * forgets the reading and searches, or with chats in the row those and every chat too, which asks
 * first; the heading's chevron opens History. Nothing
 * while it is empty; paused, the chats alone, which the pause does not keep.
 */
export function RecentRow({
  chats,
  dock = false,
  onChoose,
  onLeave,
}: {
  chats: readonly SavedChat[];
  dock?: boolean;
  /** Opens an address from the dock, which closes it. */
  onChoose?: ((href: string) => void) | undefined;
  /** The dock closing before the chat or History rises over the page. */
  onLeave?: (() => void) | undefined;
}) {
  const history = useHistory();
  const scopes = useScopes();
  const [clearing, setClearing] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const clear = useRef<HTMLSpanElement>(null);
  // A chat's x asks first, as the list of chats does: it removes the chat, not a mention of it.
  const [removing, setRemoving] = useState<{ id: string; title: string } | null>(null);
  const [removingAll, setRemovingAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // The chats removed here, which the caller's list still holds until it is read again.
  const [gone, setGone] = useState<readonly string[]>([]);
  const kept = chats.filter((c) => !gone.includes(c.id));
  // The reader's settings this page's address carries, so a search run again or a reading opened
  // from Recent keeps the languages it is read in.
  const state = readerStateFrom(quranQuery(new URLSearchParams(useAddressSearch())));

  const shown = dock ? SHOWN : SHOWN_CARDS;
  const recents = history
    ? history.paused
      ? latestRecents([], [], kept, shown)
      : latestRecents(history.visits ?? [], history.searches ?? [], kept, shown)
    : [];
  const visits = recents.flatMap((r) => ("visit" in r ? [r.visit] : []));
  // Asked of the latest visits whether or not the chats leave them room, so chats arriving later
  // start no second read.
  const naming = useNames(history && !history.paused ? latest(history.visits, shown) : []);

  if (!recents.length || !history) return null;
  // A name still being read holds the row back, rather than an address turning into it as it is read.
  if (naming && visits.some(nameless)) return null;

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
  const resume = (id: string) => {
    onLeave?.();
    void openSavedChat(id).then(
      () => openOverlay({ kind: "chat" }),
      () => undefined,
    );
  };
  const forgetAll = async () => {
    setClearing(false);
    setWhy((await history.forget("all", null)) ? null : HISTORY_NOT_DONE);
  };
  // The chats first: one that fails leaves the history too, and the dialog says so.
  const forgetWithChats = async () => {
    setBusy(true);
    try {
      await removeSavedChats();
      setGone(chats.map((c) => c.id));
      setRemovingAll(false);
      setFailed(null);
      await forgetAll();
    } catch {
      setFailed(BEFORE_SEARCH.chatsNotRemoved);
    } finally {
      setBusy(false);
    }
  };
  const removeChat = async (id: string) => {
    setBusy(true);
    try {
      await removeSavedChats(id);
      setGone((had) => [...had, id]);
      setRemoving(null);
      setFailed(null);
    } catch {
      setFailed(BEFORE_SEARCH.chatNotRemoved);
    } finally {
      setBusy(false);
    }
  };
  const glass = dock ? ({ variant: "glass" } as const) : {};

  // Each as its chip or its card draws it: a chip's words are cut to a pill's length and what it
  // belongs to follows in the quieter ink; a card says what it is alone, as the app's card does,
  // on its two lines.
  const short = (words: string, fallback = "") => (dock ? pillTitle(words, fallback) : words);
  const entries: Array<{ id: string } & Parameters<typeof RecentCard>[0]> = recents.map((r) => {
    if ("visit" in r) {
      const v = r.visit;
      const row = visitRow(v, state, {
        sura: (n) => known.suras.get(n),
        appendix: (n) => known.appendices.get(n),
        verse: (key) => known.verses.get(key),
        work: (slug) => known.works.get(slug),
      });
      const meta = row.about ?? row.what;
      return {
        id: v.id,
        href: row.href,
        onClick: through(row.href).onClick,
        glyph:
          v.kind === "appendix" || v.kind === "introduction" ? <DocumentGlyph /> : <BookGlyph />,
        title: row.title,
        meta: dock && meta ? short(meta) : undefined,
        onForget: () => history.forgetEntry("reading", v.id),
        forgetLabel: `${HISTORY_FORGET_ONE}, ${row.title}`,
      };
    }
    if ("chat" in r) {
      const c = r.chat;
      return {
        id: c.id,
        href: chatHref(plainState),
        onClick: (e: MouseEvent) => {
          e.preventDefault();
          resume(c.id);
        },
        glyph: <SparkleGlyph />,
        title: short(c.title, BEFORE_SEARCH.untitled) || BEFORE_SEARCH.untitled,
        onForget: () => {
          setFailed(null);
          setRemoving(c);
        },
        forgetLabel: `${BEFORE_SEARCH.removeChat}, ${c.title || BEFORE_SEARCH.untitled}`,
      };
    }
    const s = r.search;
    const href = keptSearchHref(s, state);
    return {
      id: s.id,
      href,
      onClick: through(href).onClick,
      glyph: <SearchGlyph />,
      title: short(s.query),
      // Where it ran, unless that was everything, which a search says by saying nothing.
      meta:
        !dock || (s.scope || EVERYTHING) === EVERYTHING
          ? undefined
          : keptScopeLabel(scopes, s.scope),
      onForget: () => history.forgetEntry("searches", s.id),
      forgetLabel: `${HISTORY_FORGET_ONE}, ${s.query}`,
    };
  });

  return (
    // The cards a step under the name, as the app's shelf; the chips close under it.
    <VStack spacing={dock ? "xs" : "sm"}>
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
          <ChevronGlyph color="tertiary" />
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
              title={kept.length ? HISTORY_FORGET_READ : HISTORY_FORGET_ALL}
              subtitle={kept.length ? HISTORY_FORGET_READ_NOTE : HISTORY_FORGET_NOTE.all}
              destructive
              onClick={() => void forgetAll()}
            />
            {kept.length ? (
              <Option
                title={HISTORY_FORGET_CHATS}
                destructive
                onClick={() => {
                  setClearing(false);
                  setFailed(null);
                  setRemovingAll(true);
                }}
              />
            ) : null}
          </OptionList>
        </Menu>
      </HStack>
      {why ? (
        <Text font="caption" color="danger" role="status">
          {why}
        </Text>
      ) : null}
      {dock ? (
        <Rail className="gap-xs" aria-label={BEFORE_SEARCH.recent}>
          {entries.map((e) => (
            <ChipLink
              key={e.id}
              variant="glass"
              href={e.href}
              {...(e.onClick ? { onClick: e.onClick } : {})}
              {...(e.onForget ? { onDismiss: e.onForget } : {})}
              {...(e.forgetLabel ? { dismissLabel: e.forgetLabel } : {})}
            >
              {e.glyph}
              {e.title}
              {e.meta ? (
                <Text as="span" font="label-sm" weight="regular" color="tertiary">
                  {e.meta}
                </Text>
              ) : null}
            </ChipLink>
          ))}
        </Rail>
      ) : (
        <Shelf label={BEFORE_SEARCH.recent}>
          {entries.map(({ id, ...card }) => (
            <RecentCard key={id} {...card} />
          ))}
        </Shelf>
      )}
      <FieldDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title={BEFORE_SEARCH.removeChatAsk}
        note={BEFORE_SEARCH.removeChatNote(removing?.title || BEFORE_SEARCH.untitled)}
        destructive
        busy={busy}
        error={failed}
        saveLabel={BEFORE_SEARCH.removeChat}
        onSave={() => {
          if (removing) void removeChat(removing.id);
        }}
      />
      <FieldDialog
        open={removingAll}
        onClose={() => setRemovingAll(false)}
        title={HISTORY_FORGET_CHATS}
        note={HISTORY_FORGET_CHATS_NOTE}
        destructive
        busy={busy}
        error={failed}
        saveLabel={HISTORY_FORGET}
        onSave={() => void forgetWithChats()}
      />
    </VStack>
  );
}

/** The Quran page shows recent readings and chats below the chapters. */
export function QuranRecent() {
  const chats = useLatestChats();
  return <RecentRow chats={chats} />;
}
