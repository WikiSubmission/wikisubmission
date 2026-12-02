"use client";

import { ArabicInline, CheckGlyph, CloseGlyph, CopyGlyph, GlyphButton, Text, VStack } from "@ws/ui";
import { useEffect, useRef, useState } from "react";
import { useNoteVerses } from "../history/history";

/*
 * What a verse offers wherever it is read, on a sura's card and in its own sheet, so the two
 * never drift apart.
 */

/** How long the glyph says what a copy did before it is the copy glyph again. */
const SAID = 1600;

/**
 * Copies the verse as the reader has it, its key first ("[2:5] These are guided by their Lord"),
 * with its subtitle, languages and footnotes as `verseCopy` sets them. The glyph says for a moment whether it worked: a check, or an x
 * in the danger ink where the browser refuses the clipboard, the verse still there to select.
 */
export function CopyVerse({
  text,
  verseKey,
}: {
  /** The verse as copied (`verseCopy`). */
  text: string;
  verseKey: string;
}) {
  const [result, setResult] = useState<"copied" | "refused" | null>(null);
  const timer = useRef(0);
  const noteVerses = useNoteVerses();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    // A verse copied is one the reader means to come back to.
    noteVerses([verseKey]);
    let copied = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      copied = false;
    }
    setResult(copied ? "copied" : "refused");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setResult(null), SAID);
  };
  const label = result === "copied" ? "Copied" : result === "refused" ? "Could not copy" : "Copy";
  return (
    <GlyphButton
      aria-label={result ? label : `Copy verse ${verseKey}`}
      title={label}
      onClick={copy}
    >
      {result === "copied" ? (
        <CheckGlyph color="accent" />
      ) : result === "refused" ? (
        <CloseGlyph color="danger" />
      ) : (
        <CopyGlyph />
      )}
    </GlyphButton>
  );
}

/**
 * A glance at a word, centered over it and read down from what it means: the gloss where the word
 * does not already show it (a word of the Arabic line; a tile carries its own), its
 * transliteration, then the root's letters and the root's first senses where it has one. How many
 * words share the root waits in the root's own sheet.
 */
export function WordGlance({
  gloss,
  transliterated,
  root,
  gist,
}: {
  gloss?: string | undefined;
  transliterated?: string | null | undefined;
  root: string | null;
  gist?: string | null | undefined;
}) {
  return (
    <VStack spacing="xs" padding="md" alignment="center" className="text-center">
      {gloss ? (
        <Text font="label" color="primary">
          {gloss}
        </Text>
      ) : null}
      {transliterated ? (
        <Text font={gloss ? "subhead" : "label"} lang="ar-Latn" className="italic">
          {transliterated}
        </Text>
      ) : null}
      {root ? (
        <Text font="subhead">
          <ArabicInline>{root}</ArabicInline>
        </Text>
      ) : null}
      {root && gist ? <Text font="subhead">{gist}</Text> : null}
    </VStack>
  );
}
