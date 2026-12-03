"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { holdPlace } from "../../../components/reader/hold-place";
import { type ReaderState, routeOf } from "../../../lib/reader/href";
import { DEFAULT_MODE, savedLayout, writeParams } from "../../../lib/reader/params";

/**
 * The mode the reader last chose (`MODE_COOKIE`), for a sura whose address names none. The page
 * is rendered once for everyone in the default mode and kept, so the choice is read here, once
 * the page is in: where it differs, the address takes it on in place and the page reads again in
 * it, the verse in view held where it was. A reader who kept the default never sees a change.
 */
export function KeptMode({
  state,
  chapter,
  verses,
}: {
  state: ReaderState;
  chapter: number;
  verses: number;
}) {
  const router = useRouter();
  const { mode, arabic, words } = state;
  useEffect(() => {
    if (mode) return;
    const kept = savedLayout();
    if (!kept) return;
    // A kept choice of the old Words mode is Verses with its words on, which shows only with the
    // Arabic.
    const change =
      kept.mode !== DEFAULT_MODE
        ? { mode: kept.mode }
        : kept.words && arabic && !words
          ? { words: true }
          : null;
    if (!change) return;
    const url = new URL(window.location.href);
    const here = routeOf(url.pathname);
    if (here?.kind !== "chapter" || here.chapter !== chapter) return;
    writeParams(change, url.searchParams);
    holdPlace(chapter, verses);
    router.replace(`${url.pathname}${url.search.replace(/%3A/gi, ":")}${url.hash}`, {
      scroll: false,
    });
  }, [mode, arabic, words, chapter, verses, router]);
  return null;
}
