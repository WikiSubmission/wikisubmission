# Studio

A place to find footage, images, audio and editable files for a project, with credits and terms that travel with each download.

**Status** Public at `/studio` on the site, managed on the dashboard. The Studio license, and the longer term design below, are proposals. Neither phone app has Studio yet.

## The public pages

A live file is anyone's to see, hear and save. A file is live or unlisted. An unlisted file is on no list and opens only from a link shared while it was live, so one never published stays with contributors and above. Every page reads as a guest reads (`apps/web/lib/studio/catalog.ts`), whoever is signed in. Studio stands in the navbar and the footer after Music.

- **The front** (`/studio`) opens on the mark, the name, a search field, and two buttons, with nine works and a bare glyph for each medium scattered around them. Browse leads and glides down to Explore (`/studio#browse`), and Terms of use goes to the terms at the foot. As the name fades, the works come together into one collage. It starts to scroll up as the pieces settle. The scroll alone moves them, in CSS (`studio-opening.css`). Under Reduce Motion, or in a browser without scroll timelines, the name stands first and the collage whole beneath it. The works are the newest pictures and clips, taken in turn from each medium. Community shares are never among them. With fewer than nine there is no collage.
- **Explore** follows, one section headed “Explore by subject category”, the last two words the choice (`studio-explore.tsx`): each in the heading's own type on a short rule, the chosen one bright over a rule in the accent and the other dimmed over a gray one. On a phone the two take a line of their own. The row beneath fades as the other's tiles rise in, and both are tiles of one shape, so the page beneath does not move.
  - **Subject**, what the page opens on: wide tiles, up to 24, drawn from the 60 newest works. The subjects most of them share come first, and each needs a picture or clip no other tile has. A tile opens all live files on that subject across categories (`/studio/recent?about=Sea`). Without suitable pictures the section is headed “Explore by category”, with no picker.
  - **Category**: a tile for each shelf that holds something, its glyph on the one frosted card surface and its name beneath (`studio-kinds.tsx`).
  - The bar with the categories and the search takes no room and stays away until Explore has scrolled past. The section says so itself (`cards-past.tsx`), since the page streams in after the bar. On every other Studio page the bar stands from the start.
- **Recent** follows, one row that scrolls sideways (`StudioRow`): the 24 newest of every shelf, one of each collection in turn so that no large one fills it, and then further into each. `/studio/recent` goes on through all of them. With one shelf there is no Recent.
- **Shelves** come after, so the front shows everything until a tile or the bar narrows it. A band each: footage, photos, graphics, music, sounds, templates, community and archives. On the front a shelf shows its eight newest collections and then its files, in one grid (`StudioFirst`). Clips are wide and sounds are rows, so on those shelves the files are beneath the collections. A shelf's name opens all of it (`/studio/photos`), a page at a time, narrowed by subject, with the way back to Studio above its title. Its collections come first, eight at most, and with more their name opens all of them (`?show=collections`). The files that are not in them follow. Narrowed to a subject, a shelf shows the files alone. Sound is rows, each opening its page, where it is heard.
- **Once on a page.** What a collection shown on a page holds is seen in it and not again among a shelf's files (`beside` in `apps/web/lib/studio/catalog.ts`). Recent alone goes through everything, collections too, so a shelf never loses its section to it. The archives share their collections with other shelves, and each stands on the first shelf that has it.
- **Terms** end the front (`/studio#terms`): each file has its own terms, shown on its page, and most are free to use with credit. Under that, headed Types of terms, a card for each type says what it asks of whoever uses the work (`termsGuidance`, the same words a file's terms open on).
- **Addresses.** A file and a collection each have a code of eight characters, none that reads as another, and their pages are addressed by it. An address with the long ID goes on to the code, a file link's included.
- **A file** (`/studio/file/<code>`) is whole at its own shape with nothing drawn behind it. One at least half as wide again as it is tall fills the column, with its words beneath; a narrower one has them beside it. Its size is known before it loads, so nothing moves when it does. A sound or a document has its collection's picture there. A sound is heard in the site's one player ([Music](music.md)), so it goes on across pages, and through its collection where its files have lasting links. Under its title are marks for what matters at a glance (`StudioMarks`): free to use, credit required, or to ask first, each drawn by what it is, a press on Credit required copying the credit. On a file's page the terms are a row of its facts instead, read in full; a press on them, or on a collection's mark, opens a small card on how to act on terms of each kind, with a button to copy the credit and one to ask a question by email. A file without terms, or for reference only, says to ask first. Beneath are its download, its subjects and its facts. One that may be used without asking shows its file link, which opens it. The link and the file's ID each have a button to copy them. More like this shares its subjects, moods or uses.
- **A collection** (`/studio/collection/<code>`) is a set one contributor keeps in one category, such as a cover for every chapter. Every file is in one. It folds to one card of its first four, and one with a single live file is seen as that file. Its page opens on whom it is credited to and how many it holds, each a glyph and a word (`StudioTally`, as on its card), then who took part, and only then the terms they share. A small AI label stands by its name where its keeper has turned it on (`AiMark`). It is off until then, and never read from the files: a file's own page carries no AI label. Where its keeper has said them, what it is and a link out follow. The public never sees the account that keeps it, only the credit it gives. It follows the order chosen by its keeper within each style. The first four on its card follow that order too. A file in it steps to the one before and after, at the end of its page, and to the same number in another style. The bar over it holds Download, a menu that says what arrives and its size before every live file is saved as one ZIP, and Share, before the search; on a phone they are a menu.
- **Managing it.** Someone who may change a file or a collection sees so on its public page, under the file's facts or at the foot of the collection's head (`YouManage`): that they manage it, why, and Manage in dashboard. Why is that they uploaded it, that they keep its collection, or that their role covers all of Studio. The database answers by the functions its edits ask (`studio_edits`, `studio_keeps`), in `apps/web/lib/studio/manages.ts`, so a collection's invited contributors and those named as its collaborators see nothing. Nobody else sees it.
- **Recitations.** A recitation of the Quran can be offered as a collection in Sounds, a file a sura, from its own page on the dashboard (`quran-data.md`). A file made again there keeps its address. A sura's page also lists all its verses in a Table. A press on one plays it in the site's player and goes on through the sura, and each has its own file and link. Download offers both forms, on a sura and on the collection: the full chapter, one MP3 each, or its separate verses in a ZIP (`studio-downloads.tsx`). Those are the recitation's own files, so a verse recorded again is had at once. The recitation alone says whether its suras are in Studio, all together: on the dashboard their pages and their collection offer no standing, delete, move or number, only the way to the recitation, and the actions refuse the same.
- **File links** (`/studio/raw/<code>.<ext>`) let another app or site show a file from here. The address does not change while the file is live, whatever its title or name becomes, and a longer spelling of it goes on to this one. Every live file has one, whatever its terms: following them is left to whoever uses it. Cloudflare keeps nothing over 512 MB, so every view of a larger one is the server's to send. Any site's code may read one. Cloudflare keeps a copy for five minutes and tells browsers to keep theirs for four hours (its Browser Cache TTL, over the five minutes the route asks for), so someone who opened a file that was then taken down can see it for about four hours. The site is one server, so this suits the organization's own apps and community projects and is not offered as a service with a guarantee.
- **Link cards** show the works: Studio, each category and a collection are a wall of their own, and a file is its picture, a clip its still, or the tile that stands for it (`metadata.md`). A collection too small for a wall is its first work on a pile. A shared link's title says what it opens: “Sky and water, a collection in WikiSubmission Studio”. A clip's link also plays where it is posted: an MP4 of up to 480 lines and 10 MB, with its sound, at `/studio/file/<code>/preview.mp4`, made when a messenger asks for the card and never stored (`apps/web/lib/studio/preview-file.ts`). It shows the first two minutes, one of a clip sharper than 720 lines, or 20 seconds of one past 1080. A clip over 300 MB, or not measured yet, has its card alone.
- **The home page** shows WikiSubmission Studio and its line over up to five pictures after Communities. The banner opens Studio. Beneath it are the twelve newest works in a row (`studioNewest`) and a button for Studio and each category that holds something. It draws on the same stills and pictures of 4 MB or less as the link cards. With no pictures it stays out.
- **Search** looks through titles, collections, types, credits and tags. The bar's button and the field on the front open the same panel (`studio-search.tsx`). Words that match nothing offer Browse all, which goes to Recent. The field's prompt types out a subject from each of the newest works, each of which finds something.

## What contributors can do now

Open Dashboard > Content > Studio at /dashboard/contributor/studio. Contributors can read all the files and their notes. Request Studio editing through the dashboard. Developers and above already have access. A draft is shared with the contributor team. Keep private agreements and personal details elsewhere.

It is made as Music is ([One flow](dashboard.md#one-flow)): no sheet, no form and no Save. A file is a page with a sentence, and every change saves as it is made, with Undo.

- **Add.** A collection is chosen before any file. The home asks what is being added, a button for each category. One opens a menu: New collection, then Yours, Open to others and, for a developer or above, Kept by others, each with who keeps it. With none to choose from it asks for a name at once. The collection opens on a dashed well to drop files on or choose them from, which lights as they are dragged over the page. The plus at the end of a section's heading asks the same for that section alone; Recent is of every category and has none. A collection takes its own category's types and says what they are, and one in Archives takes any. Each file becomes a draft with the collection's credit, source, rights and terms, sent one at a time in resumable chunks. Accepted extensions live in `apps/web/lib/studio/index.ts`. The private bucket allows up to 4 GiB per file, subject to the installation's own limits. One file opens on its page and several open together. A failed file leaves the others alone. One that stopped partway says Not finished, and its page finishes it when the same person chooses the same file in the same browser.
- **Home.** Studio editors can move a category up or down beside its Add button. The order in `studio_order` also sets the public cards, bar and sections. Categories without live files keep their place until they have one. Recent, then a section for each shelf, its collections in it. A shelf's name opens its page, parted into Yours, Open to others and Kept by others. One line over them holds the search and where files stand: All, Unlisted and Live. While either narrows, the page is the collections that match and then the files. The mark on a picture chooses it, and several chosen are edited together, 150 at most.
- **One file.** The picture or clip whole, or a player for sound. Its sentence says only its type, its collection, whom to credit and the terms. Where it is from and its rights join it while they are missing, and otherwise stand among its details. What is missing is a word in the accent. The terms start as Free to use with credit (`DEFAULT_TERMS`, and the column's default). Tags and a description are never required. Its acts stand under its name, then the sentence, then the description and the subjects. Everything optional is folded under More details, a row for each with what it says or Add: themes, moods, uses, its medium's own details, its style and number, where it is from, its rights, how it was made and the archives. How it was made, Made with AI among its answers, is offered there and never asked for (`studio_review`). Make live opens the first word of the sentence still to answer, then publishes it. One button says where it stands, Live or Unlisted, and changes it; Delete is last in its menu.
- **Community.** What people pass on that no other medium fits, or that says little of itself. It goes live with its title and whom to credit, and nothing else is asked of it. The terms a file starts on are taken off a share, which others made. A share without terms says to ask before using.
- **Collections.** Whoever starts one keeps it, and it opens closed to others. Who may add is one of three: **Open to all** Studio contributors, **Closed to others**, or **Invite only**, where its keeper picks them in an Invited row (`studio_album_invites`). Developers and above keep every collection, so they add and edit without being invited or asked. Collaborators are whoever took part, added by email ([collaborators](collaborators.md)): one with an account is shown by their picture and name, one without is marked as pending registration to its keeper alone. One invited is among them by their account, and the keeper can take them off. Names given before email was asked for stay until removed. Those with a name are listed on the collection's page and in the facts of each of its files. Its page uses short sentences for who keeps it, who may add, whether it carries the AI label (off until said), whom to credit, where it is from, the rights and the terms. What the sentence says is said for its files too, except those that say otherwise. Its keeper edits it and every file in it. A contributor who adds to an open one edits what they added, and reads the rest. Developers and above edit all of them and are told whose each is. An empty one is seen by the team alone and can be removed. A file is always in one collection, and moves by the word that names it, to one its editor may add to. A file added takes its number from its name, the number that differs from file to file (`placesOf`), and a style can be said of all of them at once. Files numbered 1 to 114 can be named by chapter in one press.
  Sort files opens four choices in the sentence. Newest first is the default for new collections. Existing collections keep By file number, with unnumbered files last. By name and Oldest first leave those numbers intact. A contributor is added beside the names already there.
  The standing menu counts all pages, even when filtered. Unlisted takes down the live files. Live publishes all ready drafts. Undo changes just the same files. Delete collection requires an empty collection. Public page appears when at least one file is live.
  It can also say what it is, who took part (40 at most) and one `https` link (`told.tsx`, `describe_studio_album`). All three are optional and only offered by name.
- **Several files.** The same sentence and tags, said of all at once. An answer goes to the files without one, so what was already said of one file stays. Once each has an answer, a new one goes to all. A type belongs to a medium, so files of several media take theirs on their own pages.
- **Stills.** A picture or a clip is looked at once in the browser that uploads it, which keeps its width and height and a small JPEG of it beside it in Storage (`<id>/still`), of the clip's most telling moment. To replace it, scrub to a frame and press Use frame as thumbnail. Undo restores the previous still. Tiles, link cards and a clip before it plays show it. Hover or keyboard focus plays a muted preview unless Reduce Motion is on. Leaving restores the still. A light picture, or one with see-through parts, is shown as it is. A file from before stills gets its own when someone who may edit it opens its page or its collection (`stills.ts`). A frame a browser has not decoded yet is waited for, never kept (`look.ts`).
- **Fill in details.** On one file or several, and shown only while a file still lacks something it can answer. It sends a small picture or five separate frames in playback order made in the browser (no audio), the name and the description to an AI provider, as the page says beneath it. While the type, description or subjects are missing it has a place of its own under the sentence, and after that it is under More details. There it also waits, says what went wrong or that nothing was found, and offers to try again. For clips the model describes the scene across the samples. Studio drops mentions of the sample layout and rejects long tags. It offers a name, type, description, alternative text, look, subjects, moods and uses, and only where nothing is said yet. Each stands on the file to change or let go of, and nothing is saved until Keep is pressed, which Undo takes back. Rights, terms, credit, source, themes and who is pictured are a person's to say. Each file counts as one of the AI service's daily answers. The prompt is `studio-details` in `ai_prompts`, with its default in `packages/db/supabase/functions/_shared/contract/prompts.ts`, and the task is `packages/db/supabase/functions/ai/studio-details.ts`.
- **Delete.** On what is unlisted, one file or several, asked first. The file and everything said of it go for good (`remove_studio_asset`). A live file is taken down first. Storage lets go of the file before its row goes, so a file is never left behind with nothing to name it.

The dashboard's code is in `apps/web/app/dashboard/contributor/studio`, the public pages in `apps/web/app/studio`, and what both draw and read in `apps/web/components/studio` and `apps/web/lib/studio`. `packages/db/scripts/sql/check-studio.sql` proves the schema. One studio_assets row reserves its own UUID in the private studio bucket. Only its uploader with edit access can insert that file. Completion checks Storage's byte count and takes its MIME type. The stored state `review` is what people see as Live: a guest reads those rows, all but who uploaded them, and their files. A collection is stored as an album, `studio_albums`, with its category in `shelf`, its keeper in `owner` and `open` for whether others may add, and with `album` (required), `place` and `style` on each of its files. `studio_keeps` and `studio_edits` say who may change a collection and a file, and every write goes through a function that asks them. A guest may not read `owner`. `studio_fold` answers with each album folded to one, and `studio_files` with the files, one of each album in turn. The bucket stays private and its links last eight hours, so a file still plays on a page left open and putting one away closes it. Changes go to content_changes.

The remaining sections describe the longer term design. Controlled term management, media analysis beyond tags, versions, links to existing works and collections across media are still to come.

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
| Sounds | Recitation, signature, ambience, Foley, one-shot, transition, interface sound | Source, action, surface, setting, distance, perspective, intensity, dry or processed, loop points and related takes. Flag intelligible speech for review | Duration, channels, sample rate, bit depth, peak and loudness. Listen for clicks at a loop boundary |
| Templates | Social post, thumbnail, slide deck, print layout, video title, lower third, project file | Intended use, editor and minimum version, replaceable fields, language direction, fonts, plug-ins, linked media, instructions and preview. Verify each dependency may be included | File type, dimensions, aspect ratio, page or scene count when readable. Test a clean copy without local dependencies |

A horizontal master, a vertical crop and a smaller export stay together. A mix, instrumental and stems sit under one piece when the credits and permissions cover them. Name each version and show only downloads its own terms allow. A new edit with different authorship or rights gets its own linked record. Keep a set of icons together when people download them as a set. Make individually searchable icons separate works in that collection.

**Archives** adds series, original work, speaker or author, date with known precision, language, event, source identifier and a location in the original. Use start and end times for sound or video, page numbers for print and a frame or catalog number for a still. Preserve the original and label restored copies. Require a person to check names, quotations, transcript, context and boundaries against the original. A reference to Rashad Khalifa's talk can link to the Library even if no part is cleared for download. Do not infer permission from a public recording.

### Keeping tags useful

Use stable terms with a display name, field, applicable media, optional parent and search aliases. Ocean and sea can lead to one term. A wave in audio belongs to a different field. Searching a parent includes its descendants. Record the leaf once. Use the Library's topics where the meaning matches. Keep technical values, proper names and collections out of the subject tree.

A contributor can propose a missing term with an example. In Terms, show existing matches and usage counts first. A designated editor can approve, add an alias, move a branch, merge or retire a term. Preview affected works and filters, preserve old searches and log the change. Prevent cycles. Retire a term from new choices without silently removing it from existing records. Review frequent unmatched searches and rejected suggestions before adding categories.

## Where it lives

On the web dashboard, Content > Studio follows [the panel](dashboard.md#the-panel). Keep one record open at a time. Use the same access controls, lists, upload progress and editable facts as Music and Library. The public pages use the site's search and shared cards. On iOS and Android the proposed public catalog has the same categories, rights and source links. Adapt the grid and filters to each phone. Management stays on the web like the rest of the dashboard.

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

Start with file inspection, existing descriptions and approved source information. These can fill facts without a model. **Fill in details** is the first of it. Before sending more than a small picture, show which files and extracts would be shared, the provider, estimated cost and the remaining budget. Skip items whose terms or consent do not allow processing. Do not send private rights notes, releases, location metadata or full project files. If no suitable provider or estimate is available, keep manual tagging available.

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

## Unlisted

**Unlisted** (a file or a collection taken down) is off every list, search and sitemap and opens by its link, unindexed, for anyone. It holds only for what has been live once (`was_live`): a draft never published stays private. A request names what its link names in the `x-ws-link` header (`createWsClient`, `link_opens` in the database), so no list, and no shipped app, reads it. A collection's link opens its files while none is live. An unlisted recitation collection has no download by verse.

## Decisions

- 2026-12-24. At the owner's request a file's collaborators are shown with their pictures, as on their collection's page.
- 2026-12-24. At the owner's request whoever may change a file or a collection is told so on its public page, with why and the way to it on the dashboard.
- 2026-12-24. At the owner's request the category cards and Explore by subject are one section. They asked the same question twice over two rows. Both words stand in the heading's line and a press chooses, subject first. A menu on the last word and a segmented control beside it were tried: each read as a component laid on the heading. Bright and dimmed words alone read as a sentence, so each stands on a rule. The categories took the subjects' tile shape and kept their one plain surface.
- 2026-12-24. At the owner's request a collection's and a file's page have a back button over the title, as Communities does, named for what holds them.
- 2026-12-24. At the owner's request a tile says what it is with a glyph at its picture's bottom trailing corner, wherever kinds are mixed: Recent, Community, Archives, Templates and a collection of several kinds. A clip and a picture looked alike until opened. Footage, Photos and Graphics hold one kind each and need none.
- 2026-12-24. At the owner's request Previous and Next stand on the file's own ground, under it. They had a band to themselves at the page's foot, a gray stripe with two buttons in it.
- 2026-12-24. At the owner's request, a file is live or unlisted. Put away was a third state for the same thing, seen by the team alone. What was put away is unlisted, and its old links stay shut until it is live again.
- 2026-12-24. At the owner's request, a file's page says less. Its sentence held eight facts and its details were a cloud of words to add. The sentence keeps four, and the optional rest is folded under More details.
- 2026-12-24. At the owner's request, how a file was made is optional. It is still offered, Made with AI included, and a file goes live without it.
- 2026-12-24. At the owner's request Recent is no longer a card or a choice in the bar. It is an order, not a kind of work. Its section on the front still opens all of it.
- 2026-12-24. At the owner's request subjects are a row that scrolls sideways. Six were shown and nothing said there were more.
- 2026-12-24. At the owner's request a collection's credit and count are glyphs with a word each, in place of a sentence, and the people come first: the credit, then who took part, before the terms.
- 2026-12-24. At the owner's request a file no longer carries an AI label for how it was made. The label is a collection keeper's to turn on, off by default, and reads Uses AI, since how much AI did varies from work to work.
- 2026-12-24. At the owner's request a question about terms is a button, not an underlined address in a line of text.
- 2026-12-24. At the owner's request a shelf's collections and files share one grid on the front. Each had a grid of its own, so one collection and one file stood one over the other beside an empty row.
- 2026-12-24. At the owner's request the terms' cards are headed Types of terms, on the front and in the card a file's terms open, and the section no longer says everything is free, since some files say to ask first.
- 2026-12-24. At the owner's request a search that matches nothing offers Browse all in place of a line saying so. SubmissionAI may answer there later.
- 2026-12-24. At the owner's request Browse leads the front's buttons, before Terms of use, and scrolls to the cards. A link to a place on the same page glides up to three screens, where it had been two, since the cards are just past two.
- 2026-12-24. At the owner's request the front has a search field under its line, which opens Studio's one search.
- 2026-12-24. At the owner's request every live file shows its file link, those that say to ask first included: the terms are an honor system.
- 2026-12-24. At the owner's request a file link is the code and the extension alone, without the file's name. A download still saves under the name.
- 2026-12-24. At the owner's request collaborators are added by email and no names are offered: an account shows as itself, and an address without one waits for registration ([collaborators](collaborators.md)).
- 2026-12-24. At the owner's request a recitation is the one place that says whether it is in Studio, with no sura set by itself, and a sura's title names its language.
- 2026-12-24. At the owner's request terms stand among a file's facts and open guidance in a centered card, not the section on the front.

- 2026-12-24. At the owner's request Unlisted means one thing in every section with pages: off the lists and opened by its link. What was never live stays private.

- 2026-12-24. At the owner's request a collection on the front stands under its category. One row of every collection had left Graphics, which held only a collection, with no section.

- 2026-12-24. At the owner's request a file's and a collection's pages are addressed by a short code. A shortened ID would not do, since an ID begins with its time and two uploads in a minute share that start.

- 2026-12-24. At the owner's request sounds play in the site's player from their own page, never from a row of a collection. Download says whether it brings the full chapter or its verses, every verse is listed, and the steps to the files beside it end the page.

- 2026-12-24. At the owner's request a clip's link plays where it is posted, as a track's does. A card once kept the plain tile after a clip had its still.

- 2026-12-23. At the owner's request every file falls in a named collection within a category. Each contributor keeps their own and says whether others may add, with one credit, source and terms for all of it. Developers and above may pass over that, and see whose it is. So a collection is asked for before a file.

- 2026-12-23. At the owner's request the category cards share one plain surface, so only the glyph and the name are read, and the bar waits until they have passed. A color each was too much.

- 2026-12-23. At the owner's request the home page has a Studio section after Communities.

- 2026-12-23. At the owner's request a recitation is put in Studio from its own page, AI and the terms are marks under a title rather than rows of facts, and one button says where a file stands in place of Take down.

- 2026-12-23. At the owner's request a collection may carry a small AI label, which its keeper turns on. It was first read from the files, which forced it. Sounds takes recitations, a file a chapter, since a verse each would be thousands of files.

- 2026-12-23. At the owner's request a file has a permanent link other apps may point to, a collection can be saved and shared from its bar, and link cards show the works in place of a plain card.

- 2026-12-23. The owner found a file's facts spread over a sentence and two sections, so they are one block under its name.

- 2026-12-23. Suggest tags became Fill in details, which answers all it can see and never what is a person's to say. It waits to be pressed rather than running on every upload.

- 2026-12-23. Putting a file away only hid it, so a draft and what is put away can be deleted for good.

- 2026-12-23. At the owner's request collections are started within a category rather than over all of Studio, and a category's public page shows them first. They were called albums.

- 2026-12-23. At the owner's request the category cards are compact, and Recent leads them, the bar and the sections. It takes the place of the roll the front had with too few works for a collage.

- 2026-12-23. A file goes live on its name and its sentence. The owner found that Make live asked what is in a file whose name had just said it.

- 2026-12-23. At the owner's request the terms are a short section at the foot of Studio's own page, after a time in the terms of service. One default covers everything: free to use and to alter in your own projects, with credit. A new file starts on it, and only a file that differs is set. A file's page gives its terms alone, without the rights behind them.

- 2026-12-23. At the owner's request: a live file is public, downloads included, and only drafts and what is put away are the team's.

- 2026-12-23. At the owner's request: Community takes what is loose or uneven, held to a title and a credit. Sets fold into collections, with a style to each run.

- 2026-12-23. At the owner's request: the front opens on the mark and the name and scrolls into collages, in place of the header other pages have.

- 2026-12-23. At the owner's request: the dashboard's home is Recent and a section for each shelf, in place of groups by state narrowed by chips.

- 2026-12-23. The sheet, the list beside the gallery and the batch form are retired for Music's flow: a page per file, a sentence for its facts, and the same sentence for several files. The owner found the forms complex and off brand.

- 2026-12-23. Share Music's upload card.

- 2026-12-23. Proposed separate filters for medium, subject, creative use, origin and rights. Archives keeps a visible entrance while linking to the underlying media. AI suggestions stay private until reviewed.
