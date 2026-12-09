# Graphics

The pictures the dashboard's Graphics tool drew, and what is kept of the tool now that it is
removed. Update this file in the same change that makes it stale.

## What it is

The Graphics tool was the Artwork section under Developer: a name and a creative direction in,
one generated picture out, stored and linked the moment it was drawn. It is removed for now, with
its page, its tasks in the `ai` service and the Canva engine it had begun to offer. Nothing on
the site or in the service draws a picture.

What it made stays. A page that uses a graphic holds its link in `apps/web/content` as data (the
home's first belief, in `apps/web/content/beliefs.ts`), and the surface falls back to no picture
when the address is missing. The rules for how such a picture looks and where it may stand are in
`docs/Rules/artwork.md`.

## Where it lives

- The kept pictures' address: `site.artwork` in `packages/site`, the production bucket by path.
- Where a kept picture is shown: `apps/web/components/beliefs.tsx`, and a card's backdrop through
  `TileLink`'s `backdrop` in `@ws/ui`.
- Schema: `packages/db/supabase/migrations/20261011233000_baseline.sql` (the tables and the
  `artwork` bucket).
- The removed code, for whoever brings the tool back: the commit that removed it, found with
  `git log --diff-filter=D -- apps/web/app/dashboard/developer/artwork`.

## How it works

A kept picture is a file in the public `artwork` bucket, read by its public link: the backend's
public address plus `/storage/v1/object/public/artwork/<path>`. Nothing writes to the bucket.

## What it stores

- `graphics_prompts`: content. The house prompt and the kinds under it, as the tool composed
  them (`id`, `parent_id`, `title`, `body`, `size`, `position`, `updated_at`). No page edits them
  now; `pnpm db sync` still copies them.
- `graphics_runs`: runtime data, never copied between databases. One row for each picture drawn:
  the kind, the topic, the exact prompt sent, the model, the size, whether it was transparent,
  who ran it, when, and the stored picture's `image_path`. Developers read it; only the service
  role inserts and deletes.
- The `artwork` bucket: public, WebP, PNG, JPEG or SVG up to 10 MB. Pictures are in the folder
  `graphics`, older ones in folders named for their variant. Browsers only read it: it has no
  write policies. Nothing prunes it.

## What it touches

Storage, and whatever shows a kept graphic: `apps/web/components/beliefs.tsx` and `TileLink` in
`@ws/ui`.

## Decisions

- 2026-12-08: the Graphics tool is removed, to be revisited: the Artwork page and the Playground
  group it stood in, the `image` and `image-remove` tasks, Claude's SVG drawing, and drawing with
  Canva (its engine, the connected-account sign-in at `/api/canva/` and the `canva_connection`
  table, which a migration drops). The pictures, `graphics_prompts`, `graphics_runs` and the
  bucket are kept, since pages name the pictures and a cleanup never deletes media or content.
  Canva had been moved that day from a service app to a connected account, to draw on a person's
  plan allowance; that sign-in was never run against Canva.
