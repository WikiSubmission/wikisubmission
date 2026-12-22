"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DashboardSearch } from "../../_frame/dashboard-search";

/** Keep the current scope when searching. A menu change also applies any words still settling. */
export function useListSearch(query: string | undefined, href: (q: string) => string) {
  const router = useRouter();
  const [words, setWords] = useState(query ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancel = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    // An earlier response must not erase a later keystroke still waiting to go out.
    if (timer.current === undefined) setWords(query ?? "");
  }, [query]);
  const search = (placeholder: string) => (
    <DashboardSearch
      placeholder={placeholder}
      aria-label={placeholder}
      value={words}
      maxLength={100}
      onChange={(value) => {
        setWords(value);
        cancel();
        timer.current = setTimeout(() => {
          timer.current = undefined;
          router.replace(href(value.trim()), { scroll: false });
        }, 250);
      }}
    />
  );
  return {
    search,
    words: words.trim(),
    navigate: (url: string) => {
      cancel();
      router.push(url, { scroll: false });
    },
  };
}
