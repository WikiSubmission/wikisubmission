# @ws/site

The one description of what WikiSubmission is made of and where it lives.

Every group, link, label, description and social handle is defined here once. The navbar, the
footer, the landing page, the sitemap, and anything built later read this module. Nothing
hardcodes a link list.

Every link says its `status`. A link that is not built yet carries `status: "planned"` and is
shown nowhere until it is live, never as a dead link; one without a status is a type error, so
none ships live by omission. `isLive(link)` is the check, and `liveGroups` is the groups as the
navbar and the footer show them: live links alone, and a group with nothing live left out.

`site.url` is the public origin, used for canonical links and the sitemap. A staging host does
not change it. `site.repository` is this repository and `site.artwork` the production bucket of
kept pictures; pages build their links from them. `site.repositoryPublic` is false while the
repository is private, and nothing links into it until it is true.

`site.tagline`, `site.summary`, `site.logo` and `site.handles` are what search engines and link
previews read by default. `@ws/site/meta` builds from them: `describe(text, max)` for a clean,
bounded description, and the `Organization`, `WebSite` and `BreadcrumbList` JSON-LD. The web app
turns these into tags in `apps/web/lib/meta`. `describe` takes plain text: a work's own marks,
such as the Quran's footnote mark, are removed by its package (`plain`, `stripSentinels` in
`@ws/quran`) before the text arrives here.
