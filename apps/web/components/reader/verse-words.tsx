"use client";

import { WordRow } from "@ws/reader";
import { createContext, type ReactNode, useCallback, useContext, useMemo } from "react";
import { useOverlay } from "../../lib/reader/overlay";
import { WordGlance } from "../reader-sheets/verse-parts";

/**
 * A word as the page sends it: its Arabic, transliteration, gloss and root, in that order, the
 * root a key into the sura's roots, sent once. A list rather than an object, since a long sura
 * sends thousands and the names would be sent with every one.
 */
export type PageWord = readonly [
  arabic: string,
  transliterated: string,
  gloss: string,
  root: string | null,
];

/** A root's first senses, for the glance. */
export type RootGlance = { gist: string | null };

const RootsContext = createContext<Record<string, RootGlance>>({});

/** The sura's roots, sent once for every word on the page rather than with each of them. */
export function RootsProvider({
  roots,
  children,
}: {
  roots: Record<string, RootGlance>;
  children: ReactNode;
}) {
  return <RootsContext.Provider value={roots}>{children}</RootsContext.Provider>;
}

/**
 * A verse word by word. A glance at a word gives its gloss, its transliteration, its root and the
 * root's first senses; choosing
 * the word opens the root's study over the page, and the word stays marked while it is open.
 * `marked` marks other words the same way: a root's sheet marks the words that use it. The glance and the choice keep their identity across renders, so a
 * sheet raised over the page draws again only the row whose word it marks.
 */
export function VerseWords({
  chapter,
  verse,
  words,
  alignment,
  layout,
  marked,
  transliteration,
}: {
  chapter: number;
  verse: number;
  words: PageWord[];
  alignment?: "leading" | "center" | undefined;
  /** "line" for the verse's Arabic as a line of words, as Verses sets it; tiles otherwise. */
  layout?: "tiles" | "line" | undefined;
  /** Words to mark, by their index in the verse. */
  marked?: readonly number[] | undefined;
  /** Each tile sets its word's transliteration, as the reader's Transliteration setting asks. */
  transliteration?: boolean | undefined;
}) {
  const roots = useContext(RootsContext);
  const row = useMemo(
    () => words.map(([arabic, transliterated, gloss]) => ({ arabic, transliterated, gloss })),
    [words],
  );
  const { stack, open } = useOverlay();
  const top = stack.at(-1);
  const w = top?.kind === "root" ? top.word : undefined;
  const selected = w && w.chapter === chapter && w.verse === verse ? w.position - 1 : null;

  const glance = useCallback(
    (i: number) => {
      const w = words[i];
      if (!w) return null;
      const [, transliterated, gloss, root] = w;
      return (
        <WordGlance
          // A tile shows its transliteration and gloss beneath the word; only the Arabic line
          // leaves them to the glance.
          gloss={layout === "line" ? gloss : undefined}
          transliterated={layout === "line" ? transliterated : undefined}
          root={root}
          gist={root ? roots[root]?.gist : undefined}
        />
      );
    },
    [words, roots, layout],
  );
  const onChoose = useCallback(
    (i: number) => {
      const root = words[i]?.[3];
      if (root) open({ kind: "root", root, word: { chapter, verse, position: i + 1 } });
    },
    [words, open, chapter, verse],
  );

  return (
    <WordRow
      aria-label={`Verse ${chapter}:${verse}, word by word`}
      words={row}
      transliteration={transliteration}
      selected={selected}
      marked={marked}
      alignment={alignment}
      layout={layout}
      glance={glance}
      onChoose={onChoose}
    />
  );
}
