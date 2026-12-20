"use client";

import {
  ArrowOutGlyph,
  BookmarkGlyph,
  CheckGlyph,
  CopyGlyph,
  DocumentGlyph,
  EllipsisGlyph,
  GlyphButton,
  InfoGlyph,
  Menu,
  Option,
  OptionList,
  ShareGlyph,
  SparkleGlyph,
  useToast,
} from "@ws/ui";
import { type ReactNode, useRef, useState } from "react";
import { BOOKMARK_ADD, BOOKMARK_REMOVE } from "../content/bookmarks";
import { ASK_ABOUT_VERSE } from "../content/quran";
import { RESULT_MENU } from "../content/search";
import { aiConfigured } from "../lib/ai";
import { beginVerseChat } from "../lib/ai/chat-session";
import { verseBookmark } from "../lib/bookmarks";
import { useOverlay } from "../lib/reader/overlay";
import type { ChosenItem } from "../lib/reader/selection";
import { useBookmarks } from "./bookmarks/bookmarks";
import { useNoteVerse } from "./history/history";
import { shareWords, useTextSheet, useVerseSelection } from "./reader/verse-selection";

/** A verse found: its place, its words as Copy takes them, and its own sheet. */
interface FoundVerse {
  chapter: number;
  verse: number;
  text: string;
  about: string;
}

/**
 * A search result's menu, at its card's head, as the app's long press on a result: a verse's own
 * actions (Copy, Share, Bookmark, Text, Ask, Select where verses can be chosen, About), or for any
 * other result Open, Copy of its title and words, and Share of where it lives on the site (a place
 * on another site, a recording or a newsletter page, has no address of ours to share).
 */
export function ResultMenu({
  title,
  verse,
  words,
  href,
  external = false,
  choice,
}: {
  /** What the result is, for the menu's name: "2:255", "Appendix 1, ...". */
  title: string;
  verse?: FoundVerse | undefined;
  /** The words found, without marks, for Copy. */
  words?: string | undefined;
  href?: string | undefined;
  external?: boolean;
  /** What Select starts the choosing with, where results can be chosen. */
  choice?: ChosenItem | undefined;
}) {
  const [open, setOpen] = useState(false);
  const control = useRef<HTMLSpanElement>(null);
  const { toast, show } = useToast();
  const textSheet = useTextSheet();
  const bookmarks = useBookmarks();
  const selection = useVerseSelection();
  const overlay = useOverlay();
  const noteVerse = useNoteVerse();
  const choose = (act: () => void) => () => {
    setOpen(false);
    act();
  };
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      show(RESULT_MENU.copied);
    } catch {
      show(RESULT_MENU.notCopied, "danger");
    }
  };
  const said = (how: "shared" | "copied" | "refused", copied: string = RESULT_MENU.copied) => {
    if (how === "copied") show(copied);
    else if (how === "refused") show(RESULT_MENU.notCopied, "danger");
  };
  const looked = () => {
    if (verse) noteVerse(verse.chapter, verse.verse);
  };

  let options: ReactNode;
  if (verse) {
    const key = `${verse.chapter}:${verse.verse}`;
    const target = verseBookmark(verse.chapter, verse.verse);
    const kept = bookmarks?.has(target) ?? false;
    options = (
      <>
        <Option
          leading={<CopyGlyph aria-hidden />}
          title={RESULT_MENU.copy}
          onClick={choose(() => {
            looked();
            void copy(verse.text);
          })}
        />
        <Option
          leading={<ShareGlyph aria-hidden />}
          title={RESULT_MENU.share}
          onClick={choose(() => {
            looked();
            void shareWords(verse.text).then((how) => said(how));
          })}
        />
        {bookmarks ? (
          <Option
            leading={<BookmarkGlyph filled={kept} aria-hidden />}
            title={kept ? BOOKMARK_REMOVE : BOOKMARK_ADD}
            disabled={bookmarks.list === null}
            onClick={choose(() => {
              looked();
              bookmarks.toggle(target);
            })}
          />
        ) : null}
        <Option
          leading={<DocumentGlyph aria-hidden />}
          title={RESULT_MENU.text}
          onClick={choose(() => {
            looked();
            textSheet.read(verse.text);
          })}
        />
        {aiConfigured ? (
          <Option
            leading={<SparkleGlyph aria-hidden />}
            title={ASK_ABOUT_VERSE}
            onClick={choose(() => {
              looked();
              beginVerseChat(key);
              overlay.open({ kind: "chat" });
            })}
          />
        ) : null}
        {selection ? (
          <Option
            leading={<CheckGlyph aria-hidden />}
            title={RESULT_MENU.select}
            onClick={choose(() => selection.start({ key, text: verse.text }))}
          />
        ) : null}
        <Option
          href={verse.about}
          leading={<InfoGlyph aria-hidden />}
          title={RESULT_MENU.about}
          onClick={() => setOpen(false)}
        />
      </>
    );
  } else {
    const shared = href && !external ? href : null;
    options = (
      <>
        {href ? (
          <Option
            href={href}
            {...(external ? { as: "a" as const, target: "_blank", rel: "noreferrer" } : {})}
            leading={<ArrowOutGlyph aria-hidden />}
            title={RESULT_MENU.open}
            onClick={() => setOpen(false)}
          />
        ) : null}
        <Option
          leading={<CopyGlyph aria-hidden />}
          title={RESULT_MENU.copy}
          onClick={choose(() => void copy(words ? `${title}\n\n${words}` : title))}
        />
        {shared ? (
          <Option
            leading={<ShareGlyph aria-hidden />}
            title={RESULT_MENU.share}
            onClick={choose(() => {
              void shareLink(title, new URL(shared, window.location.origin).toString()).then(
                (how) => said(how, RESULT_MENU.linkCopied),
              );
            })}
          />
        ) : null}
        {selection && choice ? (
          <Option
            leading={<CheckGlyph aria-hidden />}
            title={RESULT_MENU.select}
            onClick={choose(() => selection.start(choice))}
          />
        ) : null}
      </>
    );
  }

  return (
    <>
      <span ref={control} className="inline-flex shrink-0">
        <GlyphButton
          aria-label={`${RESULT_MENU.more}, ${title}`}
          title={RESULT_MENU.more}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <EllipsisGlyph />
        </GlyphButton>
      </span>
      <Menu anchor={control} open={open} onClose={() => setOpen(false)} trailing aria-label={title}>
        <OptionList>{options}</OptionList>
      </Menu>
      {textSheet.sheet}
      {toast}
    </>
  );
}

/** A link shared: the system's share sheet where the browser has one, else copied. */
async function shareLink(title: string, url: string): Promise<"shared" | "copied" | "refused"> {
  if (typeof navigator.share === "function") {
    await navigator.share({ title, url }).catch(() => {});
    return "shared";
  }
  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    return "refused";
  }
}
