# Covers

A draft standard and prompt kit for covers: poster cards with the subject painted into the
artwork and the words laid over it by the app, as Apple TV's top-ten rows are. First the 114
suras; the same standard serves the introduction, the appendices and anything else later. It
follows the house rules in `docs/Rules/artwork.md` (the look, people, nothing depicted of God,
messengers, prophets or angels, no text), and adds only what a cover needs.

## The standard

- **Family and name.** A new family, `cover`, under the naming standard:
  `cover-sura-2-1200x1600`, `cover-introduction-1200x1600`, `cover-appendix-19-1200x1600`, and
  later `cover-theme-mercy-1200x1600` or `cover-work-<slug>-1200x1600`. One cover a visual.
- **Shape.** Portrait 3:4, stored at 1200 by 1600 (WebP, about 150 KB) in
  `packages/ui/assets/covers/`, shown at the card radius (20); a card may crop it to another
  shape on screen, as a sura's poster does at 4:5 (the `chapter` aspect). The same file serves web and iOS. (Drafted as 2:3; Canva made the set at 3:4,
  and cropping would have cut the paintings' sides, so the set's shape became the standard.)
- **Art only.** The picture never carries words, numbers, letters or calligraphy. The app lays
  them over it: the name in the reader's language at the top leading corner, where a long one
  wraps, and the number large at the bottom trailing corner, as Apple TV's rank, over a dark
  fade the app draws. So one picture serves every language, and a renamed title never needs a
  new picture.
- **Room for the words.** The top 30 percent and the bottom trailing corner stay calm: open sky, water, sand, shadow, no detail that fights white type. The subject stands in the
  middle band, between 30 and 75 percent of the height.
- **A deep ground.** Every cover is dark enough at its top and foot for white type in light and
  dark appearance alike, as the tiles are now.
- **What it shows.** What the sura is about: its signature scene, story or sign, never a generic
  symbol that would suit any sura. A sura named by letters (T-H, Y-S, S, Q) is shown by its
  subject. Places, nature, objects and anonymous people seen from behind or far away; no faces, no
  messenger or prophet, no angel, no depiction of God, no religious symbols beyond what the scene
  needs.
- **One look across all 114.** One house style, said the same way in every prompt; variety comes
  from the subject and the palette, never from rewriting the style.
- **Palette.** Each cover leads with one of the house tones (graphite, violet, indigo, teal, sage,
  amber, rose, plum), given in its line below, so a row of covers reads as a set without two
  neighbors matching.

## In Canva

Use Magic Media (or Dream Lab) to make the image, Portrait, then:

1. Paste the prompt for the sura: its subject line from the table, then the house style below,
   in that order (the model weighs the start most). If Canva shortens a long prompt, keep the
   subject and the first two sentences of the house style.
2. Make four, keep the one whose subject is clearest and whose top corner and foot are calmest.
3. Check it against the rules: no text or numbers anywhere (models slip them in), no faces, no
   figure that could be read as a prophet, the subject in the middle band.
4. Download every page as PNG at its own size; the converter (one page a sura, in order) makes the 1200 by 1600 WebP and the name.
5. Drop the files in one folder; wiring them into the app comes after the set is approved, with
   the number and name drawn by code.

## The house style

Paste after the subject:

> Editorial illustration with a tactile hand-made finish: painted-paper layers and matte gouache
> for the large forms, dry colored pencil and a few crisp ink marks for detail. Warm directional
> light, deep colored shadows, subtle paper grain, a full mineral palette led by {tone}. Tall
> portrait poster. The subject sits in the middle of the frame; the top-left corner and the
> bottom third are calm, dark and simple. No text, no letters, no numbers, no logos, no
> signatures, no frames. No identifiable faces; any person is small, anonymous, from behind or far
> away. Not photoreal, not glossy, not cartoonish.

Replace `{tone}` with the line's tone, for example "deep indigo with lapis and parchment".

## The suras

| # | Title | Subject (paste first) | Tone |
|---|---|---|---|
| 1 | The Key | A single straight path running through a wide valley toward the rising sun, the first light opening the sky | amber |
| 2 | The Heifer | A golden-brown heifer standing alone in a quiet pasture at dusk | sage |
| 3 | The Amramites | A stone sanctuary alcove lit by an oil lamp, a bowl of out-of-season fruit set inside it | rose |
| 4 | The Women | Two anonymous women seen from far behind, walking through an olive grove at golden hour | plum |
| 5 | The Feast | A long table spread with bread, fish and fruit beneath a shaft of light falling from the sky | amber |
| 6 | The Livestock | Sheep and camels grazing across a broad hillside at morning | sage |
| 7 | The Purgatory | A high narrow ridge between a lush garden valley on one side and a dark smoldering chasm on the other | violet |
| 8 | The Spoils of War | The wells of Badr at dawn after the battle, quiet dunes, a few dropped shields half in the sand | graphite |
| 9 | Ultimatum | A sealed parchment proclamation on a stone ledge at the edge of a desert, heat shimmering beyond | graphite |
| 10 | Jonah | A vast whale gliding beneath a small wooden boat on a dark stormy sea | teal |
| 11 | Hood | A fierce sandstorm sweeping over the towering columns of an ancient desert city | amber |
| 12 | Joseph | The sun, the moon and eleven stars bowing low over a desert at night | indigo |
| 13 | The Thunder | Thunderclouds splitting with lightning over a rain-soaked valley | indigo |
| 14 | Abraham | A good tree with roots deep in the ground and branches reaching into the sky, laden with fruit | sage |
| 15 | The Hijr Valley | Tombs and dwellings carved into sandstone cliffs at sunset, empty and silent | rose |
| 16 | The Bee | Honeybees among wild mountain flowers, honeycomb glowing in a rock crevice | amber |
| 17 | The Children of Israel | A path of light crossing a desert under a vast starry night sky | indigo |
| 18 | The Cave | The mouth of a mountain cave, a dog resting at its entrance, sunlight passing beside it | graphite |
| 19 | Mary | A lone date palm heavy with fresh dates beside a small stream in a desolate valley | rose |
| 20 | T-H | A fire glowing on a dark mountainside in a sacred valley at night, a staff resting on the rocks below | amber |
| 21 | The Prophets | A great bonfire whose flames are softening into cool blossoms and gentle light | rose |
| 22 | The Pilgrimage | Pilgrims in white seen from far above, walking across a vast plain toward mountains at dawn | sage |
| 23 | The Believers | A quiet room before dawn: a prayer rug, a small lamp and a window opening onto the morning | teal |
| 24 | The Light | A glass lamp in a wall niche, shining like a brilliant star, fed by the oil of an olive tree | amber |
| 25 | The Statute Book | An open book of law on a stone lectern, a beam of light dividing light from shadow across it | graphite |
| 26 | The Poets | Scattered quills and loose papers drifting through a deep valley at dusk | plum |
| 27 | The Ant | A colony of ants on a sunlit valley floor, the banners of a great army small on the ridge above | sage |
| 28 | The History | A reed basket floating among river reeds at dawn | teal |
| 29 | The Spider | A spider's web stretched between dry branches, glistening, fragile against the wind | graphite |
| 30 | The Romans | Roman legion standards on a hilltop at dawn after a long campaign | violet |
| 31 | Luqmaan | A father and son seen from behind, sitting together on a hill at sunset | amber |
| 32 | Prostration | A field of wheat bowing low in the wind beneath a vast sky | sage |
| 33 | The Parties | A long trench dug around a city, tents of a besieging army beyond, a fierce wind tearing them loose | graphite |
| 34 | Sheba | A great ancient dam bursting, gardens on both sides of the valley swept by the flood | teal |
| 35 | Initiator | The heavens and the earth at their beginning: light breaking across a vast sky over newborn oceans | violet |
| 36 | Y-S | A laden ship crossing a calm sea at night beneath the moon in its phases | indigo |
| 37 | The Arrangers | Rows upon rows of stars arranged in perfect ranks across the night sky | indigo |
| 38 | S | Fine horses standing in a stable yard at sunset | rose |
| 39 | The Throngs | Great throngs of tiny figures crossing a wide plain toward a radiant open gate | violet |
| 40 | Forgiver | A tall brick tower of ancient Egypt rising into a stormy sky | amber |
| 41 | Detailed | Mountains firmly set over the earth, rain-laden valleys and seven layered skies above | teal |
| 42 | Consultation | A quiet courtyard with a circle of floor cushions around a single lamp | plum |
| 43 | The Ornaments | Gold ornaments and silver stairs in an opulent, empty palace hall | amber |
| 44 | The Smoke | A thick smoke covering the sky above a city | graphite |
| 45 | The Kneeling | A dusky plain where countless small figures kneel in the far distance | plum |
| 46 | The Dunes | Sweeping red sand dunes under a dark cloud bank rolling in | rose |
| 47 | Muhammed | A garden crossed by four rivers of water, milk, honey and wine | sage |
| 48 | Victory | A single great tree on an open plain in clear light | sage |
| 49 | The Walls | A calm courtyard before closed private doors set in high walls | plum |
| 50 | Q | Tall date palms heavy with stacked fruit beneath firmly set mountains | sage |
| 51 | Driver of the Winds | Winds driving dust and heavy rain clouds across the sea | teal |
| 52 | Mount Sinai | Mount Sinai at dawn, an unrolled scroll on a rock in the foreground | amber |
| 53 | The Stars | A falling star streaking across a desert night sky | indigo |
| 54 | The Moon | A fragment of grey lunar rock resting on a plain surface in soft light, the full moon and a small blue Earth beyond it in a dark sky (the moon's pieces brought to Earth in 1969, Dr. Khalifa's reading of 54:1; never the moon cut in two) | indigo |
| 55 | The Gracious | Two seas meeting with a barrier between them, pearls and coral beneath the surface | teal |
| 56 | The Inevitable | A shaded garden of thornless lote trees beside running water | sage |
| 57 | Iron | Glowing molten iron and forged tools in a dark forge | graphite |
| 58 | The Debate | Two cushions facing each other in a quiet room, light falling through a window | plum |
| 59 | The Exodus | Fortified houses abandoned, a caravan leaving them across the plain | amber |
| 60 | The Test | A lone traveler seen from behind arriving at a city gate at dusk | rose |
| 61 | The Column | A solid wall of interlocking stones standing as one | graphite |
| 62 | Friday | A market square emptying at noon as people walk away toward the call to prayer | amber |
| 63 | The Hypocrites | Hollow timber beams propped against a wall, impressive and empty | graphite |
| 64 | Mutual Blaming | A balance scale standing on an empty plain at dusk | violet |
| 65 | Divorce | A house at dusk with one window lit and a calm, waiting road | plum |
| 66 | Prohibition | A single honey jar with its lid closed on a plain table | amber |
| 67 | Kingship | Seven layered heavens, the nearest adorned with stars like lamps | indigo |
| 68 | The Pen | An old reed pen and inkwell resting on parchment | graphite |
| 69 | Incontestable | Uprooted hollow palm trunks scattered after a howling wind | rose |
| 70 | The Heights | A stairway of ascent rising into a luminous sky | violet |
| 71 | Noah | A great ark riding mountain-high waves under a storm | teal |
| 72 | Jinns | A night sky filled with shooting stars like watchful guards | indigo |
| 73 | Cloaked | A cloak laid by a small lamp in a quiet room at night | plum |
| 74 | The Hidden Secret | Nineteen points of light forming a precise pattern in a dark sky | violet |
| 75 | Resurrection | The sun and the moon brought together in the sky over a desolate landscape | rose |
| 76 | The Human | A silver cup beside a fountain in a calm garden | sage |
| 77 | Dispatched | Huge sparks like towers falling across a dark sky | graphite |
| 78 | The Event | Mountains standing like pegs over a wide land, rain streaming from heavy clouds | teal |
| 79 | The Snatchers | The earth spread out with springs and pasture beneath a night sky | sage |
| 80 | He Frowned | Grain, grapes, olives, palms and orchards in rich abundance | sage |
| 81 | The Rolling | The sun rolled up, stars falling, seas set ablaze | rose |
| 82 | The Shattering | The sky shattering like glass, planets scattered into the dark | violet |
| 83 | The Cheaters | A merchant's balance scale with tampered weights on a market stall | amber |
| 84 | The Rupture | The sky splitting open at twilight with a deep red glow | rose |
| 85 | The Galaxies | Spiral galaxies across deep space | indigo |
| 86 | The Bright Star | A single piercing bright star in a deep night sky | indigo |
| 87 | The Most High | Green pasture turning to dark stubble across a hillside | sage |
| 88 | Overwhelming | A camel in a vast desert beneath a raised sky and distant mountains | amber |
| 89 | Dawn | The first light of dawn breaking over the desert | amber |
| 90 | The Town | An ancient town in a valley seen from a steep path above it | rose |
| 91 | The Sun | The sun blazing over the sea, the moon following close behind it | amber |
| 92 | The Night | A landscape half covered by night and half revealed by day | indigo |
| 93 | The Forenoon | Warm late-morning light falling into a quiet courtyard | amber |
| 94 | Cooling the Temper | A calm breeze through an open window, a heavy load set down on the floor | teal |
| 95 | The Fig | A fig tree and an olive tree beside Mount Sinai | sage |
| 96 | The Embryo | An open book and a reed pen in a mountain cave at night | graphite |
| 97 | The Destiny | A vast calm starlit night over the desert, peace until the dawn | indigo |
| 98 | The Proof | A pure open scroll resting in clear light | teal |
| 99 | The Quake | The earth quaking, cracked ground throwing out what it holds | rose |
| 100 | The Gallopers | Horses galloping at dawn, striking sparks and raising dust | amber |
| 101 | The Shocker | People scattered like moths and mountains like fluffed wool | violet |
| 102 | Hoarding | Heaps of coins beside rows of graves at dusk | graphite |
| 103 | The Afternoon | An hourglass in late afternoon light | amber |
| 104 | The Backbiter | A miser's stacked coins before towering columns of fire | rose |
| 105 | The Elephant | An elephant and flocks of birds over a desert army | amber |
| 106 | Quraish Tribe | A caravan crossing the desert, the winter and summer journeys | amber |
| 107 | Charity | A plain clay bowl and a cup offered at an open door | sage |
| 108 | Bounty | A vast abundant river glittering through a garden | teal |
| 109 | The Disbelievers | Two paths diverging across an open landscape | plum |
| 110 | Triumph | Crowds of tiny figures streaming through a city gate | amber |
| 111 | Thorns | A rope of twisted palm fiber, thorns and firewood on dark ground | graphite |
| 112 | Absoluteness | A single unbroken horizon at dawn, perfectly still | violet |
| 113 | Daybreak | First light breaking over darkness, a knotted rope coming undone | amber |
| 114 | People | A city of lights at night seen from above, its streets quiet | indigo |

## In the apps

`pnpm covers` (`scripts/covers.mjs`) writes the typed map `packages/ui/src/covers.gen.ts` from the
folder, which the web imports as `@ws/ui/covers` (`cover("sura", 2)`); `pnpm check` fails when a
cover is added without it. The iOS app bundles the folder as it is (`apps/ios/project.yml`),
decoding each cover at the size it is shown. A sura, the introduction and an appendix are rows in
their lists and shelves, the cover cropped to a 44 square after the number (the web's `Row` with
`artwork`, the app's `CoverThumb`), and the cover whole at the head of its own page (`CoverHead`
in both). The poster, the cover filling a card with the name over it (`CoverLink`, the app's
`Poster`), stays for the cards that still use it. A visual without a cover keeps its plain tile.
A new cover is a file in the folder and `pnpm covers`.

## The introduction and the appendices

Named `cover-introduction-1200x1600` and `cover-appendix-<n>-1200x1600`, made and checked as the
suras' were, with the same house style. Each shows what the document argues, never a person.

The set stands in `packages/ui/assets/covers` (39 files: the introduction and appendices 1 to 38),
made in Canva from the lines below, one image a document, and converted from the design's PNG pages
to 1200 by 1600 WebP at quality 80. The Quran front's Appendices row and the app's draw them by
key, so no code changed.

| Document | Title | Subject (paste first) | Tone |
|---|---|---|---|
| Introduction | Introduction | A great book lying open in a desert at dawn, its pages catching the first light | amber |
| Appendix 1 | One of the Great Miracles | A precise lattice of interlocking geometry with nineteen-fold symmetry, glowing over an old closed manuscript | violet |
| Appendix 2 | God's Messenger of the Covenant | A covenant scroll bound with cord on a rock in a desert at dawn, tall saguaro cacti beyond | amber |
| Appendix 3 | We Made the Quran Easy | A small wooden reading stand holding an open book in soft morning light, a quiet room around it | sage |
| Appendix 4 | Why Was the Quran Revealed in Arabic? | The Arabian peninsula seen from high above at dawn, its deserts, coasts and trade routes | amber |
| Appendix 5 | Heaven and Hell | A garden of rivers in soft light seen through a high arch, far below it a smoldering dark valley | violet |
| Appendix 6 | Greatness of God | The Earth as a tiny blue point among countless galaxies across deep space | indigo |
| Appendix 7 | Why Were We Created? | A fork in a mountain path at twilight, one way climbing toward light, the other descending into shadow | plum |
| Appendix 8 | The Myth of Intercession | A lone figure seen from far behind, standing alone on a vast empty plain under a wide sky | graphite |
| Appendix 9 | Abraham: Original Messenger of Submission | The stone foundations of an ancient house being raised in a desert valley, ropes and tools beside them | amber |
| Appendix 10 | God's Usage of the Plural Tense | Countless instruments arranged in their places in a vast empty hall, ready as one | violet |
| Appendix 11 | The Day of Resurrection | A wide flattened plain flooded with light from above, the mountains gone | rose |
| Appendix 12 | Role of the Prophet Muhammad | A messenger's leather satchel with a sealed scroll resting on a desert road | amber |
| Appendix 13 | The First Pillar of Submission | A single tall standing stone alone on a vast plain at dawn | sage |
| Appendix 14 | Predestination | A great river delta seen from far above, every branch of it visible at once | teal |
| Appendix 15 | Religious Duties: Gift from God | A prayer rug, a bowl of dates set out for sunset and a small charity purse in warm light | amber |
| Appendix 16 | Dietary Prohibition | A plain table of wholesome food: bread, fish, grapes and olives in warm light | sage |
| Appendix 17 | Death | A small lamp going gently out beside an open window at night, the stars beyond | indigo |
| Appendix 18 | Quran is All You Need | A single book standing alone on an otherwise empty shelf in soft light | teal |
| Appendix 19 | Hadith and Sunna: Satanic Innovations | Stacks of heavy worn books crowding around a single small clean book and casting their shadows over it | graphite |
| Appendix 20 | Quran: Unlike Any Other Book | One book giving off a soft light among long shelves of ordinary books | violet |
| Appendix 21 | Satan: Fallen Angel | A single ember falling from a bright sky into darkness | rose |
| Appendix 22 | Jesus | An olive grove at dusk by a quiet lake, a carpenter's tools resting on a wooden bench | sage |
| Appendix 23 | Chronological Order of Revelation | Loose parchment leaves being laid out in one long ordered line across a wide table | amber |
| Appendix 24 | Two False Verses Removed from the Quran | Two loose parchment leaves set apart from a bound book under a lamp | graphite |
| Appendix 25 | End of the World | An hourglass running low on a stone ledge against a darkening evening sky | rose |
| Appendix 26 | The Three Messengers of Islam | Three oil lamps in a row in a stone niche, each lit from the one before it | amber |
| Appendix 27 | Who Is Your God? | Gold coins, a crown and a full purse set on pedestals in an empty hall, as if worshipped | plum |
| Appendix 28 | Muhammad Wrote God's Revelations With His Own Hand | A reed pen and an inkwell beside a freshly rolled scroll in lamplight | graphite |
| Appendix 29 | The Missing Basmalah | A long colonnade of identical niches each holding one lamp, one niche dark and a later one holding two | violet |
| Appendix 30 | Polygamy | Two rings beside a balance scale on a plain table | plum |
| Appendix 31 | Evolution: A Divinely Guided Process | A spiral fossil shell in layers of rock, life rising from water to land in the distance | teal |
| Appendix 32 | The Crucial Age of 40 | A tree's cut cross-section in warm light showing forty growth rings | amber |
| Appendix 33 | Why Did God Send a Messenger Now? | A lone beacon fire lit on a hill above a modern city at night | rose |
| Appendix 34 | Virginity/Chastity: A Trait of the True Believers | A single white lily in a walled garden | sage |
| Appendix 35 | Drugs & Alcohol | An empty wine glass on its side beside a clear glass of water | teal |
| Appendix 36 | What Price A Great Nation | A well-ordered city with gardens and fields at dawn, seen from a hill | sage |
| Appendix 37 | Criminal Justice in Islam | A balance scale on a stone court step beside an unrolled pardon | graphite |
| Appendix 38 | The Creator's Signature | The spiral of a nautilus shell in precise detail, like a signature in nature | indigo |
