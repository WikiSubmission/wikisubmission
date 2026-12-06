"use client";

import { Button, ChipLink, HStack, SearchGlyph, SparkleGlyph, Text, VStack } from "@ws/ui";
import { ASK_ACTION } from "../content/assistant";
import { EXAMPLES } from "../content/search";
import { aiConfigured } from "../lib/ai";
import { type ReaderState, searchHref } from "../lib/reader/href";
import { useOverlay } from "../lib/reader/overlay";

/**
 * A search that found nothing, as a state rather than a line: the query, how matching works in
 * one sentence, and the ways on. Asking the chat comes first, since a question that no verse
 * words exactly is still one the chat can answer, and it rises over the results as every sheet
 * does, when the site has an AI service to answer. Then a query of several words can be tried a
 * word at a time; one word gets the example searches instead.
 */
export function NoMatches({ query, state }: { query: string; state: ReaderState }) {
  const { open } = useOverlay();
  const words = [
    ...new Set(
      query
        .trim()
        .split(/\s+/)
        .filter((w) => w.length > 1),
    ),
  ];
  const tries = words.length > 1 ? words : EXAMPLES;
  return (
    <VStack alignment="center" spacing="lg" className="py-section-md text-center">
      <VStack alignment="center">
        <Text as="span" font="title" color="tertiary" aria-hidden className="flex">
          <SearchGlyph className="glyph-text" />
        </Text>
        <Text as="h2" font="heading">
          No matches for “{query}”
        </Text>
        <Text width="status">
          Every word has to appear in one verse, subtitle or footnote. Fewer words or another
          spelling may find it.
        </Text>
      </VStack>
      {aiConfigured ? (
        <HStack wrap className="justify-center">
          <Button variant="primary" onClick={() => open({ kind: "chat" }, query)}>
            <SparkleGlyph />
            {ASK_ACTION}
          </Button>
        </HStack>
      ) : null}
      <VStack alignment="center">
        <Text color="primary" as="h3" font="label">
          {words.length > 1 ? "One word at a time" : "Or try"}
        </Text>
        <fieldset aria-label="Searches to try" className="flex flex-wrap justify-center gap-xs">
          {tries.map((t) => (
            <ChipLink key={t} href={searchHref(state, t)}>
              {t}
            </ChipLink>
          ))}
        </fieldset>
      </VStack>
    </VStack>
  );
}
