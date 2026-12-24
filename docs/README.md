# Documentation

Three kinds of document, each with one job. Put a new file in the folder whose job it does, and
nowhere else. If a change makes a document wrong, fix it in the same commit.

| Folder | Holds | Written for |
| --- | --- | --- |
| `Rules/` | How we decide. The design system, the voice, the primitives, and what we tried and retired. | Anyone about to design a screen or add a pattern |
| `Features/` | One document per feature: what it is, where it lives, how it works, what it stores, what it touches, and dated decisions. From `Features/TEMPLATE.md`. Decisions older than 14 days are removed once the document says what they decided; `pnpm check` warns when a feature document passes 60 KB. | Anyone changing that feature |
| `Design/` | The artwork catalog, generated from the manifest with every final prompt. Not reading for a code change. | Whoever makes the next image |

For a UI change, read [page and section layout](Rules/design-system.md#page-and-section-layout)
and the feature's own entry below. Before handing it over, use the
[screen review](Rules/design-system.md#screen-review). For a repeated problem, check
[tried and retired](Rules/tried-and-retired.md) and fix the shared primitive.

## Where the rest of the words live

- `README.md` at the root: what the repository is, how to install and run it.
- `AGENTS.md`: the working agreement for agents and the short version of every rule here.
- A `README.md` in each package and app: what that piece owns, its commands, and its boundary.
- Git history: what a document used to say. No document is kept for its history alone.
- Code comments: why a thing is the way it is. Never a summary of what the line does.

## Current documents

- Rules: [design system](Rules/design-system.md), [voice](Rules/voice.md),
  [primitives](Rules/primitives.md), [artwork](Rules/artwork.md),
  [tried and retired](Rules/tried-and-retired.md), [iOS](Rules/ios.md),
  [Android](Rules/android.md),
  [how the product changes](Rules/team-workflow.md)
- Features: [Quran reader](Features/quran-reader.md), [Quran data](Features/quran-data.md),
  [Code 19 and the Quran Atlas (plan)](Features/code-19.md),
  [reading modes and study sheets](Features/reading-modes.md), [search](Features/search.md),
  [page sheet](Features/page-sheet.md), [dock](Features/dock.md), [geometry](Features/geometry.md),
  [backdrops](Features/backdrops.md), [suggestions](Features/suggestions.md),
  [daily reading](Features/daily-reading.md),
  [landing page](Features/landing-page.md), [navbar](Features/navbar.md),
  [group pages](Features/group-pages.md),
  [site footer](Features/site-footer.md), [accounts](Features/accounts.md),
  [dashboard](Features/dashboard.md),
  [practices](Features/practices.md),
  [notifications](Features/notifications.md), [notices](Features/notices.md), [what's new](Features/whats-new.md),
  [communities](Features/communities.md),
  [bookmarks](Features/bookmarks.md), [collaborators](Features/collaborators.md),
  [graphics](Features/graphics.md), [music](Features/music.md), [Studio](Features/studio.md),
  [AI](Features/ai.md), [AI library](Features/ai-library.md), [writers](Features/writers.md),
  [The Library](Features/submission-library.md),
  [AI positions](Features/ai-positions.md),
  [metadata](Features/metadata.md), [bylaws](Features/bylaws.md),
  [legal policies](Features/legal-policies.md), [transparency](Features/transparency.md),
  [donate](Features/donate.md), [contact](Features/contact.md), [apps](Features/apps.md),
  [iOS app](Features/ios-app.md), [Android app](Features/android-app.md),
  [Quran Study](Features/quran-study.md), [offline](Features/offline.md)

- Design: [artwork catalog](Design/ARTWORK_CATALOG.md) (generated)
