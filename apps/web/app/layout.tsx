import { DockHost } from "@ws/reader";
import { site } from "@ws/site";
import { designTokens } from "@ws/tokens";
import { cn, focusRing, GlassLight, GlyphSprite, INPUT_SCRIPT, Text } from "@ws/ui";
import icon192 from "@ws/ui/assets/favicon/android-chrome-192x192.png";
import faviconIco from "@ws/ui/assets/favicon/favicon.ico";
import favicon16 from "@ws/ui/assets/favicon/favicon-16x16.png";
import favicon32 from "@ws/ui/assets/favicon/favicon-32x32.png";
import favicon48 from "@ws/ui/assets/favicon/favicon-48x48.png";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import type { ReactNode } from "react";
import { BookmarksProvider } from "../components/bookmarks/bookmarks";
import { Footer } from "../components/footer";
import { HistoryProvider } from "../components/history/history";
import { Links } from "../components/links";
import { MusicProvider } from "../components/music/music";
import { Navbar } from "../components/navbar";
import { NoticeStrips, NoticesProvider } from "../components/notices/notices";
import { SiteFooter } from "../components/site-footer";
import { SiteSearch } from "../components/site-search";
import { SiteVerseSheets } from "../components/site-verse-sheets";
import { aiOrigin } from "../lib/ai";
import { ViewerProvider } from "../lib/auth/viewer";
import { listedAreas } from "../lib/communities";
import { areaHref } from "../lib/communities/areas";
import { metadataBase } from "../lib/meta/base";
import { cardImage, ogLocale } from "../lib/meta/page-meta";
import { CLOSED_SCRIPT } from "../lib/notices/closed";
import { siteNotices } from "../lib/notices/server";
import { ScopesProvider } from "../lib/search/scopes-context";
import { siteScopes } from "../lib/search/scopes-server";
import { THEME_SCRIPT } from "../lib/theme";
import "./globals.css";

/*
 * Amiri Quran carries the scripture's vowel, pause, and recitation marks. The font lives with
 * the app so builds need no font download. Browsers fetch it when Arabic appears on screen.
 */
const quran = localFont({
  src: "./fonts/AmiriQuran-Regular.ttf",
  weight: "400",
  style: "normal",
  variable: "--font-quran",
  display: "swap",
  preload: false,
});

/*
 * Amiri, the same family with the Persian and Urdu letters Amiri Quran lacks, for translations in
 * those languages, so they stand beside the scripture in one hand. Fetched only where they show.
 */
const persian = localFont({
  src: "./fonts/Amiri-Regular.ttf",
  weight: "400",
  style: "normal",
  variable: "--font-amiri",
  display: "swap",
  preload: false,
  // The stack's own Naskh stands in while it loads, not the Arial Next would put before it.
  adjustFontFallback: false,
  // Its script, with the spaces and points between: Latin in a Persian column (a verse's key, a
  // sura's facts) keeps the interface's face, last in the stack (`face.naskh`).
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0020-002F, U+003B-003F, U+005B-005D, U+00AB, U+00BB, U+0600-06FF, U+0750-077F, U+200B-200F, U+2010-2027, U+FB50-FDFF, U+FE70-FEFF",
    },
  ],
});

const DEFAULT_CARD = cardImage({ kind: "default" }, `${site.name}: ${site.tagline}`);

export const metadata: Metadata = {
  metadataBase: metadataBase(),
  title: { default: site.name, template: `%s | ${site.name}` },
  // What a page inherits when it says nothing of its own. Every public route calls `pageMeta`,
  // which replaces all of it; this is the floor for the rest (the dashboard, error pages).
  description: site.summary,
  alternates: { canonical: "./" },
  openGraph: {
    siteName: site.name,
    type: "website",
    locale: ogLocale(),
    images: [DEFAULT_CARD],
  },
  twitter: { card: "summary_large_image", site: site.handles.x, images: [DEFAULT_CARD] },
  // The favicon set lives in @ws/ui/assets/favicon and is imported, not copied, so the files there
  // are the only copies. The web manifest is app/manifest.ts.
  icons: {
    icon: [
      { url: faviconIco.src, sizes: "any" },
      { url: favicon16.src, sizes: "16x16", type: "image/png" },
      { url: favicon32.src, sizes: "32x32", type: "image/png" },
      // Google's results take a favicon in multiples of 48.
      { url: favicon48.src, sizes: "48x48", type: "image/png" },
      { url: icon192.src, sizes: "192x192", type: "image/png" },
    ],
    // The stable address, which iMessage and crawlers also ask for directly.
    apple: { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
  },
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  // Light is the fallback; the theme script applies the saved choice or the system appearance.
  themeColor: designTokens.color.page.light,
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // The areas are only used by the Communities menu, which can render its main links first.
  const areas = listedAreas()
    .then((rows) => rows.map((area) => ({ label: area.title, href: areaHref(area.id) })))
    .catch(() => []);
  const [scopes, notices] = await Promise.all([siteScopes(), siteNotices()]);
  return (
    <html lang="en" className={`${quran.variable} ${persian.variable}`} suppressHydrationWarning>
      <head>
        {/* The AI service is a second origin: connected ahead, a search's first ask or the chat's
            first message does not wait on its handshake. Its asks send no cookies, hence
            anonymous. A link in the head the server sends, so the browser connects as it parses. */}
        {aiOrigin ? <link rel="preconnect" href={aiOrigin} crossOrigin="anonymous" /> : null}
        <Script id="ws-theme" strategy="beforeInteractive">
          {THEME_SCRIPT}
        </Script>
        <Script id="ws-input" strategy="beforeInteractive">
          {INPUT_SCRIPT}
        </Script>
        <Script id="ws-notices" strategy="beforeInteractive">
          {CLOSED_SCRIPT}
        </Script>
      </head>
      {/* Browser extensions stamp attributes on the body before React loads (a password
          manager's mark); its own attributes never differ, so only theirs are let pass. */}
      <body className="flex min-h-dvh flex-col" suppressHydrationWarning>
        {/* Every glyph's drawing, once, which each glyph on the page refers to. */}
        <GlyphSprite />
        {/* The first thing a keyboard reaches. Hidden until focused, then a row above the navbar
            that jumps past the chrome to the page's main, which every route marks `content`. */}
        <Text
          as="a"
          href="#content"
          font="label-sm"
          className={cn("sr-only focus:not-sr-only focus:block focus:p-md", focusRing)}
        >
          Skip to content
        </Text>
        <GlassLight />
        <Links>
          <ScopesProvider scopes={scopes}>
            <ViewerProvider>
              {/* The site's notices, kept current for this reader on every page. */}
              <NoticesProvider initial={notices}>
                {/* The reader's bookmarks, read once for every page that offers one. */}
                <BookmarksProvider>
                  {/* What the reader reads and searches, counted on every page that holds some. */}
                  <HistoryProvider>
                    {/* One music player for the site, so a track plays on from page to page. */}
                    <MusicProvider>
                      {/* The site's dock and the pages under one host, so a page's steps (a
                        work's text, a topic's statements) stand above the capsule. The reader
                        keeps its own host round its own dock. */}
                      <DockHost>
                        <SiteVerseSheets
                          dock={<SiteSearch />}
                          bar={
                            <>
                              {/* A notice of high priority, above the bar, scrolling away with the page. */}
                              <NoticeStrips />
                              <Navbar areas={areas} />
                            </>
                          }
                        >
                          <div className="flex flex-1 flex-col">{children}</div>
                          <SiteFooter>
                            <Footer />
                          </SiteFooter>
                        </SiteVerseSheets>
                      </DockHost>
                    </MusicProvider>
                  </HistoryProvider>
                </BookmarksProvider>
              </NoticesProvider>
            </ViewerProvider>
          </ScopesProvider>
        </Links>
      </body>
    </html>
  );
}
