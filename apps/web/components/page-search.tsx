"use client";

import { Button, SearchGlyph } from "@ws/ui";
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
