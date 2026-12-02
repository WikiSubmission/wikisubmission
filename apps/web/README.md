# @ws/web

wikisubmission.org. Next.js App Router, React 19, server components by default.

```bash
pnpm dev                        # http://localhost:3000, against the local Supabase stack
pnpm build                      # production build, needs the stack up
pnpm --filter @ws/web test      # unit tests (node:test): any *.test.ts under app, components, content or lib
pnpm --filter @ws/web seo:check # every sitemap page of a running build, as a crawler reads it
pnpm smoke                      # drive the built site: routes, malformed URLs, auth redirects, signed-in roles
```

## Layout

| Path | Holds |
| --- | --- |
| `app/` | Routes and Next's own files only (`layout`, `template`, `error`, `not-found`, `manifest`, `robots`, the sitemaps). A folder here is a URL, except a private one (`_name`), which holds the files a route and its children share, such as the reader's frame in `app/quran/_shell` and the dashboard's in `app/dashboard/_frame`. |
| `components/` | Chrome more than one route uses: the navbar, the footer, the site search, the section bar; the reader's sheets (`reader-sheets/`, drawn by kind from `sheet-content.tsx` in the reader and over any page that cites a verse), and what a sura's page shares with its sheet (`reader/`). |
| `lib/` | Everything that is not a component, a folder per domain, or a module at the top when it has no siblings: the Quran data layer and its caching (`quran/`), the reader's URL model, tabs and sheets (`reader/`, with `params.ts` the one table of every parameter and `work.ts` the `Work` the reader's frame reads), `search/`, `auth/`, the dashboard's pure helpers (`dashboard/`), the AI calls and the chat (`ai/`), the Library's reads and labels (`library/`), the Daily reading's reads, the study's and the cards' parsing and its day arithmetic (`daily/`), communities, music and practices in folders of their own, and metadata and link preview cards (`meta/`, see `docs/Features/metadata.md`). |
| `content/` | Copy that is data: the landing page's passages and beliefs, the example queries, the chat's openings, the front page's fallback sets. |
| `scripts/` | The Dockerfile's build check and the SEO check (`seo-check.mjs`). The favicon generator is the root's `pnpm icons`. |
| `proxy.ts` | Refreshes the session cookie on requests that carry one, and passes each request's address on as `x-ws-path` for the gates a layout runs. The browser client and the auth routes write the cookie too, all with the cookie policy in `lib/auth/env.ts`. |

Every key the browser keeps (local and session storage, cookies) and every window event the app
dispatches is named `ws.<area>.<name>`: `ws.site.theme`, `ws.quran.mode`, `ws.chat.draft`.

A loading state answers 200 as it streams, so a `notFound` or a `redirect` beneath one is too late
to be a 404 or a 307. A page that redirects on its query, as `/search` does, has no loading state,
since a layout cannot read the query.
A dynamic segment (`[id]`) checks its address in a `layout.tsx` and keeps its `loading.tsx`
beside it; a section's index page sits in a group, `(index)`, with its own `loading.tsx`, so the
state never wraps the section's dynamic pages. The sura and appendix layouts were the first.

A component used by exactly one route stays in that route's folder, beside the page that renders
it. It moves to `components/` the day a second route needs it. The Quran's own pages share their
frame's folders instead: every route under `app/quran/` renders in the Quran's sheet
(`app/quran/layout.tsx`), the Daily reading (`app/quran/daily/`) among them, and
`app/quran/daily/_daily` holds its calendar, its deck and the Learn sheet the Quran front raises
too. Imports run one way: `app/` may
import from `components/`, `lib/` and `content/`, and nothing in those imports from `app/`;
`scripts/lint-design.mjs` fails on one that does, a test aside.

## What it depends on

`@ws/quran` for reads, `@ws/db` for types and roles, `@ws/ui` for every primitive, `@ws/reader` for
the reader's surfaces, `@ws/site` for the site map, and `@ws/tokens` directly where a value is
needed outside a class (the browser chrome's colors, the web manifest, the link card, a picture's
first scale) as well as through the UI package. It reads `process.env` so the packages never have
to.
