import { CHAPTER_COUNT } from "@ws/quran";
import {
  ArrowOutGlyph,
  CardTitle,
  ChipLink,
  cn,
  DocumentGlyph,
  focusRing,
  Rail,
  RecordingGlyph,
  Text,
  TextLink,
  Tooltip,
  VStack,
} from "@ws/ui";
import type { ReactNode } from "react";
import type { AiSource } from "../../lib/ai";
import { keyOf } from "../../lib/daily";
import type { CardVerse } from "../../lib/quran";
import {
  appendixHref,
  documentBlockHref,
  introductionHref,
  type ReaderState,
  verseHref,
} from "../../lib/reader/href";
import { StudyVerse } from "../study-verse";
import {
  type Block,
  blocksOf,
  issueSource,
  type Span,
  spansOf,
  verseCards,
  withoutOpenCard,
} from "./ai-markup";

/**
 * A React key per item from what it says, made unique when two say the same (a verse cited twice,
 * a repeated line) by its ordinal among equals, so a list never keys on its index.
 */
function keyed<T>(items: readonly T[], label: (t: T) => string = String): Array<[string, T]> {
  const seen = new Map<string, number>();
  return items.map((t) => {
    const l = label(t);
    const n = (seen.get(l) ?? 0) + 1;
    seen.set(l, n);
    return [n === 1 ? l : `${l} (${n})`, t];
  });
}

/** Where a source opens: a verse or a document in the reader, an excerpt at its own address. */
export function sourceHref(s: AiSource, state: ReaderState): string | undefined {
  if (s.kind === "verse") return verseHref(state, s.chapter, s.verse);
  if (s.kind === "appendix")
    return s.block === undefined
      ? appendixHref(state, s.number)
      : documentBlockHref(state, s.number, s.block);
  if (s.kind === "introduction")
    return s.block === undefined ? introductionHref(state) : documentBlockHref(state, 0, s.block);
  return s.url;
}

/** Each footnote's source by its number, from what an answer drew on. */
export const notesOf = (sources: readonly AiSource[] = []) =>
  new Map(sources.flatMap((s) => (s.footnote ? [[s.footnote, s] as const] : [])));

/**
 * A footnote as the reader sees it: its number raised after the claim, the way to its source,
 * named for a screen reader; just the number where its source cannot be opened.
 */
/** A note's source as its capsule names it: the work and its place, or the verse's footnote. */
function noteName(source: AiSource): string {
  if (source.kind === "verse" && "note" in source && source.note)
    return `Footnote to ${source.label}`;
  const detail = "detail" in source ? source.detail : undefined;
  return detail ? `${source.label}, ${detail}` : source.label;
}

function Note({
  number,
  source,
  state,
}: {
  number: number;
  source?: AiSource | undefined;
  state: ReaderState;
}) {
  const href = source ? sourceHref(source, state) : undefined;
  const away = href !== undefined && !href.startsWith("/");
  const named = source ? noteName(source) : undefined;
  const link = href ? (
    <TextLink
      href={href}
      aria-label={`Source ${number}: ${named ?? ""}`}
      className="no-underline" // tokens-allow: a footnote number is too small to carry a rule, so it stands bare
      {...(away ? { target: "_blank", rel: "noreferrer" } : {})}
    >
      {number}
    </TextLink>
  ) : (
    number
  );
  // Under the pointer, the source's name in a capsule beside the number, so a reader sees what a
  // note rests on without leaving the sentence.
  return (
    <sup className="ai-note">
      {named ? (
        <Tooltip label={named} inline>
          {link}
        </Tooltip>
      ) : (
        link
      )}
    </sup>
  );
}

/** An issue named by its month: the way to the issue the answer cites, as a work's name is. */
function Issue({
  label,
  source,
  state,
}: {
  label: string;
  source?: AiSource | undefined;
  state: ReaderState;
}) {
  const href = source ? sourceHref(source, state) : undefined;
  if (!href) return label;
  return (
    <TextLink href={href} target="_blank" rel="noreferrer">
      {label}
    </TextLink>
  );
}

/**
 * A line's runs as the reader sees them, every verse and appendix it names a link into the
 * reader, a Library work it names a link to the work, opened in a new tab as the sources'
 * excerpts are, an issue it names by its month the way to that issue among its notes' sources,
 * and each footnote its source's number (`notes`). A work's prose in the Library
 * sets its paragraphs with it too.
 */
export function inline(
  spans: Span[],
  state: ReaderState,
  notes: ReadonlyMap<number, AiSource> = new Map(),
): ReactNode[] {
  return spans.map((s) =>
    s.kind === "text" ? (
      s.text
    ) : s.kind === "verse" ? (
      <TextLink key={s.at} href={verseHref(state, s.chapter, s.verse)}>
        {s.label}
      </TextLink>
    ) : s.kind === "appendix" ? (
      <TextLink key={s.at} href={appendixHref(state, s.number)}>
        {s.label}
      </TextLink>
    ) : s.kind === "work" ? (
      <TextLink key={s.at} href={s.href} target="_blank" rel="noreferrer">
        {s.label}
      </TextLink>
    ) : s.kind === "link" ? (
      <TextLink key={s.at} href={s.href} target="_blank" rel="noreferrer">
        {s.href}
      </TextLink>
    ) : s.kind === "note" ? (
      <Note key={s.at} number={s.number} source={notes.get(s.number)} state={state} />
    ) : s.kind === "issue" ? (
      <Issue
        key={s.at}
        label={s.label}
        source={issueSource(s.date, notes.values())}
        state={state}
      />
    ) : s.kind === "strong" ? (
      <strong key={s.at}>{inline(s.spans, state, notes)}</strong>
    ) : (
      <em key={s.at}>{inline(s.spans, state, notes)}</em>
    ),
  );
}

/** A block's text, for its key. */
const blockText = (b: Block) => (b.kind === "list" ? b.items.join(" ") : b.text);

/**
 * An answer's text as the reader sees it. It comes as plain paragraphs with a little markdown:
 * bold, italics, lists, the odd heading, read by `ai-markup.ts`. Paragraphs stay paragraphs, list
 * lines become a list (numbered when they are), a heading stands in the heading role with room
 * above it, and every verse it cites becomes a link into the reader, which opens in the sheet.
 * Every AI text reads alike, a chat's answer as a topic's account, a search's overview and the
 * day's study: at the lead's size in the regular weight, as the app sets it, since the lead's own
 * medium made a whole account read as bold.
 * Every paragraph keeps plain line breaks. Pretty wrapping rebalances a paragraph's lines as words
 * are added, so words of an answer written in as it arrives (`streamed`) would jump between lines,
 * and in Safari it evens every line of a settled one, which left a wide empty edge on a phone. A
 * bold run still open is set bold as it is written, rather than showing its asterisks until it
 * closes. In a chat (`cards`), a verse the answer cites on a line of its own stands there as its
 * compact card (`StudyVerse`), the key and the translation, with the words the answer points at
 * marked; while the answer is still written, that
 * line waits until it is whole. A page built on the server hands the cards their verses (`verses`),
 * so they are sent whole; a chat's cards read their own.
 */
export function AiText({
  text,
  state,
  streamed = false,
  cards,
  sources,
  verses,
}: {
  text: string;
  state: ReaderState;
  streamed?: boolean;
  /** Draws a verse cited alone on its line as its card: a chat's answer, whole or being written. */
  cards?: "whole" | "writing" | undefined;
  /** What the answer drew on: each footnote opens its source. */
  sources?: readonly AiSource[] | undefined;
  /** The cards' verses by key, where the page read them ahead; a card without one reads its own. */
  verses?: Readonly<Record<string, CardVerse>> | undefined;
}) {
  const notes = notesOf(sources);
  const open = streamed && (text.match(/\*\*/g)?.length ?? 0) % 2 === 1;
  const ready = cards === "writing" ? withoutOpenCard(text) : text;
  const blocks = blocksOf(open ? `${ready.trimEnd()}**` : ready);
  // Wrapped plainly, each line as full as it can be: streamed, pretty wrapping would move words
  // already read between lines, and settled, Safari's evened every line of a long paragraph and
  // left a wide empty edge on a phone.
  const wrap = { className: "wrap-plain" } as const;
  // Each block takes its direction from its own first letters, so an answer in Persian, Arabic
  // or Hebrew reads from the right and starts at the right edge, its list markers and indent on
  // that side too, while one quoting a verse key or an English title stays in its own run.
  // Blocks stand a step apart (`md`): with the line's own leading about a blank line, so a long
  // answer never reads cramped. The app sets the same.
  return (
    <VStack spacing="md">
      {keyed(blocks, blockText).map(([key, block]) => {
        const shown = cards && block.kind === "paragraph" ? verseCards(block.text) : null;
        if (shown)
          return (
            <VStack key={key} spacing="sm">
              {shown.keys.map((k) => (
                <AnswerVerse
                  key={k}
                  verseKey={k}
                  phrase={shown.phrase}
                  state={state}
                  arrives={cards === "writing"}
                  held={verses?.[k]}
                />
              ))}
            </VStack>
          );
        return block.kind === "list" ? (
          <VStack
            as={block.ordered ? "ol" : "ul"}
            spacing="xs"
            key={key}
            dir="auto"
            className={block.ordered ? "list-decimal ps-md" : "list-disc ps-md"}
          >
            {keyed(block.items).map(([k, item]) => (
              <Text
                as="li"
                key={k}
                font="lead"
                weight="regular"
                color="primary"
                dir="auto"
                {...wrap}
              >
                {inline(spansOf(item), state, notes)}
              </Text>
            ))}
          </VStack>
        ) : block.kind === "heading" ? (
          <Text
            as="h2"
            color="primary"
            key={key}
            font="heading"
            dir="auto"
            className="pt-md first:pt-0"
          >
            {inline(spansOf(block.text), state, notes)}
          </Text>
        ) : (
          <Text key={key} font="lead" weight="regular" color="primary" dir="auto" {...wrap}>
            {inline(spansOf(block.text), state, notes)}
          </Text>
        );
      })}
    </VStack>
  );
}

/** A verse an answer shows whole: its compact card, whose info glyph opens the verse's sheet. */
function AnswerVerse({
  verseKey,
  phrase,
  state,
  arrives,
  held,
}: {
  verseKey: string;
  phrase?: string | undefined;
  state: ReaderState;
  arrives: boolean;
  held?: CardVerse | undefined;
}) {
  const at = keyOf(verseKey);
  return (
    <StudyVerse
      verseKey={verseKey}
      state={state}
      compact
      phrase={phrase}
      arrives={arrives}
      held={held}
      about={at ? verseHref(state, at.chapter, at.verse) : undefined}
    />
  );
}

/** A library excerpt's glyph: a recording plays, anything else is a page. */
const excerptGlyph = (from: string) =>
  from === "recording" ? (
    <RecordingGlyph color="tertiary" className="shrink-0" />
  ) : (
    <DocumentGlyph color="tertiary" className="shrink-0" />
  );

/** A row of sources of one kind, under its name. */
function SourceRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <VStack spacing="xs">
      <Text font="caption">{label}</Text>
      {children}
    </VStack>
  );
}

/**
 * What an answer drew on, one row per kind: the verses, then the documents (the introduction and
 * the appendices), as small chips into the reader in a row that scrolls sideways rather than
 * wrapping, so a long list stays one line; then library excerpts, one per line, each
 * saying where in its recording or issue it is. An excerpt with an address (a recording at its
 * minute) opens in a new tab.
 */
export function AiSources({ sources, state }: { sources: AiSource[]; state: ReaderState }) {
  const verses = sources.filter(
    (s): s is Extract<AiSource, { kind: "verse" }> =>
      s.kind === "verse" && s.chapter >= 1 && s.chapter <= CHAPTER_COUNT,
  );
  const documents = [
    ...sources.filter((s) => s.kind === "introduction"),
    ...sources.filter((s) => s.kind === "appendix"),
  ];
  const excerpts = sources.filter(
    (s): s is Extract<AiSource, { kind: "excerpt" }> => s.kind === "excerpt",
  );
  if (!verses.length && !documents.length && !excerpts.length) return null;
  return (
    <VStack>
      {verses.length ? (
        <SourceRow label="Verses">
          <Rail role="navigation" aria-label="Verses" className="gap-xs">
            {keyed(verses, (s) => s.label).map(([k, s]) => (
              <ChipLink
                key={k}
                size="small"
                href={verseHref(state, s.chapter, s.verse)}
                className="tabular-nums"
              >
                {/* A verse whose footnote the answer rests on carries the note's number, as a
                    document does, so a reader finds the one a number named. */}
                <NoteNumber source={s} />
                {s.label}
              </ChipLink>
            ))}
          </Rail>
        </SourceRow>
      ) : null}
      {documents.length ? (
        <SourceRow label="Documents">
          <Rail role="navigation" aria-label="Documents" className="gap-xs">
            {keyed(documents, (s) => s.label).map(([k, s]) =>
              // A citation that knows its block lands there, as a search result does.
              s.kind === "appendix" ? (
                <ChipLink
                  key={k}
                  size="small"
                  href={
                    s.block === undefined
                      ? appendixHref(state, s.number)
                      : documentBlockHref(state, s.number, s.block)
                  }
                >
                  <NoteNumber source={s} />
                  {s.label}
                </ChipLink>
              ) : (
                <ChipLink
                  key={k}
                  size="small"
                  href={
                    s.block === undefined
                      ? introductionHref(state)
                      : documentBlockHref(state, 0, s.block)
                  }
                >
                  <NoteNumber source={s} />
                  {s.label}
                </ChipLink>
              ),
            )}
          </Rail>
        </SourceRow>
      ) : null}
      {excerpts.length ? (
        <SourceRow label="Library">
          <VStack as="ul" spacing="xs" aria-label="Library">
            {excerpts.map((s) => (
              <li key={`${s.label} ${s.detail}`}>
                <Excerpt source={s} />
              </li>
            ))}
          </VStack>
        </SourceRow>
      ) : null}
    </VStack>
  );
}

/** A source's footnote number, where the answer marks it, so a reader finds the one a number named. */
function NoteNumber({ source }: { source: AiSource }) {
  return source.footnote ? (
    <Text as="span" font="caption" color="tertiary" className="shrink-0 tabular-nums">
      {source.footnote}
    </Text>
  ) : null;
}

/** One excerpt among the sources: its number, its glyph, its document, and where in it. */
function Excerpt({ source }: { source: Extract<AiSource, { kind: "excerpt" }> }) {
  const body = (
    <>
      <NoteNumber source={source} />
      {excerptGlyph(source.from)}
      <CardTitle font="label-sm" className="min-w-0 truncate">
        {source.label}
      </CardTitle>
      {source.detail ? (
        <Text as="span" font="label-sm" color="tertiary" className="shrink-0 tabular-nums">
          {source.detail}
        </Text>
      ) : null}
      {source.url ? <ArrowOutGlyph color="tertiary" className="shrink-0" /> : null}
    </>
  );
  return source.url ? (
    <a
      href={source.url}
      target="_blank"
      rel="noreferrer"
      className={cn("group inline-flex max-w-full items-center gap-sm rounded-control", focusRing)}
    >
      {body}
    </a>
  ) : (
    <span className="inline-flex max-w-full items-center gap-sm">{body}</span>
  );
}
