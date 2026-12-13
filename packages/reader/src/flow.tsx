"use client";

import { cn, focusRing, UI_COPY } from "@ws/ui";
import { Fragment } from "react";
import { Basmalah } from "./basmalah.tsx";
import {
  type BookBlock,
  type BookPair,
  type BookVerse,
  chapterOf,
  PAIR_OF,
  splitInitial,
} from "./book.ts";
import { MarkedText } from "./marked.tsx";
import { NoteText } from "./note.tsx";

/*
 * The book as one continuous column, read by scrolling, set as a printed page is where a scroll
 * can carry it: the voice and its figures, the title line, the Basmalah, subtitles in small caps
 * with a section's room above them, the first line of a section in small caps, raised verse
 * numbers in the accent, justified and hyphenated lines with hanging punctuation, paragraphs run
 * on with the next indented, and a verse's footnotes beneath the paragraph its mark is in under a
 * short rule. Where the page's habit would leave a hole it is left out: the drop initial opens
 * the sura only when its first paragraph is long enough to fill the initial's two lines. A
 * paragraph is a section's verses run on; a long section breaks into paragraphs of a comfortable
 * length, at a verse with notes where one falls, so a note is never far from its mark; a verse
 * stands as a paragraph alone only when it is that long itself. Every verse keeps its id, so a
 * link lands on it and the dock follows the verse in view as it does in any scrolling mode.
 *
 * With texts set beside it (`pairs`: the original, its transliteration, another translation) the
 * book is a parallel text: each paragraph is followed by the same verses in each, one column on a
 * phone and two facing from a wide page, the notes under the book's own text. Paragraphs are
 * shorter then, so a paragraph and its counterpart are in view together, and each stands flush
 * with room beneath, since paragraphs set side by side cannot run on. Nothing beside it, the
 * book is the plain page.
 */

/** A paragraph shorter than this runs on past a verse's notes rather than ending on them. */
const MIN_WORDS = 60;
/** A paragraph past this ends at the next verse, notes or not. */
const MAX_WORDS = 170;
/** The opening paragraph takes the drop initial only with this many words to wrap round it. */
const INITIAL_WORDS = 45;

/** The same bounds for a paragraph with texts beside it, which is read against them. */
const PAIRED_MIN_WORDS = 30;
const PAIRED_MAX_WORDS = 80;

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

interface Paragraph {
  verses: BookVerse[];
  /** The first paragraph of a section: its first line in small caps. */
  opens: boolean;
}

type Piece =
  { kind: "line"; block: Exclude<BookBlock, BookVerse> } | { kind: "para"; para: Paragraph };

/**
 * Verses gathered into paragraphs: a subtitle opens one; a verse with notes closes one once it
 * has a paragraph's worth of words, and any verse does past a comfortable length.
 */
function gather(blocks: readonly BookBlock[], fewest: number, most: number): Piece[] {
  const out: Piece[] = [];
  let para: Paragraph | null = null;
  let length = 0;
  let opens = true;
  const flush = () => {
    if (para?.verses.length) out.push({ kind: "para", para });
    para = null;
    length = 0;
  };
  for (const b of blocks) {
    if (b.kind !== "verse") {
      flush();
      out.push({ kind: "line", block: b });
      if (b.kind === "heading") opens = true;
      continue;
    }
    para ??= { verses: [], opens };
    opens = false;
    para.verses.push(b);
    length += words(b.text);
    if ((b.notes.length && length >= fewest) || length >= most) flush();
  }
  flush();
  return out;
}

interface BookFlowProps {
  blocks: readonly BookBlock[];
  /** The character in verse text where a footnote attaches. */
  footnoteMark: string;
  /** Names the text for assistive technology: "Sura 2, The Heifer". */
  label: string;
  /** The book in the original Arabic: set right to left in the Arabic face. */
  arabic?: boolean;
  /** The texts set beside each paragraph, in order; each verse carries its own (`BookVerse.pairs`). */
  pairs?: readonly BookPair[] | undefined;
  className?: string;
}

/** A paragraph's verses in one of the texts beside the book, each under its number. */
function PairParagraph({ pair, verses }: { pair: BookPair; verses: readonly BookVerse[] }) {
  return (
    <p
      className={cn(
        "book-flow-para book-pair",
        pair.face === "arabic" ? "book-pair-arabic text-ink-1" : "text-reading",
        pair.face === "voice" && (pair.aid ? "book-pair-aid text-ink-2" : "text-ink-1"),
      )}
      dir={pair.dir}
      lang={pair.lang}
    >
      {verses.map((v) => {
        const text = v.pairs?.[pair.id]?.trim();
        if (!text) return null;
        return (
          <Fragment key={v.id}>
            <span className="book-verse" {...{ [PAIR_OF]: v.id }}>
              <span className="book-number text-ink-2">{v.number}</span>
              {text}
            </span>{" "}
          </Fragment>
        );
      })}
    </p>
  );
}

export function BookFlow({ blocks, footnoteMark, label, arabic, pairs, className }: BookFlowProps) {
  const beside = arabic ? [] : (pairs ?? []);
  const paired = beside.length > 0;
  const pieces = paired
    ? gather(blocks, PAIRED_MIN_WORDS, PAIRED_MAX_WORDS)
    : gather(blocks, MIN_WORDS, MAX_WORDS);
  const opening = pieces.find((p) => p.kind === "para");
  // A dropped letter wants a page's width to wrap round it, which a column of two does not have.
  const initial =
    !paired &&
    opening?.kind === "para" &&
    opening.para.verses.reduce((n, v) => n + words(v.text), 0) >= INITIAL_WORDS
      ? opening.para.verses[0]?.id
      : undefined;
  const render = (piece: Piece) => {
    if (piece.kind === "line") {
      const b = piece.block;
      if (b.kind === "title")
        return (
          <div key={b.id} className="book-title">
            {/* The sura's heading, as in Verses and Words: the outline runs h1, h2, h3. */}
            <h2 className="text-title text-balance text-ink-1">
              {b.text}
              {b.sub ? <span className="text-ink-2"> {b.sub}</span> : null}
            </h2>
          </div>
        );
      if (b.kind === "opening")
        return (
          <Basmalah key={b.id} id={b.id} text={b.text} className="book-opening verse-anchor" />
        );
      // A section opened without its subtitle: the paragraph break alone.
      if (!b.text) return null;
      return (
        <h3 key={b.id} className="book-heading text-subhead text-ink-2">
          {b.text}
        </h3>
      );
    }
    const { verses, opens } = piece.para;
    const first = verses[0]?.id;
    const notes = verses.filter((v) => v.notes.length);
    const text = (
      <p
        // The Arabic book takes its face, size and leading from `.book-flow-arabic`; the reading
        // role's utility would override them (utilities outrank components).
        className={cn("book-flow-para text-ink-1", !arabic && "text-reading")}
        data-opens={opens || undefined}
      >
        {verses.map((v) => {
          const drop = v.id === initial ? splitInitial(v.text) : null;
          const text = drop ? drop[1] : v.text;
          // What opens a verse and leads to its sheet: its number, or the drop initial. The
          // initial is drawn for the eye alone and read again in the text, so a screen
          // reader hears the verse's first word whole, not the link's name in its place.
          const lead = drop ? <span aria-hidden>{drop[0]}</span> : v.number;
          const leadClass = drop
            ? "book-initial text-ink-1"
            : "book-number text-accent hover:text-accent-pressed";
          // The space between verses stands outside each, so a verse's highlight ends with its
          // last word.
          return (
            <Fragment key={v.id}>
              <span
                id={v.id}
                className={cn("book-verse verse-anchor", v.live && "bg-accent-wash")}
                aria-current={v.live ? "true" : undefined}
              >
                {v.href ? (
                  <a
                    href={v.href}
                    className={cn(leadClass, "rounded-control", focusRing)}
                    aria-label={UI_COPY.verse(v.id)}
                  >
                    {lead}
                  </a>
                ) : (
                  <span className={leadClass}>{lead}</span>
                )}
                {drop ? <span className="sr-only">{drop[0]}</span> : null}
                <MarkedText text={text.trimEnd()} footnoteMark={footnoteMark} />
              </span>{" "}
            </Fragment>
          );
        })}
      </p>
    );
    const footnotes = notes.length ? (
      <div className="book-flow-notes">
        {notes.flatMap((v) =>
          v.notes.map((note, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a note's place among its verse's notes is its identity
            <p key={`${v.id}-${i}`} className="book-flow-note text-subhead text-ink-2">
              *{v.id} <NoteText text={note} chapter={chapterOf(v.id)} />
            </p>
          )),
        )}
      </div>
    ) : null;
    if (!paired)
      return (
        <div key={first} className="book-flow-block">
          {text}
          {footnotes}
        </div>
      );
    const side = (which: BookPair["side"]) =>
      beside
        .filter((p) => p.side === which)
        .map((p) => <PairParagraph key={p.id} pair={p} verses={verses} />);
    return (
      <div key={first} className="book-flow-block">
        <div className="book-pair-side">
          {text}
          {side("own")}
          {footnotes}
        </div>
        <div className="book-pair-side">{side("across")}</div>
      </div>
    );
  };
  return (
    <section
      className={cn("book-flow", arabic && "book-flow-arabic", className)}
      data-paired={paired || undefined}
      aria-label={label}
      {...(arabic ? { dir: "rtl", lang: "ar" } : {})}
    >
      {pieces.map(render)}
    </section>
  );
}
