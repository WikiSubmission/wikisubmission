"use client";

import { ArrowGlyph, ButtonLink, CoverLink, Text } from "@ws/ui";
import { cover } from "@ws/ui/covers";
import { type ReactNode, useEffect, useState } from "react";
import { CoverImage } from "../../../components/cover-image";
import { useHistory } from "../../../components/history/history";
import { lastVerseRead } from "../../../components/reader/verse-in-view";
import { DOCUMENTS } from "../../../content/quran";
import { finished, type Visit, verseRange } from "../../../lib/history";
import {
  CHAPTER_TILE,
  chapterTone,
  DOCUMENT_TILE,
  documentTone,
} from "../../../lib/quran/chapter-tile";
import {
  appendixHref,
  type ChapterSummary,
  introductionHref,
  plainState,
  suraHref,
  verseHref,
} from "../../../lib/reader/href";
import { useShownChapters } from "../../../lib/reader/shown-chapters";

/**
 * Where the reader is, as the app's `ContinueTile` holds it up and Apple Books holds up the book
 * being read: the latest of the Quran in their history (a sura by the verses read, a verse by its
 * key, an appendix or the introduction), on its cover (its tile where it has none), opening where
 * they left it. Until the history is known, and with none (a new reader, history paused), the
 * place the reader keeps in this browser (`lastVerseRead`), else the first sura, to begin. It
 * takes the row's height, beside the day's verse.
 */
export function ContinueTile({
  shortcut = false,
  chapters: given,
  appendices,
}: {
  shortcut?: boolean;
  chapters: ChapterSummary[];
  appendices: ReadonlyArray<{ number: number; title: string }>;
}) {
  const chapters = useShownChapters(given);
  const history = useHistory();
  const [kept, setKept] = useState<{ chapter: number; verse: number } | null>(null);
  useEffect(() => {
    setKept(lastVerseRead());
  }, []);
  const latest =
    history && !history.paused
      ? history.visits?.find((v) => v.kind !== "work" && placeOf(v, chapters, appendices))
      : undefined;
  const place = latest ? placeOf(latest, chapters, appendices) : keptPlace(kept, chapters);
  if (!place) return null;
  if (shortcut)
    return latest || kept ? (
      <ButtonLink variant="primary" href={place.href} aria-label={place.label}>
        {place.lead === "Continue" ? "Continue reading" : place.lead}
      </ButtonLink>
    ) : null;
  return (
    <CoverLink
      href={place.href}
      seed={place.seed}
      kind={place.pattern}
      tone={place.tone}
      title={place.title}
      subtitle={place.subtitle}
      shape="card"
      picture={
        place.picture ? (
          <CoverImage
            src={place.picture}
            // Half the page's column from the narrow breakpoint, which stops growing at its
            // full width; most of a phone's below.
            sizes="(min-width: 1280px) 595px, (min-width: 768px) 50vw, 83vw" // tokens-allow: a responsive image hint for the browser, not a visual value
          />
        ) : undefined
      }
      aria-label={place.label}
      foot={
        <span className="flex flex-col gap-xs">
          <Text as="span" font="caption" className="uppercase">
            {place.lead}
          </Text>
          <span className="flex items-baseline justify-between gap-sm">
            <Text as="span" font="subhead" className="tabular-nums">
              {place.line}
            </Text>
            <ArrowGlyph className="glyph-text" aria-hidden />
          </span>
          {place.far !== undefined ? (
            // How far through: a bar in the words' own color over a faint track.
            <span aria-hidden className="block h-xs overflow-hidden rounded-pill bg-current/30">
              <span
                className="block h-full rounded-pill bg-current"
                style={{ width: `${Math.round(100 * place.far)}%` }}
              />
            </span>
          ) : null}
        </span>
      }
    />
  );
}

/** What the card holds up: the thing, its cover, the words at its foot and where it opens. */
interface Place {
  href: string;
  seed: string;
  pattern: typeof CHAPTER_TILE.pattern | typeof DOCUMENT_TILE.pattern;
  tone: ReturnType<typeof chapterTone>;
  title: string;
  subtitle?: string | undefined;
  picture: ReturnType<typeof cover>;
  lead: string;
  line: ReactNode;
  /** How far through, 0 to 1, where there is a measure. */
  far?: number | undefined;
  label: string;
}

const suraCover = (chapter: ChapterSummary) => ({
  seed: `${CHAPTER_TILE.seed}-${chapter.number}`,
  pattern: CHAPTER_TILE.pattern,
  tone: chapterTone(chapter.number),
  title: chapter.title,
  subtitle: chapter.transliterated,
  picture: cover("sura", chapter.number),
});

/** A visit as the card holds it up; undefined where its sura or appendix is not known here. */
function placeOf(
  v: Visit,
  chapters: ChapterSummary[],
  appendices: ReadonlyArray<{ number: number; title: string }>,
): Place | undefined {
  switch (v.kind) {
    case "chapter": {
      const chapter = chapters.find((c) => c.number === Number(v.ref));
      if (!chapter) return undefined;
      const done = finished(v, chapter.verses);
      const reached = Number(v.reached);
      const range = verseRange(chapter.number, v.began, v.reached);
      const resume = !done && reached > 1 && reached <= chapter.verses;
      return {
        ...suraCover(chapter),
        href: resume
          ? verseHref(plainState, chapter.number, reached)
          : suraHref(plainState, chapter.number),
        lead: done ? "Read again" : "Continue",
        line: range ?? `Sura ${chapter.number}, ${chapter.verses} verses`,
        far: reached > 0 ? Math.min(1, reached / Math.max(chapter.verses, 1)) : undefined,
        label: resume
          ? `Continue Sura ${chapter.number}, ${chapter.title}, at verse ${reached}`
          : `Open Sura ${chapter.number}, ${chapter.title}`,
      };
    }
    case "verse": {
      const [c = 0, n = 0] = v.ref.split(":").map(Number);
      const chapter = chapters.find((x) => x.number === c);
      if (!chapter) return undefined;
      return {
        ...suraCover(chapter),
        href: verseHref(plainState, c, n),
        lead: "Return to",
        line: v.ref,
        label: `Return to verse ${v.ref}, in ${chapter.title}`,
      };
    }
    case "appendix": {
      const n = Number(v.ref);
      const appendix = appendices.find((a) => a.number === n);
      if (!appendix) return undefined;
      return {
        seed: DOCUMENT_TILE.seed,
        pattern: DOCUMENT_TILE.pattern,
        tone: documentTone(n),
        title: appendix.title,
        subtitle: `Appendix ${n}`,
        picture: cover(`appendix-${n}`),
        href: appendixHref(plainState, n),
        lead: finished(v) ? "Read again" : "Continue",
        line: `Appendix ${n}`,
        far: v.progress ?? undefined,
        label: `Continue Appendix ${n}, ${appendix.title}`,
      };
    }
    case "introduction":
      return {
        seed: DOCUMENT_TILE.seed,
        pattern: DOCUMENT_TILE.pattern,
        tone: documentTone(undefined),
        title: DOCUMENTS.introduction,
        subtitle: undefined,
        picture: cover("introduction"),
        href: introductionHref(plainState),
        lead: finished(v) ? "Read again" : "Continue",
        line: DOCUMENTS.introduction,
        far: v.progress ?? undefined,
        label: `Continue the ${DOCUMENTS.introduction}`,
      };
    case "work":
      return undefined;
  }
}

/** The place this browser keeps, as the card read before history: the verse last read, else Begin. */
function keptPlace(
  kept: { chapter: number; verse: number } | null,
  chapters: ChapterSummary[],
): Place | undefined {
  const chapter = chapters.find((c) => c.number === (kept?.chapter ?? 1)) ?? chapters[0];
  if (!chapter) return undefined;
  const verse = kept ? Math.min(kept.verse, chapter.verses) : 0;
  return {
    ...suraCover(chapter),
    href: kept
      ? verseHref(plainState, chapter.number, verse)
      : suraHref(plainState, chapter.number),
    lead: kept ? "Continue" : "Begin",
    line: kept
      ? `Verse ${verse} of ${chapter.verses}`
      : `Sura ${chapter.number}, ${chapter.verses} verses`,
    far: kept ? verse / Math.max(chapter.verses, 1) : undefined,
    label: kept
      ? `Continue Sura ${chapter.number}, ${chapter.title}, at verse ${verse} of ${chapter.verses}`
      : `Begin with Sura ${chapter.number}, ${chapter.title}`,
  };
}
