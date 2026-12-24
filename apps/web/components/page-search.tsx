"use client";

import { Button, PromptSamples, SearchGlyph, Text, VStack } from "@ws/ui";
import { openPageSearch, type PageSearch as Search } from "../lib/search/open";

/**
 * The way into a page's own search, at the trailing end of its bar: the magnifier alone on a phone,
 * so the bar's room is its breadcrumb's, and with the word on a wider screen. A press opens the
 * site's search panel on this page's search (`openPageSearch`): its prompt, its first few places
 * before anything is typed, and its own matches. The communities, the Library, Music and a topic's
 * page hold one; a list narrowed where it stands keeps a field of its own.
 */
export function PageSearch({ label, search }: { label: string; search: Search }) {
  return (
    <Button
      variant="glass"
      aria-label={label}
      title={label}
      aria-haspopup="dialog"
      className="max-md:w-hit-sm max-md:px-0"
      onClick={() => openPageSearch(search)}
    >
      <SearchGlyph aria-hidden />
      <span className="max-md:hidden">Search</span>
    </Button>
  );
}

/**
 * The same way in as a field at the head of a front page, where finding is the first thing to do: a
 * capsule of glass at a field's height, its prompt typing out what is there to find. It opens the
 * panel rather than taking words itself, so there is one search however it is reached.
 */
export function PageSearchField({
  label,
  search,
  samples,
}: {
  label: string;
  search: Search;
  /** Words that find something. */
  samples: readonly string[];
}) {
  return (
    <VStack width="status" className="w-full">
      <Button
        variant="glass"
        size="large"
        aria-label={label}
        aria-haspopup="dialog"
        className="w-full justify-start gap-sm"
        onClick={() => openPageSearch(search)}
      >
        <SearchGlyph color="secondary" aria-hidden />
        <Text as="span" color="secondary" className="min-w-0 truncate">
          <PromptSamples lead="Search" samples={samples} />
        </Text>
      </Button>
    </VStack>
  );
}
