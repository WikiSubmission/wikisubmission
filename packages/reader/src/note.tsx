"use client";

import { TextLink, UI_COPY } from "@ws/ui";
import { createContext, useContext } from "react";
import { Highlight } from "./marked.tsx";

/** A note's text cut at what it refers to: plain runs, and the references as the note wrote them. */
export type NoteSegment =
  | { kind: "text"; text: string }
  | { kind: "verse"; chapter: number; verse: number; text: string }
  | { kind: "appendix"; number: number; text: string }
  | { kind: "introduction"; text: string };

/**
 * What a footnote refers to and where each reference leads: the app says both, since the work's
 * citation rules and its addresses are its own. Without a provider a note is plain text.
 */
export interface NoteLinks {
  /** The note's text cut at its references; `chapter` resolves a verse named by number alone. */
  references: (text: string, chapter: number) => NoteSegment[];
  /** A verse's own sheet, or its sura at the verse. */
  verse: (chapter: number, verse: number) => string;
  appendix: (number: number) => string;
  introduction: () => string;
}

export const NoteLinksContext = createContext<NoteLinks | null>(null);

/**
 * A footnote's text with what it refers to as links: the appendices and the introduction it
 * names, the verses it cites, and the footnotes of other verses, each opening in its own sheet.
 * The note's own sura resolves a verse named by its number alone ("Verse 146"). The text between
 * keeps any search highlight.
 */
export function NoteText({
  text,
  chapter,
  highlight,
}: {
  text: string;
  /** The sura the note belongs to. */
  chapter: number;
  highlight?: readonly string[] | undefined;
}) {
  const links = useContext(NoteLinksContext);
  if (!links) return highlight ? <Highlight text={text} words={highlight} /> : text;
  const segments = links.references(text, chapter);
  let at = 0;
  return (
    <>
      {segments.map((s) => {
        const key = `${at}-${s.text.length}`;
        at += s.text.length;
        if (s.kind === "text")
          return highlight ? (
            <Highlight key={key} text={s.text} words={highlight} />
          ) : (
            <span key={key}>{s.text}</span>
          );
        const href =
          s.kind === "verse"
            ? links.verse(s.chapter, s.verse)
            : s.kind === "appendix"
              ? links.appendix(s.number)
              : links.introduction();
        const label =
          s.kind === "verse"
            ? UI_COPY.verse(`${s.chapter}:${s.verse}`)
            : s.kind === "appendix"
              ? UI_COPY.appendix(s.number)
              : UI_COPY.introduction;
        return (
          <TextLink key={key} href={href} aria-label={label} data-reference="">
            {s.text}
          </TextLink>
        );
      })}
    </>
  );
}
