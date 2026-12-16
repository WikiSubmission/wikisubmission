"use client";

import {
  ArrowOutGlyph,
  BookGlyph,
  ChevronGlyph,
  cn,
  DocumentGlyph,
  LinkElement,
  RecordingGlyph,
  Text,
} from "@ws/ui";
import { createContext, type ReactNode, useContext } from "react";

/**
 * What a result is, which decides how its words are set: as its source is where it lives. A verse
 * as the reader shows it; a subtitle in the accent, as the reader heads a section; a footnote small
 * and italic; the introduction or an appendix in the book's voice under a head in small capitals; a
 * minute of a recording as a transcript; a page of a newsletter under its masthead; a page of a
 * book under its title and author; a blog post under its headline.
 */
export type ResultKind =
  "verse" | "subtitle" | "footnote" | "document" | "recording" | "issue" | "book" | "post";

const KindContext = createContext<ResultKind>("verse");

/** The face an excerpt of each kind is set in. */
const FACE: Record<ResultKind, "verse" | "reading" | "body" | "subhead"> = {
  verse: "verse",
  subtitle: "subhead",
  footnote: "subhead",
  document: "reading",
  recording: "body",
  issue: "body",
  book: "body",
  post: "body",
};

/** The glyph a result's head leads with, so a run of mixed results reads by kind at a glance. */
const GLYPH: Record<ResultKind, ReactNode> = {
  verse: <BookGlyph />,
  subtitle: <BookGlyph />,
  footnote: <BookGlyph />,
  document: <DocumentGlyph />,
  recording: <RecordingGlyph />,
  issue: <DocumentGlyph />,
  book: <BookGlyph />,
  post: <DocumentGlyph />,
};

/**
 * Results as a column of cards a small step apart, for any set of ResultItems: the sheet's and the
 * page's alike. It carries the direction and language of the translation the results are in.
 */
export function ResultList({
  dir,
  lang,
  children,
}: {
  dir?: "ltr" | "rtl" | undefined;
  lang?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-sm" dir={dir} lang={lang}>
      {children}
    </div>
  );
}

/**
 * One search result, a card of glass read top down: what it is (a verse's key, a document's
 * title, a recording's name) after the glyph of its kind, who wrote it when that matters (a book's
 * author, an article's blog) in the second ink beneath, and then what it found, one passage or
 * several from the same source parted by hairlines, each with where it is. With `href` the whole
 * card opens its first place, a chevron at the head's trailing end saying so (an arrow out for
 * another site), as the app's cards do; a later place opens with a press on its own words
 * (`ResultExcerpt`'s `href`). Each kind is set as its source is (ResultKind); the passages take
 * the item's kind.
 */
export function ResultItem({
  kind = "verse",
  head,
  credit,
  glyph,
  actions,
  href,
  external = false,
  label,
  children,
}: {
  kind?: ResultKind;
  /** What it is: "2:255", "Appendix 17, Death", "Audio #41". It wraps; it is never cut short. */
  head?: ReactNode;
  /** Who wrote it, beneath the head: a book's author, an article's blog. */
  credit?: ReactNode;
  /** Before the head, a gap apart, centered on its first line; the kind's own by default. */
  glyph?: ReactNode;
  /**
   * At the head's trailing end, or beside the first words where there is no head (a footnote):
   * a verse's check while verses are being chosen, else the result's menu.
   */
  actions?: ReactNode;
  /** Where the card opens: its first place. */
  href?: string | undefined;
  /** Another site's page, opened in a new tab. */
  external?: boolean;
  /** What a screen reader hears for the card's link: where it opens, and the source. */
  label?: string | undefined;
  /** One ResultExcerpt or more. */
  children: ReactNode;
}) {
  const caps = kind === "document" || kind === "issue";
  // The card's link, stretched over it, the controls inside standing above it.
  const opens = href ? (
    <LinkElement
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noreferrer" : undefined}
      aria-label={label}
      className="result-card-link"
    />
  ) : null;
  const mark = href ? (
    <span aria-hidden className="flex shrink-0 items-center text-ink-3">
      {external ? <ArrowOutGlyph /> : <ChevronGlyph />}
    </span>
  ) : null;
  return (
    <KindContext.Provider value={kind}>
      <article
        className={cn(
          "card-surface relative flex flex-col gap-sm rounded-card p-md",
          href && "swell",
          href && "result-card",
        )}
        data-kind={kind}
      >
        {opens}
        {head ? (
          <div className="flex items-start gap-xs">
            <div className="flex min-w-0 flex-1 flex-col">
              <Text
                as="h3"
                font={kind === "document" ? "reading" : kind === "post" ? "heading" : "label"}
                color="primary"
                {...(caps ? {} : { weight: "semibold" as const })}
                className={cn(
                  "flex items-start gap-xs",
                  caps ? "result-head-caps" : "tabular-nums",
                )}
              >
                {/* A line of the head's own height, empty but for a zero-width space, so the glyph
                  centers on the first line however many the head wraps to. */}
                <span aria-hidden className="flex shrink-0 items-center text-ink-3">
                  {"\u200b"}
                  {glyph ?? GLYPH[kind]}
                </span>
                <span className="min-w-0">{head}</span>
              </Text>
              {credit ? (
                <Text font="caption" color="secondary">
                  {credit}
                </Text>
              ) : null}
            </div>
            {actions ? <div className="-my-xs flex shrink-0 items-center">{actions}</div> : null}
            {mark}
          </div>
        ) : null}
        {/* With no head (a footnote), the actions and the chevron stand beside the first words. */}
        {head || (!mark && !actions) ? (
          <div className="result-passages flex flex-col">{children}</div>
        ) : (
          <div className="flex items-start gap-sm">
            <div className="result-passages flex min-w-0 flex-1 flex-col">{children}</div>
            {actions ? <div className="-my-xs flex shrink-0 items-center">{actions}</div> : null}
            {mark}
          </div>
        )}
      </article>
    </KindContext.Provider>
  );
}

/**
 * A passage a result found: its words, with what matched marked, in its item's face and the first
 * ink, then where it is beneath, written as it is, in the caption role and the second ink. The card's own link opens its
 * first place; a later place with an `href` of its own opens with a press on its words, as the
 * app's do. A footnote is italic, except in a right-to-left script, which has no italic. The line
 * beneath is the interface's, left to right.
 */
export function ResultExcerpt({
  href,
  external = false,
  label,
  reference,
  dir,
  lang,
  children,
}: {
  /** Where this place opens, where it is not the card's first. */
  href?: string | undefined;
  /** Another site's page, opened in a new tab. */
  external?: boolean;
  /** What a screen reader hears for the link: where it opens, the source and the place. */
  label?: string | undefined;
  /** Where it is, at the line's trailing end: "Sura 2, The Heifer", "Footnote · Sura 6", "Page 435". */
  reference?: ReactNode;
  dir?: "ltr" | "rtl" | undefined;
  lang?: string | undefined;
  children: ReactNode;
}) {
  const kind = useContext(KindContext);
  return (
    // Positioned only with a link of its own: positioned, it would stand over the card's link.
    <div className={cn("result-passage flex flex-col gap-sm", href && "result-place relative")}>
      {href ? (
        <LinkElement
          href={href}
          target={external ? "_blank" : undefined}
          rel={external ? "noreferrer" : undefined}
          aria-label={label}
          className="result-place-link"
        />
      ) : null}
      <Text
        as="div"
        font={FACE[kind]}
        // A verse at the weight it reads at in the reader.
        {...(kind === "verse" ? { weight: "book" as const } : {})}
        color="primary"
        className={cn("min-w-0", kind === "footnote" && dir !== "rtl" && "italic")}
        dir={dir}
        lang={lang}
      >
        {children}
      </Text>
      {reference ? (
        <Text as="div" font="caption" dir="ltr" lang="en" className="flex">
          <Text as="span" font="caption" color="secondary">
            {reference}
          </Text>
        </Text>
      ) : null}
    </div>
  );
}

/**
 * A set of results under one title, set strong in the interface face and pinned at the top of
 * what scrolls (the sheet, or the page beneath the navbar) until the next set's title pushes it
 * away, as a plain list's section header is: one title per set, never repeated over its results,
 * on a solid band of the surface it scrolls on, so the results pass beneath it. A count may follow
 * it. Where a filter already names the set, the title is `bare`: said to a screen reader, not
 * shown.
 */
export function ResultSection({
  id,
  title,
  count,
  surface = "sheet",
  bare = false,
  hidden = false,
  children,
}: {
  id?: string;
  title: string;
  count?: number | undefined;
  /** What it scrolls in: a sheet (pinned at its top) or the page (pinned beneath the navbar). */
  surface?: "sheet" | "page";
  /** The title is named by the filter that shows the set, so it is not shown again. */
  bare?: boolean;
  /** Not the set a filter shows: kept in the page, out of sight, so its links are still there. */
  hidden?: boolean;
  children: ReactNode;
}) {
  if (bare)
    return (
      <section id={id} aria-label={title} className="result-section" hidden={hidden}>
        <h2 className="sr-only">{title}</h2>
        {children}
      </section>
    );
  return (
    <section id={id} aria-label={title} className="result-section" hidden={hidden}>
      <h2 className="result-section-head" data-surface={surface}>
        <Text as="span" font="heading" color="primary">
          {title}
        </Text>
        {count !== undefined ? (
          <>
            {" "}
            <Text as="span" font="heading" color="tertiary" className="tabular-nums">
              {count}
            </Text>
          </>
        ) : null}
      </h2>
      {children}
    </section>
  );
}
