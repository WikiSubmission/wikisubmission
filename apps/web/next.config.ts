import { existsSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";
import { PRIVATE_PAGES, reportOnlyPolicy } from "./lib/browser-policy.ts";
import { REDIRECTS } from "./lib/redirects.ts";

// The one `.env` at the repository root feeds development. Anything the host already set, as the
// image's build arguments are, wins; the file only fills what is missing.
const rootEnv = join(import.meta.dirname, "../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

/**
 * Every response says what a browser may do with it: never framed, never sniffed, HTTPS kept
 * once seen, referrers trimmed, and the device features the site does not use turned off.
 * Scripts come from the site alone, and no element carries one in an attribute (onclick and its
 * kind), which React never writes. Inline scripts stay allowed: the theme script, the notices and
 * Next's own payload are inline, and a nonce for them would render every page per request.
 * WebAssembly may be compiled, which the Quran's editions are set with on the dashboard and which
 * runs no script from a string; it is allowed on every page because a page reached without a load
 * keeps the policy of the one first opened. Development adds eval, which fast refresh needs.
 *
 * A second policy goes out report-only (`lib/browser-policy.ts`): what a page may load of every
 * other kind, refused nowhere yet and reported where it would be.
 */
const SCRIPTS = `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}; script-src-attr 'none'`;
const HEADERS = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The site's own pages may ask for the location (Practices' Use my location and its following);
  // nothing framed in may. The rest stay off: nothing here uses them.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=()" },
  {
    key: "Content-Security-Policy",
    value: `frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'; ${SCRIPTS}`,
  },
  { key: "Content-Security-Policy-Report-Only", value: reportOnly(true) },
];

/** The report-only policy, reporting to Sentry or, for a private page, nowhere. */
function reportOnly(reports: boolean) {
  return reportOnlyPolicy({
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    aiUrl: process.env.NEXT_PUBLIC_AI_URL ?? "",
    sentryDsn: process.env.NEXT_PUBLIC_SENTRY_DSN ?? "",
    scripts: SCRIPTS,
    development: process.env.NODE_ENV !== "production",
    reports,
  });
}

const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // Every image the site optimizes is imported at build time and served from the build's media,
  // so the optimizer takes nothing else: a route that answers with a file someone uploaded can
  // never reach its decoders (GHSA-7qx7-33qx-rqx2, an SVG passed despite SVG being off).
  images: { localPatterns: [{ pathname: "/_next/static/media/**", search: "" }] },
  transpilePackages: [
    "@ws/ui",
    "@ws/reader",
    "@ws/tokens",
    "@ws/db",
    "@ws/site",
    "@ws/quran",
    "@ws/practices",
  ],
  // geo-tz reads its time zone boundaries from disk, so it stays a package the server requires.
  serverExternalPackages: ["geo-tz"],
  allowedDevOrigins: ["127.0.0.1"],
  // `next dev` writes its own AGENTS.md and CLAUDE.md into the app otherwise; the repository's
  // AGENTS.md is the one an agent reads.
  agentRules: false,
  // The crawlers that get each page whole, its title and canonical in the head before the body.
  // Next leaves Googlebot out, trusting it to run the page, and so streamed a slow page's metadata
  // (a work, a track) into the body where Googlebot read it; this is Next's own list with Googlebot
  // added.
  htmlLimitedBots:
    /Googlebot|[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight/i,
  // A private page's report-only policy replaces the site's, later in the list: its reports would
  // carry its address to Sentry, past every filter of ours.
  headers: async () => [
    { source: "/(.*)", headers: HEADERS },
    ...PRIVATE_PAGES.map((source) => ({
      source,
      headers: [{ key: "Content-Security-Policy-Report-Only", value: reportOnly(false) }],
    })),
  ],
  // The other hosts, `/legal`, and the paths of the site that stood on the domain before.
  redirects: async () => REDIRECTS,
  // The link preview card reads its faces and the mark from disk at run time; these are the
  // paths CARD_FILES in lib/meta/card.tsx names.
  outputFileTracingIncludes: {
    "/og": [
      "./node_modules/@fontsource/inter/files/inter-{latin,latin-ext,cyrillic}-{300,400,500,600,700}-normal.woff",
      "../../packages/ui/assets/logo-dark.png",
      // A page's painted cover, drawn on its card (`coverPicture`).
      "../../packages/ui/assets/covers/*.webp",
      // The app's devices, drawn on the Apps card (`devicesPicture`).
      "./components/renders/*.webp",
    ],
    // A city's time zone, found where a city is chosen: the practices and the profile overview.
    "/practices/prayer-times": ["./node_modules/geo-tz/data/**"],
    "/practices/fasting": ["./node_modules/geo-tz/data/**"],
    "/dashboard/member/profile": ["./node_modules/geo-tz/data/**"],
    // A community's zone where none is kept, from its coordinates (`lib/communities/index.ts`); the
    // key matches every route under `/communities`, its calendar file included.
    "/communities": ["./node_modules/geo-tz/data/**"],
    // The PDF reader's decoders, served by app/pdfjs. The key is a glob, where `[file]` would be
    // a class of four letters and match no route, so the whole folder is named.
    "/pdfjs/**": ["./node_modules/pdfjs-dist/wasm/*"],
  },
};

export default config;
