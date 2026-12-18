import { ArrowOutGlyph, cn, focusRing, Text, UI_COPY } from "@ws/ui";
import { type CSSProperties, Fragment, type ReactNode } from "react";
import { chapterOf } from "./book.ts";
import { GlossScope, GlossText } from "./gloss.tsx";
import { MarkedText } from "./marked.tsx";
import { NoteText } from "./note.tsx";

export interface Footnote {
  id: string | number;
  text: ReactNode;
}

export { Highlight, Marked, MarkedText } from "./marked.tsx";

interface VerseProps {
  /** Chapter and verse, such as "1:1". */
  verseKey: string;
  /** What sits in the margin: the verse number in a sura, or the whole key out of context. */
  number: number | string;
  /** "key" widens the margin for a whole key such as "114:6". */
  margin?: "number" | "key" | undefined;
  /** The translation, with footnote marks where footnotes attach. */
  text: string;
  arabic?: string | undefined;
  /**
   * The Arabic as a line of words to glance at, a WordRow with `layout="line"`, set where the
   * Arabic would be in its place when `showArabic` is on.
   */
  arabicWords?: ReactNode | undefined;
  /** A subtitle that begins at this verse, centered above it. */
  subtitle?: ReactNode | undefined;
  /** Footnotes attached to this verse. */
  footnotes?: Footnote[] | undefined;
  /** Show the Arabic beneath the translation. */
  showArabic?: boolean | undefined;
  /** The verse in Latin letters, as a reading aid to the Arabic. */
  transliteration?: string | undefined;
  /** Show the transliteration beneath the Arabic. */
  showTransliteration?: boolean | undefined;
  /** The verse text in appended translations, shown after the primary in order. */
  alternates?: Array<{ id: string; text: string; dir: "ltr" | "rtl"; lang: string }> | undefined;
  /** Words to mark in the translation and footnotes, for search results. */
  highlight?: readonly string[] | undefined;
  /** One phrase of the translation to mark, where an answer points at part of the verse. */
  phrase?: string | undefined;
  /**
   * The character in `text` where a footnote attaches, from the package that stores the verses.
   * Leave it out for text with no marks.
   */
  footnoteMark?: string | undefined;
  /** A caption beneath the verse, such as the sura it is from when shown out of context. */
  meta?: ReactNode | undefined;
  /** The verse a link landed on, washed for a moment. Only one at a time. */
  live?: boolean | undefined;
  /**
   * False where the verse is quoted rather than read in place, as in a sheet over the sura: it
   * then leaves its key as an id to the verse on the page.
   */
  anchor?: boolean | undefined;
  /** Where the number in the margin links, on the plain surface. A card's links are its actions. */
  href?: string | undefined;
  /**
   * On a card that shows the verse out of its sura: where it stands in the sura. The key becomes a
   * link there, opened in a new tab so what quotes the verse stays, with an arrow after it while
   * the card is hovered. Leave it out where the sura is already around the card.
   */
  contextHref?: string | undefined;
  /**
   * "card" is the reference register: the verse on a soft shape of the inset tone, its full key on
   * a row of its own; "plain" sits on the page with its number in the margin.
   */
  surface?: "plain" | "card" | undefined;
  /** On a card, what the verse offers, as GlyphButtons at the end of its key's row. */
  actions?: ReactNode | undefined;
  /** The verse word by word, a WordRow, set above the translation. */
  words?: ReactNode | undefined;
  /** Number of word tiles on a card, used to reserve a close offscreen height before it is drawn. */
  wordCount?: number | undefined;
  className?: string | undefined;
}

/** A paragraph of a footnote that opens a note of its own on a verse's key ("2:3 When God..."). */
const OPENS = /^(\d{1,3}:\d{1,3})\b/;

/**
 * A footnote's words, as the app sets them: the mark and the key it belongs to in the accent
 * ("*2:4"), and again before each further note it holds, on its own key; the rest with what it
 * refers to as links (`NoteText`), a verse named by its number alone in the note's own sura. Its
 * line breaks stand, so whatever holds it keeps them (`whitespace-pre-line`): a long note's
 * paragraphs, Sura 1's numbered proofs.
 */
function NoteBody({
  verseKey,
  text,
  highlight,
}: {
  verseKey: string;
  text: ReactNode;
  highlight?: readonly string[] | undefined;
}) {
  const lead = (key: string) => <span className="text-accent">*{key}</span>;
  if (typeof text !== "string")
    return (
      <>
        {lead(verseKey)} {text}
      </>
    );
  const chapter = chapterOf(verseKey);
  return (
    <>
      {text.split("\n").map((line, i) => {
        const own = i === 0 ? verseKey : OPENS.exec(line)?.[1];
        const body = i === 0 ? ` ${line}` : own ? line.slice(own.length) : line;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: a paragraph is its place in the note
          <Fragment key={i}>
            {i > 0 ? "\n" : null}
            {own ? lead(own) : null}
            <NoteText text={body} chapter={chapter} highlight={highlight} />
          </Fragment>
        );
      })}
    </>
  );
}

/**
 * The signature object, in the book order the apps share: a centered subtitle in the accent when
 * a section begins, the verse number in the margin beside the translation with its footnote
 * marks, other translations and then the Arabic beneath, then the footnotes in italic as one run of text led by the asterisk
 * and key. Landed on from a link (`live`), it is washed for a moment and let go
 * (`.verse-landed`), plain or on a card. Plain, it sits on the page. On a card, the subtitle sits
 * above a soft borderless shape and the footnotes beneath it, on the page in line with its text;
 * the verse's full key heads it on a row with its actions, which are the card's only controls (an
 * info glyph among them opens the verse's sheet), but for the key itself where the verse stands
 * out of its sura (`contextHref`). The rest of the card is text, to read and to select.
 */
export function Verse({
  verseKey,
  number,
  text,
  arabic,
  arabicWords,
  subtitle,
  footnotes,
  showArabic = true,
  transliteration,
  showTransliteration = false,
  alternates,
  highlight,
  phrase,
  footnoteMark,
  meta,
  margin = "number",
  live,
  anchor = true,
  href,
  contextHref,
  surface = "plain",
  actions,
  words,
  wordCount,
  className,
}: VerseProps) {
  // A verse with its words marks the gloss of the word glanced at in its English (`GlossScope`).
  const glossed = Boolean(words || (showArabic && arabicWords));
  const translated = glossed ? (
    <GlossText text={text} highlight={highlight} footnoteMark={footnoteMark} />
  ) : (
    <MarkedText text={text} highlight={highlight} phrase={phrase} footnoteMark={footnoteMark} />
  );
  const scoped = (node: ReactNode) => (glossed ? <GlossScope>{node}</GlossScope> : node);
  const card = surface === "card";
  // The ink is the number's wrapper's, so a link can take the accent on hover.
  const num = (
    <span
      className={cn(
        "text-subhead block text-end tabular-nums",
        margin === "key" ? "key-column" : "w-icon-lg",
      )}
    >
      {number}
    </span>
  );
  const heading = subtitle ? (
    <Text
      as="h3"
      font="subhead"
      color="accent"
      className={cn("col-span-2 text-center", card && "pt-md")}
    >
      {subtitle}
    </Text>
  ) : null;
  const content = (
    <>
      {href ? (
        <a
          href={href}
          className={cn(
            "col-start-1 self-baseline rounded-control text-ink-2 hover:text-accent",
            focusRing,
          )}
          aria-label={UI_COPY.verse(verseKey)}
        >
          {num}
        </a>
      ) : (
        <span className="col-start-1 self-baseline text-ink-2">{num}</span>
      )}
      {words ? <div className="col-start-2 min-w-0">{words}</div> : null}
      {/* Baseline too, so the number in the margin sits on the first line rather than above it. */}
      {/* No `pretty` wrap: WebKit balances the whole paragraph with it and ends every line short. */}
      <Text
        font="verse"
        weight="book"
        className={cn("col-start-2 min-w-0", !words && "self-baseline")}
      >
        {translated}
      </Text>
      {alternates?.map((a) => (
        <Text
          key={a.id}
          font="verse"
          weight="book"
          color="secondary"
          className="col-start-2 min-w-0"
          dir={a.dir}
          lang={a.lang}
        >
          {a.text}
        </Text>
      ))}
      {showArabic && arabicWords ? (
        <div className="col-start-2 min-w-0">{arabicWords}</div>
      ) : showArabic && arabic ? (
        <Text font="arabic" className="verse-arabic col-start-2 min-w-0">
          {arabic}
        </Text>
      ) : null}
      {showTransliteration && transliteration ? (
        <Text font="verse" color="secondary" className="verse-translit col-start-2 min-w-0">
          {transliteration}
        </Text>
      ) : null}
      {footnotes?.length
        ? footnotes.map((note) => (
            <Text
              key={note.id}
              font="caption"
              color="secondary"
              className="col-start-2 min-w-0 whitespace-pre-line italic"
            >
              <NoteBody verseKey={verseKey} text={note.text} highlight={highlight} />
            </Text>
          ))
        : null}
      {meta ? (
        <Text font="caption" className="col-start-2 min-w-0">
          {meta}
        </Text>
      ) : null}
    </>
  );
  if (card) {
    const body = (
      <>
        {words ? <div className="min-w-0">{words}</div> : null}
        <Text font="verse" weight="book" className="min-w-0">
          {translated}
        </Text>
        {alternates?.map((a) => (
          <Text key={a.id} font="verse" weight="book" color="secondary" dir={a.dir} lang={a.lang}>
            {a.text}
          </Text>
        ))}
        {showArabic && arabicWords ? (
          <div className="min-w-0">{arabicWords}</div>
        ) : showArabic && arabic ? (
          <Text font="arabic" className="verse-arabic">
            {arabic}
          </Text>
        ) : null}
        {/* Not tagged ar-Latn: Safari sets the system face by language, and the tag drew this
            line in its Arabic face rather than the light Latin one. */}
        {showTransliteration && transliteration ? (
          <Text font="verse" color="secondary" className="verse-translit">
            {transliteration}
          </Text>
        ) : null}
        {meta ? <Text font="caption">{meta}</Text> : null}
      </>
    );
    // The footnotes stand under the card, on the page, in line with its key, as the app sets
    // them: the card holds the verse, and a note is the book's commentary beneath it, a step under
    // the card so it reads as its verse's and the verse ends where the note does.
    const notes = footnotes?.length ? (
      <div className="flex flex-col gap-sm px-md">
        {footnotes.map((note) => (
          <Text
            key={note.id}
            font="caption"
            color="secondary"
            className="whitespace-pre-line italic"
          >
            <NoteBody verseKey={verseKey} text={note.text} highlight={highlight} />
          </Text>
        ))}
      </div>
    ) : null;
    return scoped(
      <article
        id={anchor ? verseKey : undefined}
        className={cn(anchor && "verse-anchor", "flex flex-col gap-sm", className)}
        aria-current={live ? "true" : undefined}
      >
        {heading}
        <div className="flex flex-col gap-sm">
          <div
            className="verse-card swell-within flex flex-col gap-sm"
            data-words={wordCount ? "" : undefined}
            style={
              wordCount
                ? ({
                    "--word-card-narrow-size": `${Math.ceil(8 + wordCount * 2.8)}rem`,
                    "--word-card-wide-size": `${Math.ceil(8 + wordCount * 1.6)}rem`,
                  } as CSSProperties)
                : undefined
            }
          >
            {/* The glass on a layer of its own, so it swells and lights and the words hold still. */}
            <span
              aria-hidden
              className={cn(
                "verse-glass swell-glass card-surface card-flat",
                live && "verse-landed",
              )}
            />
            <div className="verse-card-head" dir="ltr">
              {contextHref ? (
                <a
                  href={contextHref}
                  target="_blank"
                  rel="noopener"
                  className={cn(
                    "verse-card-key text-subhead rounded-control text-ink-2 tabular-nums hover:text-accent",
                    focusRing,
                  )}
                  aria-label={UI_COPY.verseInSura(verseKey)}
                  title={UI_COPY.openInNewTab}
                >
                  {verseKey}
                  <ArrowOutGlyph aria-hidden />
                </a>
              ) : (
                <span className="text-subhead text-ink-2 tabular-nums">{verseKey}</span>
              )}
              {actions ? <div className="verse-card-actions">{actions}</div> : null}
            </div>
            {body}
          </div>
          {notes}
        </div>
      </article>,
    );
  }
  return scoped(
    <article
      id={anchor ? verseKey : undefined}
      className={cn(
        anchor && "verse-anchor",
        "grid grid-cols-[auto_1fr] gap-x-sm gap-y-sm border-s border-transparent py-md ps-md",
        live && "verse-landed",
        className,
      )}
      aria-current={live ? "true" : undefined}
    >
      {heading}
      {content}
    </article>,
  );
}
