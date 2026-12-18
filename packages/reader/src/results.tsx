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
 * What a result is, which decides its glyph and the face of its words: a verse in the reader's own
 * face, a footnote slanted as the reader slants one, and everything else as plain text. The card
 * around them is one card for every kind.
 */
export type ResultKind =
  "verse" | "subtitle" | "footnote" | "document" | "recording" | "issue" | "book" | "post";

const KindContext = createContext<ResultKind>("verse");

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
 * One search result, a card of glass read top down, the same for every kind: what it is (a verse's
 * key, a document's title, a recording's name) after the glyph of its kind, and on the same line
 * in the second ink where it belongs or who wrote it (its sura, "Footnote", a book's author, an
 * article's blog); then what it found, one passage or several from the same source parted by
 * hairlines. With `href` the whole card opens its first place, a chevron at the head's trailing
 * end saying so (an arrow out for another site), as the app's cards do; a later place opens with a
 * press on its own words (`ResultExcerpt`'s `href`).
 */
export function ResultItem({
  kind = "verse",
  head,
  detail,
  glyph,
  actions,
  href,
  external = false,
  label,
  children,
}: {
  kind?: ResultKind;
  /** What it is: "2:255", "Appendix 17, Death", "Audio #41". It wraps; it is never cut short. */
  head: ReactNode;
  /** Beside the head: a verse's sura, a book's author, an article's blog. */
  detail?: ReactNode;
  /** Before the head, a gap apart, centered on its first line; the kind's own by default. */
  glyph?: ReactNode;
  /** At the head's trailing end: a verse's check while verses are chosen, else its menu. */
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
        <div className="flex items-start gap-xs">
          <Text
            as="h3"
            font="label"
            weight="semibold"
            color="primary"
            className="flex min-w-0 flex-1 items-start gap-xs"
          >
            {/* A line of the head's own height, empty but for a zero-width space, so the glyph
              centers on the first line however many the head wraps to. */}
            <span aria-hidden className="flex shrink-0 items-center text-ink-3">
              {"\u200b"}
              {glyph ?? GLYPH[kind]}
            </span>
            <span className="min-w-0 tabular-nums">
              {head}
              {detail ? (
                <>
                  {" "}
                  <Text as="span" font="subhead" color="secondary" className="ms-xs">
                    {detail}
                  </Text>
                </>
              ) : null}
            </span>
          </Text>
          {actions ? <div className="-my-xs flex shrink-0 items-center">{actions}</div> : null}
          {mark}
        </div>
        <div className="result-passages flex max-w-narrow flex-col">{children}</div>
      </article>
    </KindContext.Provider>
  );
}

/**
 * A passage a result found: its words, with what matched marked, in the first ink, then its
 * place in the source beneath where it has one (a page), in the caption role and the second ink. The card's own link opens its
 * first place; a later place with an `href` of its own opens with a press on its words, as the
 * app's do. A recording's transcript is italic, as words spoken rather than written. The line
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
  /** Its place in the source, where the head does not say it: "Page 435". */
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
        font={kind === "verse" ? "verse" : "body"}
        // A verse at the weight it reads at in the reader.
        {...(kind === "verse" ? { weight: "book" as const } : {})}
        color="primary"
        // A scan's run of marks with no space in it (a rule of asterisks) breaks at the card's edge.
        className={cn("min-w-0 break-words", kind === "recording" && dir !== "rtl" && "italic")}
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
