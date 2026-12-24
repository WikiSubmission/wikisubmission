import { site } from "@ws/site";
import {
  BookGlyph,
  BookmarkGlyph,
  ButtonLink,
  DocumentGlyph,
  GlyphLink,
  HStack,
  ListGlyph,
  NavLink,
  Rail,
  VStack,
} from "@ws/ui";
import type { ReactNode } from "react";
import { BOOKMARKS } from "../content/bookmarks";
import { DAILY } from "../content/daily";
import { BOOK_SHORT } from "../content/quran";
import { aiConfigured } from "../lib/ai";
import {
  appendicesHref,
  bookmarksHref,
  type ChapterSummary,
  chaptersHref,
  DOCUMENTS,
  plainState,
  topicsHref,
  withView,
} from "../lib/reader/href";
import { AskPrompt } from "./ask-prompt";
import { DocumentShelf, type DocumentSummary } from "./book-shelves";
import { LanguagesButton } from "./reader/languages-button";
import { RandomVerseButton } from "./reader/random-verse";
import { ContinueReading, ReadingHistory } from "./reader/reading-links";
import { ShownSuraShelf } from "./reader/shown-sura-shelf";
import { SuraOrderButton } from "./reader/sura-order";
import { ShelfChoice } from "./shelf-choice";

export interface BookContents {
  chapters: (ChapterSummary & { revelationOrder?: number | null })[];
  documents: DocumentSummary[];
}

function ListLink({ href, label }: { href: string; label: string }) {
  return (
    <GlyphLink href={withView(href, "list")} variant="glass" aria-label={label} data-find="">
      <ListGlyph aria-hidden />
    </GlyphLink>
  );
}

/** The Quran page keeps the directory links beside the shelf they open. */
export function BookShelves({
  chapters,
  documents,
  heading,
  front = false,
}: BookContents & { heading: ReactNode; front?: boolean }) {
  return (
    <VStack spacing="lg">
      <VStack spacing="sm">
        <HStack wrap className="justify-between">
          <div className="min-w-min flex-1">{heading}</div>
          <LanguagesButton />
        </HStack>
        <ContinueReading />
        <ShelfChoice
          label={BOOK_SHORT}
          shelves={[
            {
              id: "chapters",
              label: "Chapters",
              icon: <BookGlyph />,
              row: <ShownSuraShelf chapters={chapters} />,
              control: (
                <HStack spacing="xs">
                  <SuraOrderButton />
                  {front ? (
                    <ListLink href={chaptersHref(plainState)} label="Suras as a list" />
                  ) : null}
                </HStack>
              ),
            },
            {
              id: "appendices",
              label: DOCUMENTS.appendices,
              icon: <DocumentGlyph />,
              row: <DocumentShelf documents={documents} />,
              control: front ? (
                <ListLink href={appendicesHref(plainState)} label="Appendices as a list" />
              ) : null,
            },
          ]}
        />
        <Rail className="-m-xs gap-sm p-xs" aria-label="Ways in">
          <ButtonLink size="small" href={bookmarksHref(plainState)}>
            <BookmarkGlyph aria-hidden />
            {BOOKMARKS}
          </ButtonLink>
          <RandomVerseButton
            title={DOCUMENTS.random}
            chapters={chapters.map(({ number, verses }) => ({ number, verses }))}
          />
          <ReadingHistory />
          {front ? (
            <>
              <NavLink href={site.daily} className="shrink-0">
                {DAILY.title}
              </NavLink>
              <NavLink href={topicsHref(plainState)} className="shrink-0">
                Topics
              </NavLink>
            </>
          ) : null}
        </Rail>
      </VStack>
      {aiConfigured ? (
        <VStack width="reading">
          <AskPrompt />
        </VStack>
      ) : null}
    </VStack>
  );
}
