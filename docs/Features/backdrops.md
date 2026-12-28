# Backdrops

A small set of brand backdrops that sit behind any context's content. Update this file in the same change that makes it stale.

## What it is

Three hairline backdrops and a library of drawn scenes, chosen by name. A Section with one can also ask to `fade`: the page ground under the veil tone, settling back into the page at the foot. Off by default; sections are flat. The Quran front page's title asks for it, and a Page header stands on the page ground with its backdrop drawn on it, unfaded, and runs into the content (`docs/Rules/design-system.md`).

- `meridians`: the globe, one drawing for the site and the app (`Globe.metal`): a sphere seen a little from above and leaning in from the corner, sixteen meridians and seven parallels in the accent hairline, each line strong where it faces the reader and faint where it runs behind. On the site every line is one ellipse cut at the limb into its near half and its far (`globeArcs`), still but for a slow drift; in the app it turns. In a scene, behind a centered title, it stands upright with only its near side drawn and its pole above the frame, so the lines run evenly under the words; in a band it leans in from the corner, seen through, past the trailing edge, and fades toward the title. The Apps link preview card draws the same arcs.
- `lattice`: the eight-pointed star of the classic tiling, two squares turned against each other on a square grid so the crosses form between, in the accent hairline, fading from the trailing edge in and thinning out toward the foot, with the fade where the section asks for one. It forms in once and does not move. No page takes it today.
- The drawings (`packages/ui/src/drawing.tsx`, named in `drawings.ts`): lit scenes in the accent, warmed with the amber where their light gathers, one to a room. Our own drawings, every shape broad, with no feature finer than a few points.
  - `canopy`: light sifting through leaves from the top trailing corner. Studio's front.
  - `shelves`: two shelves of books in a patch of window light. The rows fade at the sides.
    The Library.
  - `town`: a town on a slope at dusk, known by its windows: each house a soft block barely there, its own two or three windows across, about half lit, changing over a few seconds. The communities.
  - `lantern`: a lamp with a moving flame and a pool of light at its foot, in both appearances. Giving.
  - `echo`: three soft waves of sound drawing together and spreading apart. The glow around them
    reaches farther than the curves, which fade into the page at either end. Music and Media.
  - `dawn`: the sun rising over a short shoreline, with light between the banks. Practices.
  - `window`: a window's light slanting on a wall, crossed by the shade of leaves. Studio's
    shelves and albums; the app's Explore closes on it, in the work's own card (`AboutSection`).
  - `flourish`: broad folds of light that turn slowly. Near folds shade the ones behind them,
    and light catches along the long creases. The chat and shared conversations.

  Each drawing has a stage with its focus toward the trailing edge. Wide scenes can extend past a shallow header. WebGL2 draws the scene into a half-float target, then tints it in a second pass. On the dark page the scene glows in the accent, easing toward a ceiling so text stays readable. For the light page the scene records how far the color spreads and where the light is strongest. The color softens as it spreads out, and the strongest light lifts toward a pale highlight. In the town, light spills past each window and the walls recede. Amber is concentrated near the warmest highlights. The lantern, sound waves and sunrise fit inside the trailing side of the header in both appearances. The light version of the window fits there too. The town and canopy extend beyond the edge. It fades in over the tokens' `form` (600 ms) by the wall clock, on the site and in the app, draws at 30 frames a second only while on screen, mirrors where the page reads right to left, and Reduce Motion shows one settled frame. The canvas is made inside the effect: strict mode mounts twice, and a canvas React kept would come back with the first mount's lost context. A power of a number below zero is not defined in a shader and blanks the whole scene, so a square is written as one (`sq`). In a band a drawing fades toward the title and down into the page, as the globe does.
- `dots`: a field of dots in the faint `hairline-1` ink from the top leading corner, fading out before the far side. It does not move.

On the web, drawings prepare as they approach the screen. The entrance keeps its original
timing and the frame loop stops when the drawing leaves the screen.

## Where it lives

- `packages/ui/src/backdrop.tsx`: `Backdrop`, `BackdropKind`, and `BACKDROP_HOST` for a context that is not a Section.
- `packages/ui/src/styles.css`: the backdrop classes and the two keyframes (form and drift), named for the veil that first carried them.
- `packages/tokens/tokens.json`: colors `accent-wash` (the fade) and `veil-line` (the hairline), durations `form` and `drift`.
- iOS: `apps/ios/WikiSubmission/Design/Backdrop.swift` with the drawings' shader ported to Metal
  (`Drawing.metal`, the site's scenes line for line): `Backdrop(drawing:)` and `drawnHead`. The
  Quran opens on the flourish, as the chat does, the Library on the shelves, Communities on the town, Music on the
  echo in the rose, Practices on the dawn in the amber, the Donate sheet on the lantern, and
  the chat and SubmissionAI's cards on the flourish. The Library and Communities sections on
  Explore also use shelves and town, as the Library's does on the site's home; Communities there is
  a map of the world in points of light (`docs/Features/landing-page.md`). Explore opens on the meridians
  (`GlobeBackdrop`), a turning sphere drawn
  per pixel by `Globe.metal` on iOS and the shader in `Drawing.kt` on Android 13 and later. It is seen a little from above, each meridian bright on the near side and
  faint on the far, so the spin has a direction, with the lines at 1.6 times the site's strength.
  Both apps draw the globe at up to 30 frames a second. A turn takes two minutes. The globe
  eases up to 1.4 times that pace as the greeting appears, then settles back. Each side is
  sampled once per pixel. The slope of the sphere gives the lines their width, so they keep
  their weight as they move. The greeting reserves its full height from the first letter.
  The drawings keep moving as the page scrolls and stop when out of view.
- Web: the landing page's opening section carries the meridians; the Quran front page's title band (`apps/web/app/quran/_explore/hero.tsx`) carries the flourish, as a shared chat's header does, placed as a band with the fade; a `Page` header carries one when it names it (the Library the shelves, Communities the town, Donate the lantern, Music the echo, Practices the dawn, a shared chat and Scripture the flourish, the rest the meridians); a prophet's page opens on a band carrying the dots. The Apps link preview card (`apps/web/lib/meta/card.tsx`) draws the meridians as standalone SVG.

The app's onboarding has its own drawing. The welcome opens the door onto the passage. Later
scenes ease into each other. The light stays strongest above and toward the trailing edge so the
words stand clear (`docs/Features/ios-app.md`). Android draws the same scenes
(`OnboardingBackdrop.kt`); change one, change both.

## How it works

`<Page backdrop="...">` puts one behind the header as a `band` with the fade: a shallow strip,
where a figure (the meridians) stands past the trailing edge at three times the band's height,
centered on it, and fades toward the title and down into the page with the wash, as the Quran's
title band does. A Section's backdrop is a `scene` that fills it. Use `place="section-head"`
to keep it behind the start of a longer section. A title band can also be a Section, as on the
Quran's front page. `<Section backdrop="meridians">` makes the section a positioned, isolated,
clipped host and renders the backdrop behind the shell. Anywhere else, add `BACKDROP_HOST` to
the container and render `<Backdrop kind="..." />` as its first child.

On the web, the globe and the drawings hold still behind a sheet so the browser can reuse the blurred background. Motion resumes where it stopped when the sheet closes. A drawing in the sheet itself keeps moving.

The drawings are computed once at module load, so server and client markup match. The globe's SVG crops to its host and the lattice tiles it as a pattern; strokes use `non-scaling-stroke` so they stay one hairline wide at any size.

## What it stores

Nothing.

## What it touches

`Section` and `Page` in `packages/ui/src/shell.tsx`.

## Decisions

- 2026-12-10: At the owner's request, the Quran front opens on the flourish, the shared chat's
  drawing, on the site and in the app, in place of the canopy, which stays in the set unused.
