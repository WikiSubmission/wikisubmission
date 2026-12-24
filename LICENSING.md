# Licensing

WikiSubmission's code is under the GNU Affero General Public License. Scripture, artwork, sounds,
fonts, marks, and third-party code have separate terms.

## The code

WikiSubmission licenses its source under the [GNU AGPL, version 3 only](LICENSE). That covers
the web and iOS apps, shared packages, schema, scripts, configuration, and documentation. If you
modify the software and let people use that version over a network, offer those users its
Corresponding Source as required by Section 13. See [CONTRIBUTING.md](CONTRIBUTING.md) for the
additional grant that lets WikiSubmission distribute its iOS app through the App Store.

Third-party dependencies keep their own licenses. The drawn backdrops and the dotted field on
cards, on the web and in the iOS app, are WikiSubmission's own code, written without reference
to any other implementation.

## The scripture

The production database and its snapshots hold *Quran: The Final Testament*, translated by
Rashad Khalifa, along with its subtitles, footnotes, index, introduction, and appendices. The
translation, including quotations in the website copy and private editorial fixtures, remains under the
rights holder's terms. Consult the rights holder before republishing the translation.
[Edition copyright notice](https://www.masjidtucson.org/quran/devices/copyrightPage.html)

The original Arabic text is in the public domain. Fonts, typesetting, and the work of preparing
a particular edition can carry their own rights. The website also identifies the translations
it quotes from other scriptures.

## What the history holds

The original repository and its Git history stay private. A public copy of the code starts with
fresh history.

From 2026-09-12 to 2026-10-04, twenty versions of `packages/db/supabase/seed.sql.gz` carried a copy
of the content tables:

- the translation: `quran_chapters`, `quran_verses`, `quran_subtitles`, `quran_footnotes` and
  `quran_words` (before 2026-09-25 as `ws_quran_text`, `ws_quran_subtitles`,
  `ws_quran_footnotes`, `ws_quran_word_by_word`, `ws_quran_index`, `ws_quran_chapters` and
  `ws_quran_appendices`);
- the introduction and appendices: `quran_documents`, `quran_document_blocks` and
  `quran_document_figures`;
- newsletters: `newsletters` (earlier `ws_newsletters`);
- media and their transcripts: `media` (earlier `ws_media`);
- music metadata: `ws_music_albums`, `ws_music_artists`, `ws_music_categories` and
  `ws_music_tracks`;
- our own writing and configuration: `quran_overviews`, `ai_sources` and `artwork_prompts`.

The September data migration numbered 20260925090100 carried the introduction and appendices.
Two more, 20260925170000 and 20260925190000, held accounts of prophets and themes written with
an AI model from the library. WikiSubmission's own writing in them is covered by the AGPL where
WikiSubmission holds the rights. The translation, newsletters, transcripts, and music keep their
own terms throughout the history.

## The artwork and the figures

`packages/ui/assets/artwork/` and `packages/ui/assets/figures/` hold images generated with an AI
model from prompts written for this project. The artwork prompts are in
`packages/ui/assets/artwork/artwork.json` and `docs/Design/ARTWORK_CATALOG.md`. The owner reports
the fifteen figures were generated the same way before the catalog existed. Their prompts are
unrecorded.

These images are WikiSubmission's and are shown for transparency. All rights in them are
reserved: the license on the code does not extend to them, and no other license is granted.

The 153 images in `packages/ui/assets/covers/` were made in Canva from the prompts in
`docs/Design/COVERS.md`, as was the iOS Explore card's lantern illustration. WikiSubmission uses them on its owner's determination that it may. The 114 chapter covers are also
offered in Studio, free to use with credit, on the terms given there. The rest are licensed to no one
else.

The web device renders in `apps/web/components/renders/` show device artwork and are likewise
licensed to no one else.

## The graphics on the site

The graphics the dashboard's former Graphics tool drew, including the home page's belief
graphics, are stored in production and linked from the site. Its prompts are kept with the corresponding runs in the database.
Those graphics are outside the licenses in this document.

## The fonts

The Amiri Project Authors' Amiri Quran font in `apps/web/app/fonts/AmiriQuran-Regular.ttf`
is under the SIL Open Font License 1.1. Its notice is in `apps/web/app/fonts/Amiri-OFL.txt` and
ships with the font in the iOS bundle.

The web preview cards also use Inter. The PDF generator uses Inter, Noto Serif, Noto Naskh
Arabic, Noto Nastaliq Urdu, Noto Serif Bengali, and Noto Serif Tamil. These families come from
Fontsource under the SIL Open Font License 1.1. Keep their notices when distributing the font
files.

## The marks

WikiSubmission reserves its name and marks, including the logos, favicons, and iOS app icon.
Use your own name and marks for your fork to avoid suggesting WikiSubmission made or endorses it.

The App Store and Google Play badges and UptimeRobot's logo in `packages/ui/assets/badges/` are
their owners' marks, used as their owners' guidelines invite: the badges to link to the app, the
logo to credit the monitoring provider.
[Apple marketing guidelines](https://developer.apple.com/app-store/marketing/guidelines/)
· [UptimeRobot terms](https://uptimerobot.com/terms/)

The social icon paths used by the web and iOS apps come from
[Simple Icons](https://github.com/simple-icons/simple-icons) under CC0. The companies the icons
represent retain their trademarks.

## Notification sounds

The six iOS notification sounds in `apps/ios/WikiSubmission/Resources/Sounds/` have no
recorded source. WikiSubmission ships them on its owner's determination that it may. They are
licensed to no one else.

## Recordings, transcripts, and newsletters

Media transcripts, music, and newsletter archives remain under their creators' terms. Each
archive records its source.

## Contributing

By opening a pull request you agree to the terms in [CONTRIBUTING.md](CONTRIBUTING.md), which
include the grant that lets us keep shipping the iOS app on the App Store.
