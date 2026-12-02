const escapeRe = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Text with the given words marked, case-insensitively, in the accent wash. For search results,
 * where the reader wants to see why a verse matched without the text changing shape.
 */
export function Highlight({ text, words }: { text: string; words: readonly string[] }) {
  const terms = words.filter(Boolean);
  if (!terms.length) return <>{text}</>;
  const re = new RegExp(`(${terms.map(escapeRe).join("|")})`, "gi");
  const parts = text.split(re);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark
            // biome-ignore lint/suspicious/noArrayIndexKey: the position in the split is the segment's identity
            key={i}
            className="rounded-control bg-accent-wash text-accent"
          >
            {part}
          </mark>
        ) : (
          part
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

/** Verse text with each footnote mark rendered as a raised asterisk, and any words highlighted. */
export function MarkedText({
  text,
  highlight = [],
  footnoteMark,
}: {
  text: string;
  highlight?: readonly string[] | undefined;
  /**
   * The character that marks where a footnote attaches, as the data stores it. The work's own
   * package owns it and the caller passes it in, so the reader names no work. Without one the
   * text is taken to carry no marks, as a verse's plain text does.
   */
  footnoteMark?: string | undefined;
}) {
  const parts = footnoteMark ? text.split(footnoteMark) : [text];
  return (
    <>
      {parts.map((part, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: the position between marks is the segment's identity
          key={`${i}-${part.slice(0, 12)}`}
        >
          <Highlight text={part} words={highlight} />
          {i < parts.length - 1 ? <sup className="text-accent">*</sup> : null}
        </span>
      ))}
    </>
  );
}
