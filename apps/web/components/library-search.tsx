"use client";

import { SearchField } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * Words that narrow a Library view as they are typed, in the house search field: the address
 * follows a moment after the last key, so the list, its counts and a shared link agree. A new
 * search starts on its first page and lets the view choose its category again.
 */
export function LibrarySearch({
  path,
  filters,
  placeholder,
}: {
  path: string;
  filters: Record<string, string | undefined>;
  placeholder: string;
}) {
  const router = useRouter();
  const [words, setWords] = useState(filters.q ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // A new address (back, or a link) brings its words with it.
  useEffect(() => setWords(filters.q ?? ""), [filters.q]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const go = (q: string) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(filters))
      if (
        value &&
        !["q", "format", "after", "afterTrail", "section", "shelf", "page"].includes(key)
      )
        next.set(key, value);
    if (q) next.set("q", q);
    router.replace(next.size ? `${path}?${next}` : path, { scroll: false });
  };
  return (
    <SearchField
      aria-label={placeholder}
      placeholder={placeholder}
      value={words}
      maxLength={100}
      onChange={(next) => {
        setWords(next);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => go(next.trim()), 250);
      }}
    />
  );
}
