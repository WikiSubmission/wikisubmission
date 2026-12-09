# Graphics

The dashboard's one studio for generated artwork: a name and creative direction in, one picture
out, from shared prompts kept in the database. Update this file in the same change that makes it
stale.

## What it is

The Artwork section under Developer. The studio asks for a short name and a creative direction:
the subject, setting, mood, colors, light, point of view and placement the maker wants. The
picture is shown as it will stand, with its public link beneath it and a button to copy it.
There is nothing to save: every picture is stored and linked the moment it is drawn. Folded
away, as a settings list: Transparent, Draw with Canva, the variant, the palette, and the
prompts, each editable.

Below is the history: every picture the tool has made, newest first, twenty-four at a time with
Show more, as tiles of the picture alone. Pressing a tile puts it back on show with its link. A
tile's remove badge asks first ("Remove picture") and, on Remove, deletes the picture and its link.
A picture the site's own content names (`apps/web/content/beliefs.ts`) is refused there and
stays. A run with no picture is a tone with its topic.

There is one tool because every output is a graphic: the variants share a house style, service,
bucket and history. The list is `GRAPHICS.variants` in `apps/web/lib/dashboard/artwork.ts`, and
`prompt_id` records the variant on a run. A new variant is a row under the house prompt and an
entry there.

- **Page graphic**, the default: a complete wide illustration that stands on its own, its focal
  detail within a crop-safe middle band.
- **Backdrop**: a full-bleed illustration made to sit behind a short block of copy. Each run
  chooses a quieter side or upper band and keeps the focal subject elsewhere. Color and texture
  still cross the quiet area, so the picture is complete with nothing set over it.
- **Transparent** is a mode of either variant, offered when the variant has a row named
  `<kind>-transparent`. It keeps the subject and a few supporting forms in full color on real
  alpha, without the setting, backing, glow or shadow. The tool shows the result on white and
  dark grounds side by side.

## Where it lives

- The tool: `/dashboard/developer/artwork`, in `apps/web/app/dashboard/developer/artwork/`
  (`graphics-studio.tsx` the panel, `parts.tsx` the composer and history, `use-studio.ts` the
  draw and show, `tiles.tsx`, `delete-image.tsx`, `reads.ts`, and `actions.ts`, which saves
  prompts and reads older pages of the history). It is the `graphics` tool of the Artwork section
  in `apps/web/lib/dashboard/tools.ts`. A link to a picture opens the tool on it (`?run=<id>`).
- The prompts' resolution, the variants and the defaults: `apps/web/lib/dashboard/artwork.ts`.
- The names and bounds the tool and the service share (`TONE_PREFIX`, `DEFAULT_TONE`,
  `MAX_TOPIC`, `MAX_CONTEXT`, `briefIdOf`, `transparentIdOf`) and the `image` task's input and
  result: `packages/db/supabase/functions/_shared/contract/artwork.ts`, read by the web app as
  `@ws/db/contract`.
- The model calls: the `image` and `image-remove` tasks of the `ai` service,
  `packages/db/supabase/functions/ai/artwork.ts`, asked through `generateImage` and `removeImage`
  in `apps/web/lib/ai/index.ts`.
- The Canva account that draws: the `canva-authorize` and `canva-connect` tasks,
  `packages/db/supabase/functions/ai/canva.ts`, asked by the two routes in
  `apps/web/app/api/canva/`. The hosts and variables the service may reach are in
  `packages/db/ai.Dockerfile`.
- Schema: `packages/db/supabase/migrations/20261011233000_baseline.sql` (the tables and the
  `artwork` bucket).

## How it works

1. A prompt is a parent and its children. The house prompt (`house`) says what every image
   shares (`docs/Rules/artwork.md`). A kind (`section-graphic`) adds what its use needs and names
   the size it is drawn at. A new kind is a row with `parent_id = 'house'`, and a family of kinds
   can share a middle prompt the same way. A save is refused when the row changed since the
   editor read it (`updated_at`).
2. A run sends the chain from the house prompt down, each body its own paragraph. A prompt may
   name another in braces, and that prompt's text goes in its place. A prompt written as dashed
   lines is a set of choices, and each run takes one and keeps the chosen text: the page
   graphic's `{panorama}`, the backdrop's `{composition}`, and both variants' `{treatment}`.
   `{tone}` is the row `tone-<name>` selected in Palette, `tone-indigo` when none is chosen.
   `{topic}` is the short name, and a chain that never says it gets `Topic: <topic>.` at the end.
   A name that is no prompt, or a loop of names, is refused.
3. Where a prompt leaves `{concept}`, OpenAI's text model acts as art director: it reads the
   variant's `<kind>-brief`, the creative direction, the composed prompt and the chosen layout,
   and writes one scene paragraph. The direction is also appended to the final image prompt. If
   the director does not answer, the run uses a plain scene for the topic.
4. The `ai` service checks the caller's session and asks the database `has_role('developer')` as
   them, for both tasks, before any of the day is spent. The `image` task then calls OpenAI
   (`gpt-image-1`, or `OPENAI_IMAGE_MODEL`) at high quality, as WebP, or as PNG with real alpha
   and the variant's transparent prompt last when Transparent is on. It writes the run to
   `graphics_runs`, stores the picture in the public `artwork` bucket at
   `graphics/<topic>[-transparent][-v<n>].<webp|png>` (a version only when the name is taken),
   records the path on the run (`image_path`), and answers the picture as base64 with its path.
   The service saves, not the browser, so a closed tab cannot lose a picture. If storing fails
   the picture is still returned, the log says so, and the run has no path. Thirty images an hour
   per person, each one of the day's answers (`ai.md`).
5. The public link is the backend's public address plus
   `/storage/v1/object/public/artwork/<path>`. The service does not know its own public address,
   so the run holds the path and Supabase's `getPublicUrl` composes the link. A stored picture
   may be cached a day, since the next picture of a removed topic takes its name.
6. The `image-remove` task checks the role the same way, then deletes the stored picture and the
   run. A missing file is not an error, and the run goes last, so a failure leaves it listed. A
   removal spends none of the day.

### Other engines

`engine: "canva"`, set by Draw with Canva, has Canva's image generation
(`POST /v1/image-generations`, a preview API) draw the same composed prompt, as the model
`CANVA_IMAGE_MODEL` (`craft_v1_2k` otherwise) at the aspect ratio nearest the kind's size
(`canvaRatio`). The service polls the job, fetches the picture and stores it like any other
(`drawCanva`). Canva cannot draw on a transparent ground, so the two switches exclude each
other.

Canva is asked as a person, so a drawing spends the AI allowance of the Canva account a
developer connected, not API credits. Connecting is done once: a developer opens
`/api/canva/connect` on the site, lets the app draw as them at Canva, and lands back on the tool.
The route keeps a verifier and a state in a cookie of its own and sends Canva the verifier's hash
(authorization code with PKCE, scope `asset:write`); `/api/canva/callback`, the redirect URL the
Canva app lists, checks the state and hands the code and verifier to the `ai` service's
`canva-connect` task, which trades them for the tokens. The tokens never pass through the
browser. The access token lasts hours and the refresh token is spent at each use and answered
with the next, so the service keeps the pair in `canva_connection`, sealed, and replaces it at
every refresh (`canvaAccess` in `ai/canva.ts`); drawings that wait on one refresh share it.
Opening the connect address again replaces the connection, which is also how one Canva revoked
is put right. Locally the address is opened on `127.0.0.1`, the host Canva lists.

A service that lacks an engine's keys answers `config`, as does a Canva that is not connected,
and the tool names the engine that was asked ("Canva is not set up on the AI service."), since
each engine has its own (`imageErrorMessage` in `apps/web/lib/ai/index.ts`). An allowance or
rate Canva says is spent answers `limit`.

`engine: "claude"` has Claude draw the composed prompt as an SVG (`AI_DRAW_MODEL`, Opus 5.5
unless set, under `SVG_SYSTEM`; one `<svg>` of black ink on no ground, held to what a page may
show by `readSvg` and stored as `image/svg+xml`). The tool does not offer it
(`docs/Rules/tried-and-retired.md`); the task keeps it for a caller that wants ink as a file,
and a tile says SVG by Claude where a run was one.

A page that uses a graphic holds its link in `apps/web/content` as data (the home's first belief,
in `apps/web/content/beliefs.ts`), and the surface falls back to no picture when the address is
missing.

## What it stores

- `graphics_prompts`: content. `id`, `parent_id`, `title`, `body`, `size` (`1024x1024`,
  `1536x1024` or `1024x1536`), `position`, `updated_at`. The dashboard saves the `body` alone,
  and every edit is logged in `content_changes`. The ids are stored keys: the default variant's
  row is `section-graphic`, though it is titled Graphic.
- `graphics_runs`: runtime data, never copied between databases. The kind, the topic, the exact
  prompt sent, the model, the size, whether it was transparent, who ran it, when, and the stored
  picture's `image_path`. Developers read it; only the service role inserts and deletes. Runs in
  the older ink style are detected from their stored prompt and invert on a dark tile.
- `canva_connection`: runtime data, one row at most, never copied between databases. The
  connected Canva account's tokens as the service sealed them (AES-GCM, the key made from
  `CANVA_CLIENT_SECRET`, which the database never holds), who connected it and when, and when
  the tokens were last replaced. Only the service role reads or writes it. A new client secret
  reads as not connected.
- The `artwork` bucket: public, WebP, PNG, JPEG or SVG up to 10 MB. New pictures go in one
  folder, `graphics`; older ones in folders named for their variant keep their addresses.
  Browsers only read it: it has no write policies, and the `ai` service writes and removes with
  the service role. Nothing prunes it.

## What it touches

The `ai` service (`OPENAI_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and for
Canva `CANVA_CLIENT_ID`, `CANVA_CLIENT_SECRET`, `CANVA_IMAGE_MODEL`), Storage,
`content_changes`, `TileLink`, `Geometry` and `DisclosureSwitch` in `@ws/ui`, and whatever uses a
kept graphic: a card's backdrop through `TileLink`'s `backdrop`, and a graphic on a page through
`apps/web/components/beliefs.tsx` (see `docs/Rules/artwork.md`).

## Decisions

- 2026-12-08: Canva draws as a connected account, not as a service app. A service app spends
  API credits the team would buy; a person's token spends the allowance their Canva plan already
  has. The cost is a sign-in to keep: a refresh token good once, so it lives in a table and not
  in a variable. The service app's client-credentials path was removed, since a Canva app is one
  kind or the other. There is no button for connecting; it is an address opened once.
