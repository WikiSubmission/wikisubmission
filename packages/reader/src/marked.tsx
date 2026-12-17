import { phraseSpan } from "./phrase.ts";
import { foldedSpans } from "./search-fold.ts";

const escapeRe = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Text with the given words marked in the accent wash, found as search finds them (`foldForSearch`):
 * whatever their case, curly or straight quotes, a Turkish İ or ı. For search results, where the
 * reader wants to see why a verse matched without the text changing shape.
 */
export function Highlight({ text, words }: { text: string; words: readonly string[] }) {
  return <Washed text={text} spans={foldedSpans(text, words)} />;
}

/** Text with these spans of it in the accent wash. */
function Washed({ text, spans }: { text: string; spans: ReadonlyArray<[number, number]> }) {
  if (!spans.length) return <>{text}</>;
  const parts: Array<{ text: string; marked: boolean }> = [];
  let at = 0;
  for (const [start, end] of spans) {
    if (start > at) parts.push({ text: text.slice(at, start), marked: false });
    parts.push({ text: text.slice(start, end), marked: true });
    at = end;
  }
  if (at < text.length) parts.push({ text: text.slice(at), marked: false });
  return (
    <>
      {parts.map((part, i) =>
        part.marked ? (
          <mark
            // biome-ignore lint/suspicious/noArrayIndexKey: the position in the text is the segment's identity
            key={i}
            className="rounded-control bg-accent-wash text-accent"
          >
            {part.text}
          </mark>
        ) : (
          part.text
        ),
      )}
    </>
  );
}

/**
 * Text whose matched words the search already marked between `open` and `close`, as the database
 * sets them, so a word matched by its stem ("prayers" for "prayer") is marked as Highlight marks a
 * word found as typed.
 */
export function Marked({ text, open, close }: { text: string; open: string; close: string }) {
  const parts = text.split(new RegExp(`${escapeRe(open)}|${escapeRe(close)}`));
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: the position in the split is the segment's identity
          <mark key={i} className="rounded-control bg-accent-wash text-accent">
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

/** The share of a span that falls within the part of the text from `at`, as the part counts it. */
function within(
  span: [number, number] | null,
  at: number,
  length: number,
): Array<[number, number]> {
  if (!span) return [];
  const start = Math.max(0, span[0] - at);
  const end = Math.min(length, span[1] - at);
  return start < end ? [[start, end]] : [];
}

/**
 * Verse text with each footnote mark rendered as a raised asterisk, and any words highlighted: each
 * of `highlight` wherever it stands, or one `phrase` where it first does (`phraseSpan`).
 */
export function MarkedText({
  text,
  highlight = [],
  phrase,
  footnoteMark,
}: {
  text: string;
  highlight?: readonly string[] | undefined;
  /** A phrase of the text to mark in place of `highlight`; a phrase it does not hold marks nothing. */
  phrase?: string | undefined;
  /**
   * The character that marks where a footnote attaches, as the data stores it. The work's own
   * package owns it and the caller passes it in, so the reader names no work. Without one the
   * text is taken to carry no marks, as a verse's plain text does.
   */
  footnoteMark?: string | undefined;
}) {
  const span = phrase ? phraseSpan(text, phrase) : null;
  let at = 0;
  const parts = (footnoteMark ? text.split(footnoteMark) : [text]).map((part) => {
    const start = at;
    at += part.length + (footnoteMark?.length ?? 0);
    return { part, start };
  });
  return (
    <>
      {parts.map(({ part, start }, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: the position between marks is the segment's identity
          key={`${i}-${part.slice(0, 12)}`}
        >
          {phrase ? (
            <Washed text={part} spans={within(span, start, part.length)} />
          ) : (
            <Highlight text={part} words={highlight} />
          )}
          {i < parts.length - 1 ? <sup className="text-accent">*</sup> : null}
        </span>
      ))}
    </>
  );
}
