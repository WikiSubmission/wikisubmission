"use client";

import { SearchField } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * A shelf found by name: a field that filters the shelf by a work's title or credit on Enter,
 * carrying the sort chosen, and clears it when emptied. The catalog's own search, not the AI's:
 * it finds works, where the dock's search finds words inside them.
 */
export function ShelfSearch({
  path,
  shelf,
  query,
  sort,
  narrowing = {},
}: {
  path: string;
  shelf: string;
  query: string;
  sort: string;
  narrowing?: { kind?: string | undefined; year?: number | undefined };
}) {
  const [value, setValue] = useState(query);
  // A new address (back, or a link) brings its words with it.
  useEffect(() => setValue(query), [query]);
  const router = useRouter();
  const go = (q: string) => {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    if (sort) next.set("sort", sort);
    if (narrowing.kind) next.set("kind", narrowing.kind);
    if (narrowing.year) next.set("year", String(narrowing.year));
    router.push(next.size ? `${path}?${next}` : path, { scroll: false });
  };
  return (
    <form
      className="w-full"
      onSubmit={(e) => {
        e.preventDefault();
        go(value.trim());
      }}
    >
      <SearchField
        value={value}
        onChange={(v) => {
          setValue(v);
          if (v === "" && query) go("");
        }}
        placeholder={`Find in ${shelf}`}
        aria-label={`Find a work in ${shelf} by its title or credit`}
      />
    </form>
  );
}
