# Studio

A place to find footage, images, audio and editable files for a project, with credits and terms that travel with each download.

**Status** Private intake on the web dashboard. The public catalog and Studio license are proposals.

## What contributors can do now

Open Dashboard > Content > Studio at /dashboard/contributor/studio. Contributors can read all the files and their notes. Request Studio editing through the dashboard. Developers and above already have access. A private draft is shared with the contributor team. Keep private agreements and personal details elsewhere.

It is made as Music is ([One flow](dashboard.md#one-flow)): no sheet, no form and no Save. A file is a page with a sentence, and every change saves as it is made, with Undo.

- **Add.** Choose files or drop them on New files. Each becomes a draft, sent one at a time in resumable chunks. Images start as photos, audio as sounds, video as footage, PDFs and ZIPs as templates. Accepted extensions live in `apps/web/app/dashboard/contributor/studio/studio.ts`. The private bucket allows up to 4 GiB per file, subject to the installation's own limits. One file opens on its page and several open together. A failed file leaves the others alone. One that stopped partway says Not finished, and its page finishes it when the same person chooses the same file in the same browser.
- **Home.** Pictures in three groups: Drafts, Ready and Put away. Search reads titles, filenames, descriptions, types, credits, sources, origins and tags. The chips narrow by medium, or to what came from the archives. Choose picks several to edit together, a hundred at most.
- **One file.** The picture or clip whole, or a player for sound. Its sentence says what it is, how it was made, whom to credit, where it is from, the rights and the terms. What is missing is a word in the accent. Under it are the description and what it is filed under: subjects, themes, moods, uses, its medium's own details and the archives. Mark ready opens the first question still to answer. Put away keeps the file and everything said of it. None of these publishes anything.
- **Several files.** The same sentence and tags, said of all at once. An answer goes to the files without one, so what was already said of one file stays. Once each has an answer, a new one goes to all. A type belongs to a medium, so files of several media take theirs on their own pages.
- **Suggest tags.** On one file or several. It first says what is sent and the most it can cost. It sends a small picture made in the browser (nothing of a sound), the name and the description. Suggestions stand on each file as chips to let go of, and nothing is kept until Keep is pressed. It suggests subjects, moods and uses alone: rights, credit, themes and identity are a person's to say. The prompt is `studio-tags` in `ai_prompts`, with its default in `packages/db/supabase/functions/_shared/contract/prompts.ts`, and the task is `packages/db/supabase/functions/ai/asset-tags.ts`.

The web code is in `apps/web/app/dashboard/contributor/studio`. The schema and checks are in `packages/db/supabase/migrations/20261224001000_studio.sql`, `packages/db/supabase/migrations/20261224002400_studio_search.sql` and `packages/db/scripts/sql/check-studio.sql`. One studio_assets row reserves its own UUID in the private studio bucket. Only its uploader with edit access can insert that file. Completion checks Storage's byte count and takes its MIME type. A page's private links last eight hours, so a file still plays on a page left open. Changes go to content_changes. Neither phone app exposes dashboard management.

The remaining sections describe the longer term design. Smaller previews (a tile loads the original), controlled term management, media analysis beyond tags, versions, collections, links to existing works and publication are still to come.

## What it is

The proposed front page gives each medium the same space. A collection such as First light rolls past in large cards. Open Footage to browse the whole grid, change card size, narrow it or move to another page. Keep the query, choices, page and scroll position on return. Count works once even if each has several downloads. Show the count beside each filter choice, calculated with the other filters applied. Search across media or stay in one. Match any choice within a field and require a match in every selected field.

A visitor might ask for vertical footage of water with space above it for a title. Another might ask for everything about rain, from a photograph to a recording made indoors. Both should reach the same clip. Store what it shows, how it feels and how it can be used separately.

### Filing a work

Give a work one medium and one primary type. **Archives** also has a front door, but describes a source. A historic photograph is a photo and appears in Archives through its source. An excerpt points to its recording. A collection groups works without moving or copying them. A private project is a person's selection, separate from the public collections.

| Shared field | How to fill it |
| --- | --- |
| Title and description | Give it a short, distinct name. Describe what someone can see or hear. Include alternative text for meaningful stills and captions for speech. |
| Subject | Pick the most specific known term in each applicable branch. Water > Ocean includes the work under Water. Start with nature, people, places, daily life, worship, objects and ideas. Allow several branches. |
| Theme | Optional connections such as gratitude, creation, reflection or charity. A person decides whether a connection to scripture belongs. Keep verified references separate and link to the reader. |
| Mood and use | Optional mood such as calm, joyful or tense. Uses such as opening, background, transition, beneath speech, title space or closing can overlap. |
| Origin and source | Record how the work was made, who made it and where it came from. Distinguish captured, drawn, composed, generated and mixed work. For mixed work, name the generated parts. Record restorations and scans separately from the original method. Unknown is valid for historical material. |
| People and places | Credit creators in order and name their roles. Public place, date and language are optional unless needed to identify a source. Keep exact coordinates, private contact details and releases out of public metadata. |
| Reuse | Record who controls reuse, the basis for permission, terms and version, allowed uses, restrictions, credit line, any expiry and private evidence. Keep permission to show a preview separate from permission to distribute or edit. |

Every work needs a title, description, medium, type, subject, source, origin, credit and rights decision before publication. A known anonymous source can be credited as such. Do not force guesses to fill optional fields. A template or abstract effect can take a functional subject such as Typography or Transitions.

### Fields by medium

The first column within each row gives starting choices for the primary type. Add descriptive details only where they apply. Read technical facts per file and show only useful filters for the selected medium. A missing fact stays unknown.

| Medium | Type | Contributor choices | Read or verify from the file |
| --- | --- | --- | --- |
| Footage | Live action, time-lapse, slow motion, animation, motion background | Wide, medium, close-up or macro. Ground, aerial or underwater. Locked, pan, tilt, tracking or handheld. Time of day, weather, action, room for text, clean loop, useful in and out points, sound to keep | Duration, dimensions, orientation, frame rate, codec, color profile, audio channels |
| Photos | Landscape, architecture, portrait, event, still life, documentary | Setting, framing, light, time of day, subject position, space for text, color or monochrome, editorial context and release status | Dimensions, orientation, format, color profile, capture date if reliable. Strip location data from public copies |
| Graphics | Illustration, icon, diagram, pattern, texture, background, overlay, poster | Style, palette, transparent areas, seamless repeat, light or dark use, editable layers, embedded text and language. Attach the source and exports | Vector or raster, file type, canvas size or view box, alpha channel. Verify actual transparency and legibility on both grounds |
| Music | Full piece, cue, intro, outro, theme | Genre, instruments, voice or instrumental, language, mood, intensity, key, tempo, loop points, fit beneath speech, composer, performer and recording credits | Duration, format, sample rate, channels, bit depth where present, loudness. Confirm key and tempo before listing |
| Sounds | Signature, ambience, Foley, one-shot, transition, interface sound | Source, action, surface, setting, distance, perspective, intensity, dry or processed, loop points and related takes. Flag intelligible speech for review | Duration, channels, sample rate, bit depth, peak and loudness. Listen for clicks at a loop boundary |
| Templates | Social post, thumbnail, slide deck, print layout, video title, lower third, project file | Intended use, editor and minimum version, replaceable fields, language direction, fonts, plug-ins, linked media, instructions and preview. Verify each dependency may be included | File type, dimensions, aspect ratio, page or scene count when readable. Test a clean copy without local dependencies |

A horizontal master, a vertical crop and a smaller export stay together. A mix, instrumental and stems sit under one piece when the credits and permissions cover them. Name each version and show only downloads its own terms allow. A new edit with different authorship or rights gets its own linked record. Keep a set of icons together when people download them as a set. Make individually searchable icons separate works in that collection.

**Archives** adds series, original work, speaker or author, date with known precision, language, event, source identifier and a location in the original. Use start and end times for sound or video, page numbers for print and a frame or catalog number for a still. Preserve the original and label restored copies. Require a person to check names, quotations, transcript, context and boundaries against the original. A reference to Rashad Khalifa's talk can link to the Library even if no part is cleared for download. Do not infer permission from a public recording.

### Keeping tags useful

Use stable terms with a display name, field, applicable media, optional parent and search aliases. Ocean and sea can lead to one term. A wave in audio belongs to a different field. Searching a parent includes its descendants. Record the leaf once. Use the Library's topics where the meaning matches. Keep technical values, proper names and collections out of the subject tree.

A contributor can propose a missing term with an example. In Terms, show existing matches and usage counts first. A designated editor can approve, add an alias, move a branch, merge or retire a term. Preview affected works and filters, preserve old searches and log the change. Prevent cycles. Retire a term from new choices without silently removing it from existing records. Review frequent unmatched searches and rejected suggestions before adding categories.

## Where it lives

Proposed public home at /studio. On the web dashboard, Content > Studio follows [the panel](dashboard.md#the-panel). Keep one record open at a time. Use the same access controls, lists, upload progress and editable facts as Music and Library. The public pages use the site's search and shared cards. On iOS and Android the proposed public catalog has the same categories, rights and source links. Adapt the grid and filters to each phone. Management stays on the web like the rest of the dashboard.

## How it works

### Access and daily work

Use [dashboard permissions](dashboard.md#permissions). Contributors can inspect the catalog and request Studio editing. A grant permits changes, developers and above already have edit access. Joining the working group opts someone into assignments and updates. It does not grant access or turn on AI. Leaving stops assignments and allows the contributor to give up their grant through Profile. Check permission again on every write, upload completion and private file request. Limit private evidence to those reviewing rights.

| Page | What someone does there |
| --- | --- |
| Catalog | Search by name, contributor, source or tag. Narrow by medium, status, rights, missing information or collection. Switch between thumbnails and rows. Open a record to edit, replace a file, inspect history, copy a credit or withdraw. |
| Uploads | Start a batch, link existing Music or Library items, resume transfers, fix failed files and return to private drafts. Show progress and the next missing field per item. |
| Review | Filter by assigned to me, needs tags, rights pending, ready, changes requested or expiring. Compare the preview, source and terms. Send back with a reason or publish. Keep AI suggestions here with the work. |
| Collections | Pick a cover, arrange works from several media, preview what visitors see and replace withdrawn selections. A saved filter such as vertical ocean clips can be a private working list. |
| Terms | Find duplicates, handle requests and maintain the vocabulary. Separate proposed terms from the choices everyone sees. |

### From file to catalog

1. **Add files or link a source.** Drop a batch, choose files, or select an existing Library work or Music recording. Group related files as versions, previews or dependencies. Ask before grouping similar names. Check type, size, readability and duplicates. An exact match offers the existing work where accessible. A similar image is only a hint.
2. **Keep a private draft.** Upload directly to private Storage with resumable transfers. Show bytes, progress, pause, retry and cancel per file. A failed transfer leaves its neighbors intact. Resume against the same draft and verify the selected file. Generate safe previews, thumbnails, waveforms or contact sheets. Keep originals unchanged. Never run uploaded scripts or open an active template as a web page.
3. **Fill common details once.** Select a shoot or recording session. Apply a creator, source, date, collection or subject to matching files. Show the selected count, sample changes and conflicts. Default to filling blanks. Adding a tag preserves other tags. Replacing or removing values is a separate action. Keep exceptions visible. Never extend one release to unrelated files.
4. **Review individually.** Pick a preview, refine fields specific to the medium, accept or dismiss suggestions, add missing credits and check any release. Autosave drafts. Allow keyboard navigation to the next incomplete item. Manual entry always works.
5. **Check reuse.** Original, permission, licensed and public domain describe the basis, following Music. Separately record whether visitors may preview, download, modify, redistribute or use the work commercially and what credit is due. Check underlying music, people, fonts and linked files as applicable. Keep unresolved files private. A reference alone needs an approved public source. The proposed Studio terms require separate approval before use.
6. **Publish deliberately.** Show the public card, available files, credit and a concrete list of blockers. An authorized editor can publish complete items. A batch lists exactly which ones will go live and leaves blocked ones alone. A reviewer can request corrections. Do not require another reviewer for every ordinary typo.
7. **Maintain it.** Keep a live version visible while a replacement is checked. Recheck affected tags, credits and permissions when content changes. Expired or disputed rights suspend affected access immediately, including search previews and new download links. Preserve the record, source and history. Show an unavailable item in saved projects. Do not silently substitute another work. Keep an audit trail of edits and allow restoring a prior eligible version.

### AI assisted tagging

Start with file inspection, existing descriptions and approved source information. These can fill facts without a model. Offer **Suggest tags** on one draft or a selection. Before sending anything, show which files and extracts would be shared, the provider, estimated cost and the remaining budget. Skip items whose terms or consent do not allow processing. Do not send private rights notes, releases, location metadata or full project files. If no suitable provider or estimate is available, keep manual tagging available.

| Input, when approved | Useful suggestions to review |
| --- | --- |
| Footage contact sheet with times, short motion sample if supported | Subject, shot size, light and framing. Show a time range for a passing subject. Do not infer movement from one still. |
| Photo or flattened graphic preview | Visible objects, palette, composition, likely use and draft alternative text. Confirm text and language. |
| Music or sound excerpt with time range | Instruments, audible events, setting, intensity and possible loop boundaries. Use an audio-capable model only. A waveform alone does not identify a sound. |
| Template preview and dependency list | Layout, likely uses and visible placeholders. Never assume a license or editor compatibility. |
| Approved Library transcript passage and source location | Existing topics and candidate moments with nearby context. Never invent a quotation, identify someone by face or voice, or attribute authorship. |

Return a field, allowed term ID, short reason and supporting frame, time or passage for each suggestion. Reject invalid terms and values outside the medium. Offer an unmatched term as a separate proposal. No model may decide rights, religious meaning, identity, origin, publication or whether a release is needed.

Show suggestions next to confirmed tags. Accept, change or dismiss each one. For batches, group identical suggestions with their previews and let a person select the matching files. Never apply a suggestion to the whole batch because it fit one file. Confirmed edits win. Preserve dismissed choices on reruns for the same version. Replacing the source invalidates old proposals. A failed job can retry without repeating completed work or blocking publication. Only confirmed values enter public search, downloads and future project tools.

**Example.** A contributor uploads twelve coastal clips and credits the shoot once. Nine show ocean, three show a harbor. Apply Water to all, then review Ocean on the nine and Harbor on the three. One clip contains a recognizable conversation. Leave it private pending review or prepare a cleared silent version. A calm music cue and a wave recording can join the same collection without inheriting the footage's rights.

## What it stores

Proposed records only. Keep the work, immutable file versions, relationships, credits, terms and aliases, confirmed assignments, private suggestions and decisions, batch progress, rights evidence, collections and membership separate. Store file facts on the version. Keep source IDs and ranges for excerpts. Save the reviewer, date, scope and version of each rights decision. Keep an AI job's input version, provider, model, prompt revision, cost and status. Record content edits in content_changes. No proposed names are wire contracts.

## What it touches

- [Music](music.md) and [Library](submission-library.md) remain the source of truth for existing works. Linking does not grant Studio reuse. Preserve their own editing permissions.
- [AI](ai.md) owns any future model calls. Put prompts and limits in its editable settings with contract defaults. Start with manual work and test approved examples per medium before enabling paid calls. Measure acceptance, corrections, missing subjects and cost per reviewed item.
- [Legal policies](legal-policies.md) need an approved description of Studio terms, private processing and takedowns before launch. Use self-hosted Supabase, its access rules and existing services. Prove large transfers, preview generation and supported formats locally before promising them.
- Before shipping, test an interrupted batch, duplicate versions, revoked grants, denied processing, a stale suggestion, an expired license and a mixed collection. Check keyboard, touch, light and dark appearances and returning to a filtered page.

## Decisions

- 2026-12-23. The sheet, the list beside the gallery and the batch form are retired for Music's flow: a page per file, a sentence for its facts, and the same sentence for several files. The owner found the forms complex and off brand.

- 2026-12-23. Start with private drafts, a ready state and putting away. Share Music's upload card.

- 2026-12-23. Proposed separate filters for medium, subject, creative use, origin and rights. Archives keeps a visible entrance while linking to the underlying media. AI suggestions stay private until reviewed.
