/*
 * The old site's addresses, and where each lands here. This folder is the whole of it.
 *
 * Kept apart from the site's own routes on purpose. Nothing here links to these: they exist so
 * that links, bookmarks, shared verses and search results made for the sites that stood on
 * wikisubmission.org before this one still arrive somewhere useful. They come from the old site's
 * sitemap of October 17, 2026, its own redirects, and its reader's query grammar. When the old
 * addresses no longer matter, this folder and the two lines that read it go together.
 *
 * Two parts: this table, fixed paths `next.config.ts` answers with a 308 (through `REDIRECTS` in
 * `lib/redirects.ts`), and `quran-query.ts`, the old reader's query in the path, which the sura
 * route hands there when its segment is not a sura, and its verse as two segments, which the
 * route beneath the sura's answers. This file stays free of the reader's code,
 * since the config loads it directly.
 *
 * Its `/chat` is a page here at the same address, so it needs no line.
 *
 * Paths with no home here stay 404: `/bible` and `/blog` (planned), `/proclamation`,
 * `/quran/games`, `/practices/zakat`, `/practices/hajj`, its shared collections and games
 * (`quran-query.ts` keeps `/quran/games` from reading as a search).
 */

import type { Redirect } from "../redirects.ts";

export const OLD_SITE_REDIRECTS: Redirect[] = [
  // Its pages with a home here.
  { source: "/introduction", destination: "/quran/introduction", permanent: true },
  { source: "/appendices", destination: "/quran/appendices", permanent: true },
  { source: "/appendices/0", destination: "/quran/introduction", permanent: true },
  { source: "/appendices/:n(\\d{1,3})", destination: "/quran/appendices/:n", permanent: true },
  // Its page on the number 19; Appendix 1 is the book's own account of it.
  { source: "/miracle", destination: "/quran/appendices/1", permanent: true },
  { source: "/quran/index", destination: "/quran/topics", permanent: true },
  // Its Word Lab, every root by its letters; here each word of a verse opens its root in the
  // reader. Search engines still list it, and the path would otherwise read as a search for
  // "words".
  { source: "/quran/words", destination: "/quran", permanent: true },
  { source: "/practices/contact-prayers", destination: "/practices/prayer-times", permanent: true },
  { source: "/practices/ramadan", destination: "/practices/fasting", permanent: true },
  // Its archive search took questions more than titles ("physically", "why fast"), so a search
  // there is asked of the assistant, which reads the Library, rather than matched against titles.
  {
    source: "/archive",
    has: [{ type: "query", key: "q", value: "(?<ask>.+)" }],
    destination: "/chat?ask=:ask",
    permanent: true,
  },
  { source: "/archive", destination: "/library", permanent: true },
  { source: "/downloads", destination: "/apps", permanent: true },
  { source: "/community", destination: "/communities", permanent: true },
  { source: "/legal/privacy-policy", destination: "/legal/privacy", permanent: true },
  { source: "/legal/terms-of-use", destination: "/legal/terms", permanent: true },
  // Its account, sign-in and editing pages: the reader's bookmarks, else the dashboard.
  { source: "/me/bookmarks", destination: "/quran/bookmarks", permanent: true },
  { source: "/me/:rest*", destination: "/dashboard", permanent: true },
  { source: "/editor/:rest*", destination: "/dashboard", permanent: true },
  { source: "/admin/:rest*", destination: "/dashboard", permanent: true },
  { source: "/auth/sign-in", destination: "/signin", permanent: true },
  { source: "/auth/verify", destination: "/signin", permanent: true },
  { source: "/donate/manage", destination: "/donate", permanent: true },

  // The short paths its own redirects kept from the sites before it.
  { source: "/privacy-policy", destination: "/legal/privacy", permanent: true },
  { source: "/terms-of-service", destination: "/legal/terms", permanent: true },
  { source: "/prayer-times", destination: "/practices/prayer-times", permanent: true },
  // The book's index, then a file in the old library; the topics are its index here.
  { source: "/index", destination: "/quran/topics", permanent: true },
  { source: "/appendix/0", destination: "/quran/introduction", permanent: true },
  { source: "/appendix/:n(\\d{1,3})", destination: "/quran/appendices/:n", permanent: true },
  { source: "/dashboard/quran/search/:query", destination: "/quran/:query", permanent: true },
  { source: "/dashboard/quran/:query", destination: "/quran/:query", permanent: true },

  // Its reader's query: `/quran?q=god` searched. A query in the path (`/quran/2:255`,
  // `/quran/god`) and a verse as two segments (`/quran/2/255`) are `quran-query.ts`'s, since
  // where they land depends on whether the sura has the verse.
  {
    source: "/quran",
    has: [{ type: "query", key: "q", value: ".+" }],
    destination: "/quran/search",
    permanent: true,
  },
];
