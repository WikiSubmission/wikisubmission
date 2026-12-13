import { type Color, cn, Rail, Text } from "@ws/ui";
import type { ComponentProps, ReactNode } from "react";

/*
 * A document set as the book's prose is: the introduction and the appendices, and the bylaws
 * beside them. These are the pieces the `document-*` rules in styles.css set, so an app composes
 * them and the setting stays in one place. Nothing here knows a document's data; the caller
 * hands in what each piece shows.
 */

/** How a block sits in the flow; the spacing between neighbors is read from it. */
export type DocumentShape =
  | "section"
  | "paragraph"
  | "caption"
  | "signature"
  | "heading"
  | "subheading"
  | "display"
  | "list"
  | "table"
  | "figure"
  | "divider"
  | "quote"
  | "note";

/**
 * The column a document is set in: the voice's figures, kerning, ligatures and hanging punctuation.
 * `plain` sets it in the interface's face instead, left aligned, with lining figures and none of
 * the print setting (the appendices).
 */
export function Document({
  className,
  plain = false,
  ...rest
}: ComponentProps<"div"> & { plain?: boolean }) {
  return <div className={cn("document", plain && "document-plain", className)} {...rest} />;
}

/** The document's name, as the book's title page sets a sura's: one centered line. */
export function DocumentTitle({ children }: { children: ReactNode }) {
  return (
    <Text as="h1" font="title" className="document-title">
      {children}
    </Text>
  );
}

/** One block in the flow. Its shape decides the room above it, so paragraphs run on. */
export function DocumentBlock({
  shape,
  className,
  ...rest
}: ComponentProps<"div"> & { shape: DocumentShape }) {
  return <div className={cn("document-block", className)} data-shape={shape} {...rest} />;
}

/** A section head, centered; a subheading in small caps, as the book sets a subtitle. */
export function DocumentHeading({
  level = "heading",
  as = "h2",
  plain = false,
  children,
}: {
  level?: "heading" | "subheading" | undefined;
  as?: "h2" | "h3" | "p" | undefined;
  /** In a plain document a subheading is a label in the primary ink, a step under the heading. */
  plain?: boolean | undefined;
  children: ReactNode;
}) {
  return level === "heading" ? (
    <Text as={as} font="heading" className="document-heading">
      {children}
    </Text>
  ) : plain ? (
    <Text as={as} font="label" color="primary" className="document-subheading">
      {children}
    </Text>
  ) : (
    <Text as={as} font="subhead" className="document-subheading">
      {children}
    </Text>
  );
}

/**
 * Prose, justified and hyphenated, indented when it follows another paragraph. `opens` sets the
 * first line in small caps, as a section opens; `initial` drops that letter two lines, read once
 * by a screen reader; `runIn` sets a section's number and name into the first line; `cite` is a
 * citation the paragraph closes with, beneath it on the trailing side.
 */
export function DocumentParagraph({
  opens,
  initial,
  runIn,
  cite,
  children,
}: {
  opens?: boolean | undefined;
  initial?: string | undefined;
  runIn?: ReactNode;
  cite?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Text font="reading" className="document-para" data-opens={opens || undefined}>
      {runIn ? (
        <>
          <span className="document-runin">{runIn}</span>{" "}
        </>
      ) : null}
      {initial ? (
        <>
          <span className="document-initial" aria-hidden>
            {initial}
          </span>
          <span className="sr-only">{initial}</span>
        </>
      ) : null}
      {children}
      {cite ? (
        <Text as="span" font="subhead" className="document-cite">
          {cite}
        </Text>
      ) : null}
    </Text>
  );
}

/** A table's name above it, a picture's line beneath it, or a closing note: centered, small. */
export function DocumentCaption({
  as = "p",
  color,
  children,
}: {
  as?: "p" | "figcaption" | undefined;
  color?: Color | undefined;
  children: ReactNode;
}) {
  return (
    <Text as={as} font="subhead" {...(color ? { color } : {})} className="document-caption">
      {children}
    </Text>
  );
}

/** The lines that close a piece: the author, the place, the date, set to the trailing side. */
export function DocumentSignature({ children }: { children: ReactNode }) {
  return (
    <Text color="primary" font="label" className="document-signature">
      {children}
    </Text>
  );
}

/** A line set apart and centered; `figures` sets a long constructed number in lining figures. */
export function DocumentDisplay({
  figures,
  children,
}: {
  figures?: boolean | undefined;
  children: ReactNode;
}) {
  return (
    <Text font="reading" className={cn("document-display", figures && "document-figures")}>
      {children}
    </Text>
  );
}

/** An extract: inset from both sides, its paragraphs a breath apart. */
export function DocumentQuote({ children }: { children: ReactNode }) {
  return <blockquote className="document-quote">{children}</blockquote>;
}

/** Boxed matter: set between two rules, on the page itself. */
export function DocumentNote({ children }: { children: ReactNode }) {
  return <div className="document-note">{children}</div>;
}

/** A short centered rule between passages. */
export function DocumentDivider() {
  return <hr className="document-divider" />;
}

/** Numbered items, each a `DocumentItem`. */
export function DocumentList({ children }: { children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noRedundantRoles: Safari drops a list's semantics once its markers are hidden
    <ol role="list" className="document-list">
      {children}
    </ol>
  );
}

/**
 * An item, its number hanging before it. A `value` stands at the end of a dotted leader on the
 * item's last line; a value too long for a leader belongs in the text instead.
 */
export function DocumentItem({
  marker,
  font,
  value,
  children,
}: {
  marker: ReactNode;
  /** The reading for prose items, the label for a list of entries with values. */
  font: "reading" | "label";
  value?: ReactNode;
  children: ReactNode;
}) {
  const leads = value !== undefined;
  return (
    <li className="document-item">
      <Text as="span" font={font} color="secondary" className="document-marker">
        {marker}
      </Text>
      <Text
        as="span"
        font={font}
        color="primary"
        className={cn("document-text min-w-0", !leads && "flex-1")}
      >
        {children}
      </Text>
      {leads ? (
        <>
          {/* The leader fills what the text leaves; the text keeps its own width. */}
          <span className="leader min-w-md" aria-hidden />
          <Text as="span" font={font} color="primary" className="document-value">
            {value}
          </Text>
        </>
      ) : null}
    </li>
  );
}

/** The longest cell, in characters, a table can hold and still keep its figures on one line. */
const SHORT_CELL = 14;

/**
 * Whether a table's cells wrap: they do once any cell is longer than a short one, as the apps
 * set it, so a column of long references wraps within the measure rather than running past it.
 */
export const tableWraps = (cells: readonly (readonly string[])[]) =>
  cells.some((row) => row.some((c) => c.length > SHORT_CELL));

/**
 * A table as print rules one: a rule above and below, a heavier one under the column names,
 * hairlines between rows. `figures` marks the columns of figures, which sit to the right. A
 * table of short cells keeps each figure whole and scrolls sideways when it is wider than the
 * measure; one that `wraps` (`tableWraps`) wraps every cell within it.
 */
export function DocumentTable({
  head,
  body,
  figures,
  wraps,
}: {
  head: ReactNode[][];
  body: ReactNode[][];
  figures: boolean[];
  wraps: boolean;
}) {
  const side = (k: number) => (figures[k] ? "text-end" : "text-start");
  const cellSide = (k: number) =>
    figures[k] ? (wraps ? "text-end" : "text-end whitespace-nowrap") : "text-start";
  return (
    <Rail className="block">
      <table className="document-table">
        {head.length ? (
          <thead>
            {head.map((row, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: rows have no identity beyond their place
              <tr key={i}>
                {row.map((cell, k) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: cells have no identity beyond their place
                  <Text as="th" scope="col" key={k} font="subhead" className={side(k)}>
                    {cell}
                  </Text>
                ))}
              </tr>
            ))}
          </thead>
        ) : null}
        <tbody>
          {body.map((row, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: rows have no identity beyond their place
            <tr key={i}>
              {row.map((cell, k) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: cells have no identity beyond their place
                <Text color="primary" as="td" key={k} font="label" className={cellSide(k)}>
                  {cell}
                </Text>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Rail>
  );
}

/** A total or a formula under a table, in lining figures under the column it sums. */
export function DocumentTotal({ children }: { children: ReactNode }) {
  return (
    <Text color="primary" font="label" className="document-figures text-end">
      {children}
    </Text>
  );
}
