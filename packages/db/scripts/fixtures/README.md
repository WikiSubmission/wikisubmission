# Fixtures

`pnpm db load` and `pnpm db reset` load these local fixtures in name order, one transaction per
file. The numbered files in this folder load with or without a local content snapshot. Each
file can load twice without doubling a row.

- `010_accounts.sql`: a member, a contributor and a developer, for the Members page. Nobody can
  sign in as them.
- `020_runs.sql`: three runs of each worker, the newest failed. The AI index's runs feed the AI
  tab's charts and run pages; no dashboard tool reads the suggestion worker's runs today.
- `030_content_changes.sql`: empties the change log, whose rows describe content the snapshot
  replaced (replaying the migrations logs their prompt rewrites), then adds three synthetic
  edits.
- `040_community_reference.sql`: the one exception to synthetic: the areas of the world and the
  kinds of gathering, reference rows that are the same in production (which took them from this
  file), loaded only where the snapshot does not carry them yet.
- `070_whats_new.sql`: starting editions of What's New for the app's two latest versions, as
  drafts, written by hand from what those versions brought. Like `040`, not synthetic: production
  may take them from this file with `pnpm db prod:run`, where they stay drafts until published on
  the dashboard. Loaded only where the version has no edition yet.

Graphics have no fixture: a run's picture lives in production's `artwork` bucket, and a run
without one reads as a picture that failed to store.

The `sample/` files load only when there is no snapshot. They add placeholder text for each
chapter, with fuller examples for the first two. They also add three sample documents and a
small test image, a fictional community, a Library shelf and
recording, sample AI sources and a Graphics prompt. They also give the Daily reading a topic,
a passage with a study and a deck of cards, and a draft. The placeholder passages are written for
development and are not a Quran translation.
