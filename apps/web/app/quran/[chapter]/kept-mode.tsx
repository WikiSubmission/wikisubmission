"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { holdPlace } from "../../../components/reader/hold-place";
import { type ReaderState, routeOf } from "../../../lib/reader/href";
import {
  DEFAULT_MODE,
  keptChange,
  quranQuery,
  savedLayout,
  writeParams,
} from "../../../lib/reader/params";

/**
 * The mode the reader last chose (`MODE_COOKIE`), for a sura whose address names none. The proxy
 * serves such an address in that mode already, so this changes nothing as a rule. It corrects a
 * page that came from somewhere the proxy's choice did not reach (a shared cache that kept the
 * bare address, a page the router fetched before the choice changed): where the page on screen
 * differs, the address takes the mode on in place and the page reads again in it, the verse in
 * view held where it was.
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
    const url = new URL(window.location.href);
    const here = routeOf(url.pathname);
    if (here?.kind !== "chapter" || here.chapter !== chapter) return;
    // An address that names its mode is read as it stands.
    if (quranQuery(url.searchParams).mode !== undefined) return;
    const change = keptChange(savedLayout(), { mode: mode ?? DEFAULT_MODE, arabic, words });
    if (!change) return;
    writeParams(change, url.searchParams);
    holdPlace(chapter, verses);
    router.replace(`${url.pathname}${url.search.replace(/%3A/gi, ":")}${url.hash}`, {
      scroll: false,
    });
  }, [mode, arabic, words, chapter, verses, router]);
  return null;
}
