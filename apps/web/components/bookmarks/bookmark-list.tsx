"use client";

import { site } from "@ws/site";
import {
  BookmarkGlyph,
  Button,
  CheckGlyph,
  ChevronGlyph,
  Chip,
  ChipGroup,
  cn,
  EditGlyph,
  EllipsisGlyph,
  EmptyState,
  FieldDialog,
  GlyphButton,
  HStack,
  Menu,
  Option,
  OptionList,
  SearchField,
  Spacer,
  Table,
  TableRow,
  Text,
  VStack,
} from "@ws/ui";
import { useEffect, useRef, useState } from "react";
import {
  BOOKMARK_EDIT,
  BOOKMARK_KIND_NAMES,
  BOOKMARK_REMOVE,
  BOOKMARK_TAGS_ALL,
  BOOKMARKS_ALL,
  BOOKMARKS_DESELECT_ALL,
  BOOKMARKS_DONE,
  BOOKMARKS_EMPTY,
  BOOKMARKS_FILTER,
  BOOKMARKS_FIND,
  BOOKMARKS_GUEST,
  BOOKMARKS_MENU,
  BOOKMARKS_NONE_FOUND,
  BOOKMARKS_REMOVE,
  BOOKMARKS_SELECT,
  BOOKMARKS_SELECT_ALL,
  bookmarksRemoveChosen,
} from "../../content/bookmarks";
import { browserAuth } from "../../lib/auth/client";
import {
  BOOKMARK_KINDS,
  type Bookmark,
  type BookmarkKind,
  bookmarkTags,
  newestFirst,
  sameTarget,
} from "../../lib/bookmarks";
import { dayOf } from "../../lib/format";
import { byWhen } from "../../lib/history";
import { browserQuran } from "../../lib/quran/browser";
import {
  type AppendixSummary,
  appendixHref,
  type ChapterSummary,
  type ReaderState,
  suraHref,
  verseHref,
} from "../../lib/reader/href";
import { useAsync } from "../../lib/use-async";
import { SignInNote } from "../sign-in-note";
import { BookmarkEditor } from "./bookmark-editor";
import { useBookmarks } from "./bookmarks";
import { findWords, holdsEvery } from "./find";

/** What the list says when the account's bookmarks could not be read. */
const BOOKMARKS_FAILED = "Your bookmarks could not be loaded. Reload to try again.";

/**
 * What the list reads in the browser to name what is kept: a verse's text, a work's title, and a
 * sura's and an appendix's titles where no list was handed in.
 */
interface Named {
  verses: Map<string, string>;
  works: Map<string, string>;
  suras: Map<number, string>;
  appendices: Map<number, string>;
}

/**
 * The bookmarks in one list, the latest kept first, whatever each keeps. A row of chips over it
 * narrows it to one kind, All to begin with, each with its count; a row's own name says its kind
 * (2:255, Sura 2, Appendix 1, a work's title), so the list needs no headings. A row opens what it
 * keeps and names it (a verse by its key and text, a sura and an
 * appendix by their titles, a work by its title); its menu removes it. A verse's text and a
 * work's title are read once the list is known, and the list waits for them the first time, so a
 * row never shows a work's slug in place of its title; a row names it by its reference only when
 * the read fails. A row is one column of words, its name over what it keeps, so a work, which
 * has nothing beneath its name, still has the row's width on a phone.
 * The Bookmarks page hands in the sura and appendix lists it read on the server; the sheet over
 * any page reads the ones it names. Opening the list reads the account's again, so a bookmark
 * kept elsewhere (the app, another tab) is in it.
 *
 * Once any bookmark is filed under a tag, a chip over the groups narrows them to one tag, All
 * to begin with, from a menu of the tags in use with their counts. A row shows its note and its
 * tags beneath what it names, and its menu changes both (`BookmarkEditor`).
 *
 * As the app keeps them, the rows stand in sections by when each was kept (Today, Yesterday,
 * Previous 7 Days, Previous 30 Days, then each month), a field finds a bookmark by its name, a
 * verse's words, its note or its tags (every word typed somewhere among them), and the menu
 * beside the chips selects some or all of those shown to remove at once, asked first.
 */
export function BookmarkList({
  state,
  chapters,
  appendices,
}: {
  state: ReaderState;
  chapters?: readonly ChapterSummary[] | undefined;
  appendices?: readonly AppendixSummary[] | undefined;
}) {
  const bookmarks = useBookmarks();
  const [tag, setTag] = useState<string | null>(null);
  const [kind, setKind] = useState<BookmarkKind | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [editing, setEditing] = useState<Bookmark | null>(null);
  const [query, setQuery] = useState("");
  const [menu, setMenu] = useState(false);
  /** Choosing rows to remove, and those chosen by their kind and reference. */
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const control = useRef<HTMLSpanElement>(null);
  const more = useRef<HTMLSpanElement>(null);
  const refresh = bookmarks?.refresh;
  useEffect(() => {
    refresh?.(true);
  }, [refresh]);
  const list = bookmarks?.list ?? null;
  const verseKeys = (list ?? []).filter((b) => b.kind === "verse").map((b) => b.ref);
  const slugs = (list ?? []).filter((b) => b.kind === "work").map((b) => b.ref);
  const suras = !chapters && (list ?? []).some((b) => b.kind === "chapter");
  const documents = !appendices && (list ?? []).some((b) => b.kind === "appendix");
  const wanted = list
    ? JSON.stringify([state.primary, [...verseKeys].sort(), [...slugs].sort(), suras, documents])
    : null;
  const named = useAsync<Named>(wanted && `bookmarks ${wanted}`, async () => {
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
  // The names last read stand while a change reads them again, so a removal does not blank them.
  const last = useRef<Named | null>(null);
  if (named.state === "done") last.current = named.value;
  const names = last.current;

  // The account's list could not be read: said, as History says it, rather than a blank sheet.
  // Opening the list again reads it again.
  if (bookmarks?.failed) return <EmptyState>{BOOKMARKS_FAILED}</EmptyState>;
  if (!bookmarks || list === null) return null;
  if (!names && named.state === "loading") return null;
  if (!list.length) return <EmptyState>{BOOKMARKS_EMPTY}</EmptyState>;

  const row = (b: Bookmark) => {
    switch (b.kind) {
      case "verse": {
        const [c = 0, v = 0] = b.ref.split(":").map(Number);
        return { href: verseHref(state, c, v), title: b.ref, about: names?.verses.get(b.ref) };
      }
      case "chapter": {
        const n = Number(b.ref);
        const about = chapters ? chapters.find((x) => x.number === n)?.title : names?.suras.get(n);
        return { href: suraHref(state, n), title: `Sura ${n}`, about };
      }
      case "appendix": {
        const n = Number(b.ref);
        const about = appendices
          ? appendices.find((x) => x.number === n)?.title
          : names?.appendices.get(n);
        return { href: appendixHref(state, n), title: `Appendix ${n}`, about };
      }
      case "work":
        return {
          href: `${site.library}/work/${b.ref}`,
          title: names?.works.get(b.ref) || b.ref,
          about: undefined,
        };
    }
  };

  const tags = bookmarkTags(list);
  // A tag no bookmark holds any longer is All again.
  const chosen = tags.some((t) => t.tag === tag) ? tag : null;
  const tagged = chosen ? list.filter((b) => b.tags.includes(chosen)) : list;
  const count = (k: BookmarkKind) => tagged.filter((b) => b.kind === k).length;
  const kinds = BOOKMARK_KINDS.filter((k) => count(k));
  // A kind the tag leaves none of is All again.
  const only = kind && kinds.includes(kind) ? kind : null;
  const words = findWords(query);
  const shown = newestFirst(only ? tagged.filter((b) => b.kind === only) : tagged).filter((b) => {
    const r = row(b);
    return holdsEvery(words, [r.title, r.about, b.note, ...b.tags]);
  });
  const choose = (t: string | null) => {
    setTag(t);
    setChoosing(false);
  };
  const idOf = (b: Bookmark) => `${b.kind} ${b.ref}`;
  // Only what is still shown counts as chosen, so a filter changed while choosing never removes
  // a row out of sight.
  const marked = shown.filter((b) => picked.has(idOf(b)));
  const whole = shown.length > 0 && marked.length === shown.length;
  const pick = (b: Bookmark) =>
    setPicked((was) => {
      const next = new Set(was);
      if (!next.delete(idOf(b))) next.add(idOf(b));
      return next;
    });
  const startSelecting = (all: boolean) => {
    setMenu(false);
    setPicked(new Set(all ? shown.map(idOf) : []));
    setSelecting(true);
  };
  const stopSelecting = () => {
    setSelecting(false);
    setPicked(new Set());
    setConfirming(false);
  };
  const removeChosen = () => {
    for (const b of marked) bookmarks.remove(b);
    stopSelecting();
  };
  // The row being changed, as the list now has it, so a removal elsewhere closes the dialog.
  const open = editing && list.find((b) => sameTarget(b, editing));
  return (
    <VStack spacing="md">
      {selecting ? (
        <HStack spacing="sm">
          <Button onClick={stopSelecting}>{BOOKMARKS_DONE}</Button>
          <Spacer />
          <Button onClick={() => setPicked(new Set(whole ? [] : shown.map(idOf)))}>
            {whole ? BOOKMARKS_DESELECT_ALL : BOOKMARKS_SELECT_ALL}
          </Button>
          <Button destructive disabled={!marked.length} onClick={() => setConfirming(true)}>
            {marked.length ? `${BOOKMARKS_REMOVE} (${marked.length})` : BOOKMARKS_REMOVE}
          </Button>
        </HStack>
      ) : (
        <HStack spacing="sm">
          <ChipGroup label={BOOKMARKS_FILTER} className="flex-1">
            <Chip selected={only === null} count={tagged.length} onClick={() => setKind(null)}>
              {BOOKMARKS_ALL}
            </Chip>
            {kinds.length > 1
              ? kinds.map((k) => (
                  <Chip key={k} selected={only === k} count={count(k)} onClick={() => setKind(k)}>
                    {BOOKMARK_KIND_NAMES[k]}
                  </Chip>
                ))
              : null}
            {tags.length ? (
              <>
                <span ref={control} className="inline-flex">
                  <Chip
                    selected={chosen !== null}
                    onClick={() => setChoosing((c) => !c)}
                    aria-label={`${BOOKMARKS_FILTER}: ${chosen ?? BOOKMARK_TAGS_ALL}`}
                    aria-haspopup="dialog"
                    aria-expanded={choosing}
                  >
                    {chosen ?? BOOKMARK_TAGS_ALL}
                    <ChevronGlyph direction="down" />
                  </Chip>
                </span>
                <Menu
                  anchor={control}
                  open={choosing}
                  onClose={() => setChoosing(false)}
                  aria-label={BOOKMARKS_FILTER}
                >
                  <OptionList>
                    <Option
                      title={BOOKMARK_TAGS_ALL}
                      value={list.length}
                      selected={chosen === null}
                      onClick={() => choose(null)}
                    />
                    {tags.map((t) => (
                      <Option
                        key={t.tag}
                        title={t.tag}
                        value={t.count}
                        selected={chosen === t.tag}
                        onClick={() => choose(t.tag)}
                      />
                    ))}
                  </OptionList>
                </Menu>
              </>
            ) : null}
          </ChipGroup>
          <span ref={more} className="inline-flex">
            <GlyphButton
              aria-label={BOOKMARKS_MENU}
              title={BOOKMARKS_MENU}
              aria-haspopup="dialog"
              aria-expanded={menu}
              onClick={() => setMenu((m) => !m)}
            >
              <EllipsisGlyph />
            </GlyphButton>
          </span>
          <Menu
            anchor={more}
            open={menu}
            onClose={() => setMenu(false)}
            aria-label={BOOKMARKS_MENU}
          >
            <OptionList>
              <Option title={BOOKMARKS_SELECT} onClick={() => startSelecting(false)} />
              <Option title={BOOKMARKS_SELECT_ALL} onClick={() => startSelecting(true)} />
            </OptionList>
          </Menu>
        </HStack>
      )}
      <SearchField
        value={query}
        onChange={setQuery}
        placeholder={BOOKMARKS_FIND}
        aria-label={BOOKMARKS_FIND}
      />
      {shown.length ? null : <EmptyState>{BOOKMARKS_NONE_FOUND}</EmptyState>}
      {byWhen(shown, (b) => b.created_at).map((group) => (
        <VStack key={group.title} spacing="sm">
          <Text as="h2" font="label">
            {group.title}
          </Text>
          <Table
            label={group.title}
            // The period's heading names the card, as History's does; a head on every card
            // repeated it.
            head={false}
            columns={[
              { key: "title", header: "Bookmark", kind: "primary", size: "grow", wrap: true },
              { key: "kept", header: "Kept", kind: "mono", wide: true },
              { key: "remove", header: "", kind: "control", alignment: "trailing" },
            ]}
          >
            {group.items.map((b) => {
              const r = row(b);
              const on = picked.has(idOf(b));
              return selecting ? (
                <TableRow
                  key={idOf(b)}
                  selected={on}
                  onSelect={() => pick(b)}
                  cells={{
                    title: <Named title={r.title} about={r.about} bookmark={b} />,
                    kept: dayOf(b.created_at),
                    // The row's check, filled in the accent once chosen, as a chosen verse's is.
                    remove: (
                      <span
                        aria-hidden
                        className={cn(
                          "flex size-icon-md items-center justify-center rounded-pill border",
                          on ? "border-transparent bg-tinted" : "border-hairline-2",
                        )}
                      >
                        {on ? <CheckGlyph color="on-tile" /> : null}
                      </span>
                    ),
                  }}
                />
              ) : (
                <TableRow
                  key={idOf(b)}
                  href={r.href}
                  cells={{
                    title: <Named title={r.title} about={r.about} bookmark={b} />,
                    kept: dayOf(b.created_at),
                    remove: (
                      <RowMenu
                        title={r.title}
                        onEdit={() => setEditing(b)}
                        onRemove={() => bookmarks.remove(b)}
                      />
                    ),
                  }}
                />
              );
            })}
          </Table>
        </VStack>
      ))}
      <FieldDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={bookmarksRemoveChosen(marked.length)}
        destructive
        saveLabel={BOOKMARKS_REMOVE}
        canSave={marked.length > 0}
        onSave={removeChosen}
      />
      {open ? (
        <BookmarkEditor
          bookmark={open}
          known={tags.map((t) => t.tag)}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {bookmarks.signedIn ? null : <SignInNote title={BOOKMARKS_GUEST} next={site.bookmarks} />}
    </VStack>
  );
}

/**
 * A row's one control, as a History row has one: a menu that changes its note and tags or
 * removes it, as the app's row does from its context menu. Two buttons on every row left the
 * row's words a narrow column on a phone.
 */
function RowMenu({
  title,
  onEdit,
  onRemove,
}: {
  title: string;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const choose = (act: () => void) => () => {
    setOpen(false);
    act();
  };
  return (
    <>
      <span ref={anchor} className="inline-flex">
        <GlyphButton
          aria-label={`${BOOKMARKS_MENU}, ${title}`}
          title={BOOKMARKS_MENU}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <EllipsisGlyph />
        </GlyphButton>
      </span>
      <Menu
        anchor={anchor}
        open={open}
        onClose={() => setOpen(false)}
        aria-label={`${BOOKMARKS_MENU}, ${title}`}
      >
        <OptionList>
          <Option
            leading={<EditGlyph aria-hidden />}
            title={BOOKMARK_EDIT}
            onClick={choose(onEdit)}
          />
          <Option
            leading={<BookmarkGlyph filled aria-hidden />}
            title={BOOKMARK_REMOVE}
            destructive
            onClick={choose(onRemove)}
          />
        </OptionList>
      </Menu>
    </>
  );
}

/**
 * A row's words: its name, then beneath it, in the second ink, the verse or the title, its note
 * and its tags.
 */
function Named({
  title,
  about,
  bookmark,
}: {
  title: string;
  about: string | undefined;
  bookmark: Bookmark;
}) {
  if (!about && !bookmark.note && !bookmark.tags.length) return title;
  return (
    <VStack spacing="xs" alignment="leading">
      <span>{title}</span>
      {about ? (
        <Text as="span" font="subhead" color="secondary">
          {about}
        </Text>
      ) : null}
      {bookmark.note ? <Text font="subhead">{bookmark.note}</Text> : null}
      {bookmark.tags.length ? <Text font="caption">{bookmark.tags.join(", ")}</Text> : null}
    </VStack>
  );
}
