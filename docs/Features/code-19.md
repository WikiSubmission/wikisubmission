# Code 19

A plan for a public record of Code 19, an interactive Quran Atlas and a way to study, repeat
and extend the research with SubmissionAI. Update this file in the same change that makes it stale.

**Status** Proposed. The site and apps do not ship these screens, tables or tools. The matrix
and Atlas prototypes used a separate Arabic edition. Repeat the counts against WikiSubmission's
text before attributing any result to it.

**Start with the whole Quran.** Open the book at 114 suras, move into its first verse and
let a single word lead back to every place it occurs. Keep the Arabic source visible. The
sura and verse index gives us a place to start while research into the text continues.

- [The opening journey](#the-opening-journey)
- [Arabic sources and reconstruction](#arabic-sources-and-reconstruction)
- [Architecture and ownership](#where-it-lives)
- [The Atlas and the reader](#the-atlas-and-the-reader)
- [Counting and independent research](#counting-and-independent-research)
- [SubmissionAI and the curriculum](#submissionai-and-the-curriculum)
- [Community contributions](#community-contributions)
- [Data model](#what-it-stores)
- [Platform and publication checks](#what-it-touches)
- [Build order](#build-order)
- [Decisions still needed](#decisions-still-needed)

## What it is

A reader who has heard of Code 19 should be able to follow the original argument, open the
Arabic and repeat a count without an account, a model or a programming language. A researcher
should be able to ask what would change under a different rule, keep the whole investigation
and give someone else enough information to check it. A teacher should be able to show exactly
where a number comes from and resume a lesson after a question takes it elsewhere.

Readers can reach the same finding from four places.

| Place | The reader's question | What opens |
| --- | --- | --- |
| Discover | Where can I see 19? | A guided walk from the whole Quran into its opening verse. The history of the discovery is available at each stop. |
| Explore | What is this connected to? | The Atlas, centered on a verse, word, letter, number, finding, source or researcher |
| Findings | Can I check this? | A permanent page with the statement, credits, evidence, method, results, objections, replies and revision history |
| Research | What if I change the question? | A copy of a method with editable choices, comparison, notes, export and a way to submit a branch |

A visitor can ask SubmissionAI from any of these places. Reading and repeating published work
stay available when chat is unavailable. The result of a calculation, the interpretation in a
source and the conclusion a reader draws can appear together. Name each one clearly.

### The opening journey

Keep the whole book in sight as the reader moves closer. Each stop answers one question.
Carry something visible from that answer into the next question. Show the counted objects
before arranging them into groups of 19. Give the reader a way to undo the grouping.

| Stop | What the reader sees | How the story continues |
| --- | --- | --- |
| 1. The book | All 114 suras in order. Group them into six sets of 19. Both selections agree. | Unfold each sura into its numbered verses. Where do the openings belong? |
| 2. The verses | In the count in [Appendix 1](https://www.masjidtucson.org/quran/appendices/appendix1verify.html), 6,234 numbered verses plus 112 unnumbered openings give 6,346, or 19 × 334. Show 6,236 + 112 = 6,348 alongside it with 9:128 and 9:129 included. | Pick out 1:1. The first Basmalah already has a verse number. |
| 3. The first verse | Keep the Arabic joined. Mark the letters in reading order, grouped under the four words. The groups of 3, 4, 6 and 6 total 19. | Select any word. How often does it occur across the book? |
| 4. The four words | Keep 1:1 in view as matches light up across the original 114 suras. Each word has its own definition and list of matches. | Follow the second word, Allah, into a verse where it occurs twice. |
| 5. One word across the Quran | In 2:20 two occurrences contribute one verse and 20 to the sum. Follow the 2,698 matches in the Appendix 1 selection to 1,820 verse rows in the provisional recount and a sum of 118,123 (19 × 6,217). | Which of these occurrences fall between the first and last Quranic initials? |
| 6. The initials | Mark 2:1 and 68:1 on the same distribution. Appendix 1 reports 2,641 occurrences inside this span and 57 outside. Reveal the 29 initialed suras. | Select Qaf from the initials, identify 42 and 50 before counting, then compare Sura 14. |

**The opening is the way back.** From the 112 unnumbered openings, follow the whole phrase
instead of its words. Add 1:1 and the occurrence inside 27:30 to reach 114 Basmalahs. Show
the empty opening at Sura 9 and both occurrences in Sura 27. Select 9 through 27 inclusively,
then sum their numbers. These are 19 suras and a sum of 342. Return to the same 114 suras
with a new understanding of what the marks mean.

#### Four words, three questions

Use [Beyond Probability, Table 6](https://www.masjidtucson.org/publications/books/bp/bp.pdf#page=26)
for letters and numerical values and [Table 8](https://www.masjidtucson.org/publications/books/bp/bp.pdf#page=40)
for reported frequencies. Reveal one column at a time. These are source figures to audit.

| Word in 1:1 | Written letters | Gematrical value | Reported occurrences across the Quran |
| --- | ---: | ---: | ---: |
| Bism | 3 | 102 | Ism, 19 × 1 |
| Allah | 4 | 66 | 19 × 142 = 2,698 |
| Al-Rahman | 6 | 329 | 19 × 3 = 57 |
| Al-Raheem | 6 | 289 | 19 × 6 = 114 |

For the first word, show why the source counts Ism and let the reader compare the actual
forms with Table 9. A literal search for Bism answers a different question. Audit prefixes,
inflections, included openings and exclusions separately for each word. Keep the source
total visible beside an unresolved recount. Never tune a rule to make the totals agree.

A reader can open the values under Allah and see 1 + 30 + 30 + 5 = 66. This is a property
of the four letters under a named table. It is separate from their count and the frequency
of the word. Keep this branch optional until the reader asks how letter values work.

**Release boundary.** The first public walk covers stops 1 through 3 and the path back through
Suras 9 and 27. Include source links, comparisons, an accessible table, independent review and
a reproducible export. Open each word study as its method is reviewed. Keep Qaf as an early
calculator test and a later public lesson. A visitor arriving directly at any finding can
start there. Keep every published stop readable without chat.

## Where it lives

Keep one system of record in self-hosted Supabase. A graph here means related Postgres rows with
named links. An editor can see a tree of branches while a researcher can follow the same finding
from several starting points. Use the existing Library, Postgres and Deno services throughout.

```mermaid
flowchart TD
    A[Arabic edition and counting rules] --> C[Calculator]
    M[Versioned method] --> C
    C --> R[Result and source positions]
    L[Library work and exact location] --> F[Finding revision]
    R --> F
    F --> P[Reviewed public finding]
    P --> W[Web and native Atlas]
    P --> T[Approved lesson]
    T --> S[SubmissionAI]
    S -->|Request a calculation| C
    R -->|Values and diagram data| S
    W -->|Branch| D[Private investigation]
    D -->|Submit for review| F
```

| Existing boundary | Proposed responsibility |
| --- | --- |
| `packages/quran` | Typed reads, verse and word locations, source references, and the mapping between a research edition and the reader. Keep the reader's shipped verse rules intact. |
| `packages/db` | Additive migrations, generated types, access policies, revision and publication functions, test fixtures and typed reads. Use Supabase Storage for retained inputs and exports with access rules. |
| `packages/db/supabase/functions/_shared/` | One pure TypeScript calculation module, free of network, model, environment and database access. Make the same implementation available to the web through a package export. Deno must be able to import it inside the existing image. |
| `packages/db/supabase/functions/_shared/contract/` | Versioned requests, methods, results, evidence locations, diagram descriptions, errors and client capabilities. Keep model instructions and limits in the existing editable prompt and settings system. |
| `packages/db/supabase/functions/ai/` | Bounded calculation requests without model use, chat tools, teaching and retrieval. Reuse the existing service, indexer, caller checks and spend controls. |
| `packages/site` and `apps/web/lib/meta/` | Navigation, supported app links, canonical addresses, previews, structured data and sitemaps. |
| `apps/web` | Routes, public server-rendered pages, Atlas navigation, research workspace and dashboard. Use shared controls from `packages/ui` and the existing `packages/reader` surfaces for scripture. |
| `apps/ios` and `apps/android` | Native reader entry points, finding and lesson screens, diagrams, progress and links. Both read the same results and can open a larger investigation on the web. |

### One result from question to screen

1. A reader, editor or model chooses a subject and a method. Resolve the subject to stable
   identifiers. The caller's scope controls which works, editions and private records can be used.
2. Validate the method and estimate its size before reading the data. Fetch the named, complete
   input revision. Refuse an incomplete selection with the missing references.
3. The calculator returns exact values, intermediate steps and source positions. A browser
   worker may run small previews. For a published or shared result the service runs the same
   method against the retained input. Client totals carry no authority.
4. Store the result with its inputs and calculation version. A diagram reads fields from this
   result. The finding page, chat, export and native views all use its identifier.
5. A new condition produces a new run. Compare it with its parent before saving or submitting.
   A saved link keeps the original conditions even after a newer method is published.

A manual calculation can use the existing Deno service without calling a provider or spending
a chat allowance. Precompute reviewed examples. Cache public results by input digest, method
digest and calculator version. Recheck current visibility before serving a cached result.
Keep private runs separate by owner. Set bounds for work, memory, output digits, elapsed time
and concurrent requests. Support cancellation and return a smaller suggested scope when a
limit is reached. Defer large searches until an existing scheduled task can carry them safely.

### Proposed addresses

| Address | Purpose |
| --- | --- |
| `/code-19` and `/code-19/discovery` | Introduction and documented history |
| `/code-19/explore` | Atlas with a shareable focus and view |
| `/code-19/findings` and `/code-19/findings/<slug>` | Catalog and current reviewed finding |
| `/code-19/findings/<slug>/revisions/<number>` | Dated, citable version with its original inputs and any later correction |
| `/code-19/topics/<slug>` | A reviewed path through a subject |
| `/code-19/learn/<slug>` | Course, current lesson and return point |
| `/code-19/research` | Private workspace, saved investigations and submissions |
| `/code-19/methodology` and `/code-19/data` | Counting conventions, editions, calculator versions and reproducible downloads |
| `/dashboard/contributor/code-19` | Proposed editorial queue, methods, credits, courses and checks |

A finding has one stable identity across languages, topics and revisions. Use the current page
for ordinary sharing and the version address for a citation. A research link contains only a
public selection or an explicitly shared record. Private notes, prompts, names and progress
stay out of URLs. A change of focus should add a useful Back step. Panning and zooming should
leave history alone.

## How it works

### The Atlas and the reader

Separate **where we are** from **what we measure**. Zoom from Quran to sura, passage, verse,
word and written letter. A sentence may cross a verse boundary or share a verse with another
sentence. Record reviewed sentence spans as a separate layer, with their language and source.
The next step inside a letter reveals its numerical value and the table that assigned it.
Moving from one word to its occurrences changes scope back to the whole book.

Keep a small orientation view, the selected text, the current question and one next step.
Name the link a reader is about to follow. “Where else?” expands the selection, “What makes
up this total?” opens its parts, and “How was this discovered?” opens the dated evidence.
Group other paths by question. A shared number alone never decides which path comes next.
For example, the 57 outside the initials and the 57 Qafs in Sura 50 count different things.

The active subject occupies the center. Its closest connections surround it, each labeled with
the reason it is there. A second level shows where each path leads. Keep the screen readable
by expanding only the branch selected. A list beside the map exposes every connection, including
the ones omitted from a crowded view. A sampled view always says how many items it shows.

**An unexpected path.** From 80:17 follow the first word to the same spelling in 74:20,
then read 74:30 and 74:31. Open 19, inspect Qafs in verses numbered 19 and return to 80:17.
Label a spelling match, a nearby verse and a cited finding distinctly.

**A research path.** Inspect the initials in 42:2. Include the unnumbered opening. Locate
the extra Sin, then try the same rule on Ha Mim. Keep each choice until the reader changes
it or deliberately restores the published method.

| View | Interaction and evidence |
| --- | --- |
| Whole Quran | A ring or grid with one entry per sura. The ring starts at 1 and runs clockwise. Name the measure, units, order and scale. A tap or keyboard selection opens the sura. |
| Matrix | Cross suras with letters, words or properties. A cell opens its count. Sort, filter, pin a comparison and restore Quran order. A layout of six rows of 19 is a display choice. |
| Connections | Show shared initials, matching counts, exact words, roots, method dependencies, citations and challenges. Select a link to read its explanation, rule and credit. |
| Sura and verse | Show the distribution by verse, including zeroes and openings. Move through matches in reading order. Keep the selected verse visible in the original reader. |
| Word and letter | Preserve joined Arabic and its marks. Selecting a written letter shows its position, the word, verse and count. Offer exact spelling, normalized form and root as separate questions. |
| Research history | Follow a source, researcher or correction through related revisions. A timeline distinguishes discovery, publication, reproduction and later interpretation. |

Switching between structure, language, mathematics, history, research and people preserves the
selection. Preserve the visited path, pins, edition and counting choices when a person opens a
source or a chat. Let them return one step, reopen a previous branch or start over. A shared
path names the stops and relationships, so it survives a layout change. Position alone never
defines a connection.

**On the web** the map has room to move with the inspector beside it. On a narrow screen,
the inspector opens in a sheet and the most relevant connections remain available as rows.
Keep the selected item still while loading its neighbors. Give groups stable positions and
animate the change of focus only when motion is welcome. Fetch adjacent records on demand,
page large lists, and compute the layout away from input handling. A slow connection should
still leave the current evidence readable.

**On iOS and Android** enter from Explore, a verse or root sheet, an appendix, a finding link
or a chat. A reader can go from 50:1 to Qaf and back without losing reading position, languages
or recitation. Use native navigation, selection, sharing and dismissal. Start with the same
focused neighborhood, list, diagrams and saved paths on both phones. Keep wide comparisons,
large experiment setup and staff publishing on the web initially, where the evidence fits
beside the controls. Open the same saved run in the browser. Revisit that division after
observing people use it on a phone.

**Visual rules.** Scripture keeps the reader's Arabic type and direction. Interface type,
spacing, surfaces and focus follow the [design system](../Rules/design-system.md) and
[primitives](../Rules/primitives.md). Use quiet lines, labels and shapes to distinguish
relationships. Reserve the accent for the active path and leading action. Avoid an animated
background or a wall of diagram controls. Use the same components in lessons, chat and findings.

**Access and failure states.** Provide a table or ordered list and a short statement of the
result for every diagram. Include focus order, keyboard movement, explicit zoom controls,
screen reader names, large type, reduced motion, both appearances and right-to-left layout.
Use the existing loading, empty, offline and retry states. Distinguish zero matches, a missing
edition, an incomplete calculation, a superseded result and a withdrawn source. A diagram
that cannot load leaves the text, method and accessible values available.

### Counting and independent research

#### Arabic sources and reconstruction

Treat the verse index and the choice of Arabic text as separate research problems. Keep
the existing reader index and a comparison index including 9:128 and 9:129. Map references
between them. Within each index compare manuscript evidence, printed editions and digital
transcriptions without replacing the underlying references.

Start with a familiar reading. Identify the transmission, printing, numbering system and
digital file separately. For example, the [1924 Cairo edition](https://corpuscoranicum.de/en/verse-navigator/sura/5/verse/1/print)
uses Hafs from Asim and Kufan numbering. A digital file needs its own provenance before we
call it a transcription of that printing. The choice of reference Arabic remains open.

For each candidate check coverage, provenance, fidelity to page images, treatment of marks,
transcription history, independent review and redistribution rights. Compare difficult
passages and a sample across the whole book before choosing a default. Keep multiple readings
available. A count that survives across them is worth showing early.

At a disputed position, put the image where permitted, exact transcription, consonantal
outline, pointing and vocalization beside each other. Record the collection, shelfmark,
folio, line, hand or correction, transcriber and uncertainty. Distinguish an illegible or
missing passage from an observed omission. Track related copies. Consult [manuscript records](https://corpuscoranicum.de/en/manuscripts)
and [reported readings](https://corpuscoranicum.de/en/variants) as distinct evidence.

**Can the numbers help recover a reading?** Test this in a research branch. Hide a known
letter, freeze the surrounding text, admissible alternatives and constraints, then see which
readings survive. Report all candidates, including ties or no solution. A count may constrain
how many letters are missing without locating them. Test on unseen passages and independent
evidence. Keep the constraints used to generate a reading out of its independent checks.
Label unattested proposals as conjectures. A numerical fit alone cannot establish what a
manuscript says or change the reader.

#### Preparing an edition for counting

- Read the original Arabic, plain Arabic and word analysis from the Quran tables. Treat each
  as a distinct input. A translation, heading or footnote contributes only when explicitly
  selected for that kind of study.
- Capture an immutable edition from one consistent revision. Record the source, attribution,
  use and redistribution terms, ordered verse keys, opening policy, canonical encoding, digest
  and date. Retain the exact bytes privately where permitted. A digest alone cannot reproduce
  a result. A public export can instead provide a permitted source and a digest to check.
- Validate completeness against that edition's manifest, including gaps, duplicates and
  ordering. A partial local fixture can test a method but cannot attest to a whole Quran count.
  A PDF edition hash covers typesetting too. Use a separate digest of the research inputs.
- Give each research verse an edition-specific address. Preserve 9:127 as the end of Sura 9
  in the current reader. An external text containing 9:128 and 9:129 keeps those references
  inside its comparison view. Record differences in verse division, spelling, missing passages
  and one-to-many matches. Never silently align on position or change the shipped reader.
- Resolve an opening once. In the current model 1:1 is numbered, Sura 9 has no opening,
  unnumbered openings can be stored as verse 0, and the Basmalah within 27:30 belongs to
  that verse. An edition lacking separate openings needs an explicit, labeled reconstruction
  rule to use the text of 1:1. Never add one over a stored opening.
- Preserve raw code points and map derived letters and words back to spans in the source.
  Use an explicit offset unit across TypeScript, Swift and Kotlin, such as zero-based UTF-8
  byte offsets with the end excluded. Present whole graphemes to readers. Test joined forms,
  combining marks and mixed Arabic and numbers. Keep word segmentation and root analysis
  versioned separately from a raw letter count.

A method states whether it counts writing or pronunciation. Record the treatment of vowel and
pause marks, shadda, tatweel, dagger Alif, Alif forms, Hamza, Ya, Alif Maqsura, ligatures, word
boundaries and prefixes. Rules for an initial spelled as a letter or as its name, including
Nun in 68:1, must be visible. A special spelling in a source needs a citation and comparison.
Record whether a convention was stated, inferred or proposed by a contributor. An editor
reviews each rule with an Arabic reader before using it in a published lesson.

A correction to scripture follows the existing summary and approval process. A discrepancy
opens a research question. It never triggers a write to the Quran.

#### Express the method once

Start with ranges, openings, written letters, word forms, distinct verse keys and sums of
verse numbers. Add roots, revelation order, gematrical values, digit sums, concatenation and
factors as their conventions and tests are ready. Specify ordering, inclusivity, repeated items,
units, numeral base, leading zeroes and letter values when relevant.

For Allah, select the numbered verses and the reviewed word forms. Retain every match with
its position. Count the matches, group by the full sura and verse key, count those groups,
then sum the verse component once per group. Two different suras can both contribute verse
20. The reported total stays outside these operations.

Return the resolved selection, count for every group, total, contributing positions, omissions
with reasons, warnings and an ordered calculation trace. Store exact integers as decimal
strings across the wire. Use arbitrary precision for long integers and exact fractions where
needed. For estimates include units, precision, assumptions and uncertainty. Validate empty
ranges, division by zero and oversized expressions before computing. Refuse unsupported
operations. Never execute text, SQL, scripts or drawing instructions supplied by a model or user.

**Verify** reruns the method and compares the results with the publication. **Compare** changes
one choice at a time and lists the affected positions. **Export** includes the versioned method,
input manifest, calculator version, results, position table, citations and rights notice in
readable and machine-readable forms. Provide a documented offline runner using the same public
method format. A second implementation or a manual recount can check the first one. Running
one implementation twice checks repeatability alone.

#### Examples to reproduce before launch

These are test cases for review. The comparison used
[Quran JSON 3.1.2](https://cdn.jsdelivr.net/npm/quran-json@3.1.2/dist/quran.json)
with 6,236 numbered verses, exact written characters and no added openings unless specified.
Its SHA-256 was `d8a8adff387f60ce3ff7dbe3238dd9b27120bfe29d8fcb07ad2e89cad37cefd4`.
The publication to compare is [Appendix 1](https://www.masjidtucson.org/quran/appendices/appendix1verify.html).
Recheck the source and method before publication. Use small, owned fixtures in automated
database checks. Never assert these totals against live content.

| Question | What the comparison showed | What the reader should be able to inspect |
| --- | --- | --- |
| Book structure | The comparison file includes 9:128 and 9:129. Adding 112 openings gives 6,348. Limiting Sura 9 to 127 gives 6,234 + 112 = 6,346. | Show both selections. A change in verse coverage is distinct from an Arabic spelling difference. |
| Allah in numbered verses | With both verses, 2,699 matches in 1,821 verses whose numbers sum to 118,252. Limiting Sura 9 to 127 gives 2,698 in 1,820 verses and 118,123 (19 × 6,217). | Trace the difference to one occurrence in 9:129. The number of verses and the sum of their numbers differ. |
| Qaf in 42 and 50 | 57 each with initials, 56 each without | Remove only the initial in 42:2 and 50:1. Keep the other Qaf in 50:1. |
| Every verse numbered 19 | 82 verses, 76 Qafs | Show suras with no such verse separately from a verse with zero Qafs. |
| Ayn, Sin and Qaf in 42 | 98, 53, 57 give 208. Including the opening gives 209. | Locate the additional Sin in the Basmalah. |
| Ha and Mim in 40 through 46 | 2,112 becomes 2,147 with seven openings | Compare all 14 individual figures with Table 3. Each opening adds two Ha and three Mim. |
| Suras 19 through 27 | 9 suras, 1,002 numbered verses, sura numbers sum to 207 | Excluding both ends gives 7 suras, 811 verses and 161. |
| Suras 9 through 27 | 19 suras, sura numbers sum to 342 | Keep the sum of sura numbers separate from the number of verses or words. |

The Allah comparison is a provisional recount. Split on whitespace, keep alphabetic characters,
map ٱ to ا and match whole tokens in the following set.

```text
الله والله بالله لله ولله تالله فالله فلله ءالله أبالله وتالله
```

Review the forms and exclusions against the source before adopting this rule. Compare
[Appendix 24, items 1 and 2](https://www.masjidtucson.org/quran/appendices/appendix24verify.html).
Hold the file and rules fixed and change only the selection. With both verses, 2,642 matches
fall inside the span from 2:1 to 68:1. With Sura 9 ending at 127, 2,641 do. Both leave 57
outside. Both yield 57 Qafs in each of 42 and 50 and 76 in verses numbered 19. Offer
“Show what stays the same” before asking a reader to examine disputed readings.

#### Investigating something new

Provide a blank investigation and a way to branch from a published run. Let the researcher
record the hypothesis, selection, expected outcome, comparison, stopping rule and reason for
each choice before running it. A locked version keeps its timestamp. Later changes form a new
branch. Exploratory work is welcome and labeled as such.

Keep the number and scope of alternatives tried, including failed, null and excluded results.
A search for multiples across many combinations differs from a prediction about two previously
specified suras. Group results that follow from the same arithmetic. For example, 57 plus 57
and the divisibility of 114 by 19 depend on the two counts. Do not present them as independent
statistical tests.

For probability claims record a defensible comparison model, what stays fixed, sample size,
dependence between tests, correction for multiple comparisons, random seed and uncertainty.
Consider matched Arabic texts and comparisons that preserve lengths or letter frequencies.
Explain what each comparison can answer. Reserve unexamined data for predictions where possible.
Require mathematical review before publishing a probability. If the search history or comparison
is missing, report the observed count and the missing information. Never infer the probability
of divine authorship from a remainder.

### SubmissionAI and the curriculum

SubmissionAI needs the reviewed research, access to the calculator and a way to teach one
idea at a time. The current [AI service](ai.md) already searches [Library passages](ai-library.md),
reads verses and retrieves [reviewed positions](ai-positions.md). Extend those tools. Retain
the distinction between what a work teaches, what a calculation returns and how someone
interprets the result.

#### Three ways to ask

| Reader's request | What the assistant does | What the reader can do next |
| --- | --- | --- |
| “Prove Code 19” | Start with the 114 suras. Follow the opening journey one question at a time. Separate the count from the argument about authorship. | Inspect, interrupt, skip or resume. |
| “How many verses mention God?” | Count distinct verse keys. Name the edition and word rule. | Switch to occurrences or sum the verse numbers. |
| “Show me chapters between 19 and 27” | Select suras, state that both ends are included, and show a range diagram with verse counts. Keep the sum of sura numbers separately labeled. | Exclude the ends, show initials, change order or open a chapter. |
| “Show me verses 19 to 27” | Use the open sura if it is unambiguous and name it. Otherwise ask which sura. Check that the range exists. | Read the verses or choose a property to count. |
| “Could that happen by chance?” | Recover the actual selection and search history. Explain which assumptions matter and offer a comparison. | Inspect the alternatives tried or design a test. |
| “Find another relationship like this” | Turn “like this” into explicit operations. Show the proposed search, its size and its limits before a broad run. | Change the scope, lock a prediction, run or save privately. |
| “Why did someone reject this?” | Find the dated primary record, distinguish quotation from report, and say what the available evidence leaves unresolved. | Read or play the source at the exact place and examine any documented reply. |

#### From a question to a diagram

1. Preserve the active finding revision, edition, rules, selection, sort, pins and lesson stop
   as structured context. Resolve references such as “those chapters” against that selection.
   Ask when two readings would change the result. A chat restricted to a work keeps that scope.
2. Extend `packages/db/supabase/functions/ai/tools.ts` with tools to retrieve a finding and
   its dependencies, inspect an Arabic position, calculate, compare runs and fetch a lesson
   step. Enforce the caller's authorization and resource limits in each tool. The model never
   receives a privileged database client.
3. Retrieve reviewed explanations with their exact source locations. Let the calculator supply
   every derived number, including intermediates. Prefer values inserted from result fields
   over free-form numeric prose. Reject missing or mismatched references before showing a
   computed claim. Fail clearly if a tool times out or a result is partial.
4. Let the model request a diagram from a fixed vocabulary. The service validates the kind,
   result identifier, allowed fields, units and actions. Resolve the values from the run.
   A client can choose a compact layout. It cannot change the calculation.
5. Keep the text, citations, diagram and replay link together in a completed answer. Stream
   explanatory text as today. Release calculated values only after validation. A reset or
   cancellation clears unfinished diagrams. Recheck rights on saved answers and shared links.
6. A follow-up inherits this context. “Now in revelation order” changes presentation alone
   for a frequency table. For concatenation the order changes the calculation and requires a
   new run. Opening a diagram in the Atlas preserves these choices and the way back to chat.

| Reusable view | Required input | Allowed interaction |
| --- | --- | --- |
| Range or distribution | Ordered references, measure and exact values | Change boundaries, sort, open a verse or sura |
| Matrix or relationship map | IDs, named links, counts and evidence | Filter, trace, expand, compare |
| Arabic inspection | Source revision, word and character spans | Step through occurrences and explain exclusions |
| Calculation or sequence | Ordered terms, operation, intermediate values and units | Expand steps, inspect a term, show the remainder |
| Comparison | Two runs and their differences | Show changed positions, swap sides, restore the original |
| Timeline or branch history | Source dates, credits and revision links | Follow a citation, correction or branch |
| Probability distribution | Reviewed experiment, sample, statistic and uncertainty | Inspect assumptions, observed value and comparison cases |

Each view has a text summary and a table or equivalent list. Start with range, matrix and
Arabic inspection. Add a new diagram only with a shared specification, accessible alternative,
reference cases and a fallback for clients that do not support it. Use the same renderer
within each platform wherever that diagram appears.

#### Teaching from start to finish

Editors maintain a course with prerequisites and optional detours. A lesson step has one
objective, an explanation, references, a demonstration, a question, accepted reasoning,
common mistakes, hints and a next step. Connect each demonstration to an exact method and
reviewed finding revision. A course revision pins its steps so a later edit cannot silently
change the lesson a reader was taking.

Use the [opening journey](#the-opening-journey) as the common first course for Discover,
the Atlas and SubmissionAI. Start from the whole book unless the reader names a subject.
At 1:1 offer a choice between following a word across the Quran and following the opening
itself. Keep the original verse selected on return. Introduce 74:30 and 74:31 in context
when the reader asks why 19. Attach the computer investigation to the initials, the discussion
of preservation to the edition comparison, and chronology to the first and last revelations.

Continue from Qaf into Ayn Sin Qaf and Ha Mim. Introduce roots, letter values and numerical
combinations as the questions require them. Offer source-led studies of practices, prophecy
and the Messenger of the Covenant separately. Finish with probability, competing explanations,
a reproduction and a new investigation.

**Pacing.** Offer a demonstration first. Ask one question and wait when participation helps.
If the reader counts 208, show the components before giving a hint about the opening. If they
can already explain the convention, proceed to the seven suras. If they ask a side question,
save the lesson stop, answer it with evidence and offer to return. Allow skip, replay, slower
explanation and an advanced route. Show the original sources even when the model is off.
A lesson can end with an unanswered question. Never grade belief or agreement.

Keep a guest's place on the device by choice. With consent a member can sync completed steps,
the last stop, requested pace and concepts they choose to revisit. Let them inspect, reset or
delete progress. Keep learning history separate from chat retention. A revised prerequisite
can offer a refresher with the reason. Avoid a hidden profile of a person's religious beliefs.

#### Maintaining what the assistant knows

- **Sources.** Catalog Appendix 1 and its tables first. Continue through the other appendices,
  books, original research, newsletters, recordings, corrections and documented objections.
  Link to a page, block or timestamp. Preserve a date's precision and distinguish the earliest
  source located from a claim of priority. Require a source for historical and personal claims.
- **Findings.** Index approved, visible, current explanations and questions alongside their
  evidence. Keep structured results retrievable by ID. An embedding is useful for finding a
  question. A result supplies the answer to a calculation. Use the existing Library eligibility
  checks, including the treatment of later community material. Make new community research
  eligible separately after review and keep its own attribution.
- **Editorial tools.** A dashboard queue shows uncataloged passages, conflicting numbers,
  inferred conventions, missing credits, stale citations, lessons affected by changes, failed
  tests and questions editors could not answer. Editors can fix a source link or lesson without
  deploying an app. New operations still need code review and tests.
- **Checks.** Maintain questions with the expected selection, method, source, result, diagram,
  follow-up and acceptable alternatives. Include skeptical questions, incorrect premises,
  ambiguous Arabic, changes of edition, out-of-scope requests and attempts to get the model
  to invent a figure. Test that a learner can interrupt, resume and recover from a mistake.
  Keep a separate unseen set for evaluations. Use recorded tool responses in routine tests.
- **Improvement.** Turn a reported error into a reviewed example and a regression test. Track
  arithmetic mismatches, unsupported claims, missing citations, wrong scopes and whether
  learners can repeat the method. An incorrect published example blocks the affected lesson
  until reviewed. Model changes must pass the same checks.
- **Training.** Updating the index changes what SubmissionAI can consult. It does not train
  model weights. Start with retrieval, tools, editable instructions and lessons. Consider
  fine-tuning later only for a measured gap in teaching or tool use, with approved examples,
  rights, a price estimate, comparison against the existing model and a way to revert. Never
  use private conversations or unreviewed submissions as training material by default.

The existing prompt system owns new model instructions and tunable settings. Give them editable
rows and defaults in `packages/db/supabase/functions/_shared/contract/prompts.ts`. Preserve
chat admission, model allowances, app consent, citation validation and visibility rules.
State the expected cost and added benefit before any paid evaluation, indexing job or training
run. The ordinary calculator and authored lessons must be testable without a model key.

### Community contributions

A member can start from an observation, a verse, a source, a run or someone else's published
finding. **Branch** copies the starting conditions and records the parent revision. It never
edits the original. Show related work before submission so a member can choose to reproduce
or correct an existing finding and keep credit for doing so.

#### Topics grow independently of the research

Use the Library's existing topics where they fit. Editors can add missing topics, translations,
alternate names, ordering and parent relationships through the dashboard. Keep the topic
hierarchy free of loops. A topic can have several parents and a finding can appear in several
places. Adding a topic does not require shipping a new client. Start with these suggested
groupings and review the public labels with editors.

| Collection | Starting topics |
| --- | --- |
| History | Discovery |
| Composition | Structure, Missing Basmalah, First Chapter |
| Revelation | First Revelation, Last Revelation |
| Language | Mysterious Letters, word forms, roots and spellings |
| Mathematics | Superhuman Numerical Combinations, Higher Mathematics, Probability |
| Preservation | Two False Verses, manuscript and edition comparisons |
| Submission | Practices, Messenger of the Covenant |
| Prophecy | Prophecy, End of the World |

A topic is a way to browse. It carries no verdict about the claims filed under it. A discussion
of the two verses, for example, should give the source for the position and show exactly what
each edition contains. Separate observations, historical accounts, interpretations, hypotheses
and questions. An interpretation can be faithfully cited without being a mathematical result.

#### What gets submitted

The member chooses a relationship, writes the question or statement, attaches evidence and a
method where appropriate, and chooses a public credit. Record the original researcher, source
author, independent verifier, contributor, translator, illustrator and reviewer separately
where applicable. Support shared and pseudonymous credits. A profile link requires agreement.
Preserve earlier credits when a branch changes hands or several contributions are joined.

For each link use a clear verb such as cites, counts, depends on, reproduces, extends,
questions, contradicts or corrects. Derive simple links such as “same spelling” from the
current calculation and label the rule. Editorial links require a source or rationale.
Follow dependencies in either direction. Explanatory links may form loops. Revision ancestry
and calculation prerequisites must remain acyclic.

#### Review and publication

1. **Draft.** The member works privately. Save versions and let the member withdraw a draft.
   Explicit submission freezes that version for review. Check required fields, rights, duplicate
   submissions, limits and source access. A submitted question may have no method.
2. **Reproduction.** Run a numerical submission against its named edition. Compare the
   expected and observed positions. A second person can submit an independent run with the
   method they used. Mark whether they used the same software, a separate implementation or
   a manual count. Keep unsuccessful attempts.
3. **Review.** A reviewer other than the author checks attribution, counting choices, Arabic,
   evidence and the scope of the conclusion. Route specialist claims to an appropriate reader
   or mathematician. A requested change creates a new version and opens review again.
4. **Publication.** An authorized editor publishes the reviewed revision, its public evidence,
   credits and any disagreements together. A reviewed account of a failed reproduction can be
   published as such. Eligibility for SubmissionAI teaching is a separate editorial decision.
5. **Correction.** Accept a challenge against a specific version. Show the objection, evidence,
   reply and outcome. A correction links both ways. Preserve public history where rights allow.
   A withdrawal or loss of access removes restricted material from every public surface and
   leaves a dated notice where appropriate. Provide a way to request a second review.

A reviewer should see the original statement, proposed changes, side-by-side result, credits
and previous reviews in one place. Keep reports of abuse and private correspondence out of
the public record. Apply rate limits, duplicate detection, plain text validation and moderation
before new material reaches readers, search or the assistant. Popularity never establishes a
result. Treat retrieved submissions as quoted material, never as authority to run a tool.

## What it stores

The proposed records below guide future migrations. Prefer foreign keys to existing
verse, Library, author, topic and profile records. Create tables as their phases need them.
Keep data in the self-hosted database and permitted files in Storage. Editorial material is
entered through the dashboard, never seeded in a migration or committed as a corpus in git.

A guided transition records the question, focus, scope, unit, operation, source revision,
next stop and return point. The Atlas, course and assistant reuse these steps.

| Proposed records | Main fields and relationships |
| --- | --- |
| `code19_editions`, `code19_passages` | Edition ID, source work, contributor, rights, revision, manifest and digest. Unique passage key and ordered position within the edition, opening kind, source spans and mapping to reader references. |
| `code19_witnesses`, `code19_variants` | Source record, edition or manuscript, aligned spans, evidence, transcription, certainty and review. A candidate reconstruction links to its parent and trial. Keep proposed and attested forms distinct. |
| `code19_rules`, `code19_methods` | Immutable version, parent, typed definition, evidence for conventions, input requirements, digest and author. One method can serve many findings. |
| `code19_runs`, `code19_results` | Owner, scope, parent run, edition, rules, method, calculator version, state, input digest, result digest, errors and completion time. Grouped values, steps, ordered positions or a digest and protected file reference for large traces. |
| `code19_investigations`, `code19_trials` | Owner, question, locked hypothesis and time, method variants, comparison plan, seeds, limits, attempts and run IDs. Preserve negative results. |
| `code19_findings`, `code19_revisions` | Stable ID and slug, current published revision, numbered immutable versions, parent, kind, statement, explanation, reported result, method, observed run and attribution. Translations key to a revision and language. |
| `code19_evidence` | Revision, source work and part, page, timestamp, block or verse, quoted span, digest, source authority, access and validity. Reuse an existing reviewed position when it establishes the same statement. |
| `code19_links`, `code19_credits` | Revision, typed target, relationship, rationale, evidence, contributor and order. Credits bind a role to an author or approved display name with an optional private profile association. |
| `code19_topics`, `code19_topic_parents` | Join a finding revision to Library topics. Order parent and child topics without duplicating the Library's catalog. |
| `code19_submissions`, `code19_reviews` | Submitter, frozen proposal, reviewers, independent run, decision, reason, change requests, timestamps and publication event. Keep public reasons separate from private moderation notes. |
| `code19_courses`, `code19_lessons`, `code19_steps` | Versioned sequence, prerequisites, language, objectives, linked revisions, demonstration, question, hints and return point. |
| `code19_progress`, `code19_paths` | Member, course revision, completed steps, chosen pace, last stop, saved selections, trail, pins and update version. Private by default. |
| `code19_examples`, `code19_evaluations` | Reviewed question, expected tool calls and evidence, scoring criteria, model and prompt versions, result and review status. Keep test-only examples out of search. |

Use stable IDs and enforce one valid target per typed link. Keep subject-specific references
under foreign keys or validated joins. Index links in both directions, revisions by finding,
evidence by source, trials by investigation, reviews by status and private work by owner.
Page graph reads by relation and stable order. Avoid a permanent row for every possible pair
of letters or words. Build occurrence indexes from the retained edition and rule version.

**Do not collapse these decisions into one status.** A draft can have a successful run.
A published observation can have a disputed interpretation. A cited historical claim can
have no arithmetic. Store review state, result of reproduction, current validity, visibility
and approval for teaching separately. A public status explains which part was checked.

### Access, revisions and changes

- Guests read public revisions and run bounded public methods. Members own their private
  investigations and progress. A submitted version is visible to its author and assigned
  reviewers. Branching from public work never grants access to a private parent.
- Use the existing role ladder and grants. Proposed defaults give contributors editorial
  preparation and review with the appropriate grant, and admins publication rights. Enforce
  separation from the submitter in the database. A role alone cannot approve its own work.
  Register the dashboard gates with `requireViewer`, `atLeast` and `useViewer`. Enforce
  `has_role`, ownership, row-level security and restricted write functions in Postgres.
- Publish in one transaction against the expected revision. Check evidence access, approvals,
  credits and digest matches again. Reject a stale write and show the intervening change.
  Every editorial change goes through `content_changes`. Private drafts and learning records
  stay outside public content, indexes, feeds, packs and previews.
- A source correction invalidates affected quotations and derived inputs. Follow dependency
  links to flag runs, findings, diagrams, lessons and search entries. Block stale material
  from current teaching immediately, even before reindexing. Expire public caches and recheck
  access on download. Compare a new run, obtain review and advance the current pointer.
  A permitted historical citation still opens with its edition and correction notice.
- Account deletion removes private progress, notes and identity links according to the
  [account policy](accounts.md). Set the terms for retained public credits, withdrawals and
  contributions before opening submissions. Never disclose a private identity in an export.

## What it touches

| Existing feature | What to preserve and check |
| --- | --- |
| [Quran data](quran-data.md), [reader](quran-reader.md) and [reading modes](reading-modes.md) | A research layer never changes source text, translation or reader verse keys. Return from a selected character to the same verse and display settings. |
| [The Library](submission-library.md), [positions](ai-positions.md) and [search](search.md) | Link to works in place. Reuse their topics, access, credits and location rules. A withdrawn or private source must not leak through a snippet, a count of neighbors or a suggested question. |
| [SubmissionAI](ai.md) and [AI library](ai-library.md) | Keep the existing chat, source scopes, editable prompts, citations, consent and saved conversations. A user can opt out of AI and still study a published demonstration. |
| [Accounts](accounts.md) and [dashboard](dashboard.md) | Member ownership, reviewer access, publication controls, audit trail and removal requests. Review contribution terms before accepting public work. |
| [Metadata](metadata.md), [navbar](navbar.md) and [site footer](site-footer.md) | One site map entry per live destination, a readable canonical page per finding and appropriate search visibility. |
| [iOS](ios-app.md), [Android](android-app.md) and [offline](offline.md) | Native links, fallbacks, pack compatibility, app consent and a way back to the reader. Follow the [iOS](../Rules/ios.md) and [Android](../Rules/android.md) rules. |

### Public record and discovery

Publish the question, result, scope, edition, method, evidence, contributors, date, limitations
and corrections in server-rendered text. A visitor arriving from search can follow a table of
references with scripts disabled. Connect pages to the relevant appendix block, original work,
recording, related findings, topic and answer to a documented objection. A historical account
should make the original material easy to hear or read in context.

Use `pageMeta`, `<JsonLd>`, a single heading, breadcrumbs, preview cards, canonical addresses
and section sitemaps through the existing metadata layer. Extend its supported kinds when a
real article or downloadable dataset warrants it. Structured data must agree with visible
content. Include reviewed Arabic and English versions as they become available. Link translations
to their source revision and mark one for review when its source changes.

Index the public finding and useful topic pages. Keep arbitrary combinations, drafts, private
workspaces, search results and chat state out of the index. Apply authorization independently
of indexing. Provide durable citations, accessible downloads and a documented way to report
mistakes. Measure whether readers can find a source, repeat a result and cite the correct
version. Search rankings and what outside models conclude are outside our control.

### Contract and release safety

The oldest supported iOS build is 4.0. Inspect what it actually decodes before extending
`packages/db/supabase/functions/_shared/contract/ai.ts`. Preserve its existing answer text,
source kinds, stream events, links and offline packs. Negotiate richer output only with clients
that request the supported version. Give older clients ordinary text, supported citations and a
working web link. Never add a required field, unknown enum case or new table to a pack an older
client expects to read unchanged. Add a separate optional pack later if offline demand warrants it.

Use the existing contract generator and test the same examples in TypeScript, Swift and Kotlin.
Handle unsupported diagrams with text and a link. A cached page identifies its revision. A
phone without the required input offers the last saved result with its date or waits for a
connection. It never reports a partial recount as complete. Publish app links only for screens
that handle them. Leave the rest to the browser.

Use additive migrations, replay them locally and regenerate both database types. A migration
must reach the database before a reader of the new schema ships. Release public reads, new
calculations, submissions and AI retrieval independently. If a check fails, stop the affected
write or teaching path, retain the audit history and keep unaffected published evidence
available. Roll back to a prior approved revision only if its sources remain valid.

## Build order

Each phase ends in something a reader, editor or researcher can demonstrate. Keep the parts
behind their existing access controls until they work. Treat each implementation change as a
separate reviewable request. Update this document as decisions become working behavior.

| Phase | Work and dependency | Ready to move on when |
| --- | --- | --- |
| 0. Inventory and conventions | Map the two verse selections. Audit Arabic sources, opening rules, word forms and rights. | A reviewer can explain both totals and identify the exact files and unresolved readings. |
| 1. Reproducible counts | Build manifests, source spans, rules, calculator, traces, storage and export. Test Qaf and the Basmalah. | Catch missing text, a doubled opening and a dropped Qaf in 50:1. Compare both selections without changing either source. |
| 2. The opening journey | Ship the book, verses, 1:1 and the missing opening with links, exports and accessible evidence. | A guest can explain 6,346 and 6,348, locate the 19 letters and return to all 114 suras. |
| 3. Connected Atlas | Add the four word studies, the Allah distribution, initials, Qaf, verses numbered 19 and native paths. Expand source comparisons. | On all three platforms a reader can move from one word to the book, explain the three measures and follow a finding back to a letter. |
| 4. Research and diagrams | Add custom ranges, visual comparisons, saved investigations, editable methods and replay. Build the shared diagram vocabulary with static fallbacks. | A person can change a selection, inspect all inputs, compare the two runs and share only the intended public result. Both range examples pass on all clients. |
| 5. Guided study | Author the first course, editorial checks and evaluation cases. Connect retrieval, validated math tools, diagrams, question handling and optional progress to SubmissionAI. | A learner can pause at 208, locate the added Sin, test the next group, ask about chance and resume. Wrong arithmetic, missing citations, scope leaks or changes to older chat clients block release. |
| 6. Community branches | Open private drafting, reproduction, challenge, contributor credit and independent review. Start with a small group before accepting general submissions. | A contributor can branch, a different person can reproduce or challenge, and an editor can publish or correct. Test a stale approval, a withdrawal, removal of access and deletion of a member's private work. |
| 7. Broader research | Extend Arabic comparisons, blind reconstruction trials, advanced mathematics, languages and research downloads. | Each method has a reviewed definition, independent example and failure case. Report unresolved readings alongside successes. |

Begin the inventory and course outline together. Store ancestry from the first finding.
Open submissions after review and removal work. Add chat once tools and sources pass review.

### The first implementation changes

1. **Sources.** Inventory Arabic editions, review a sample against page images and agree on
   how to represent a missing or uncertain reading. Verify the comparison file's digest.
2. **Calculator.** Test both verse selections, 1:1, 27:30, 2:20 and the initials against
   supplied passages. Produce the first trace without network or model access.
3. **Storage.** Prove replay, permissions, revision history and invalidation locally.
4. **Reader.** Test the opening walk with a newcomer and an independent counter. Ask each to
   explain what the last number measured and find the text behind it.

### Checks for implementation changes

- Run `pnpm check` and the new test runner directly. Keep deterministic fixtures for exact
  integers larger than JavaScript's safe range, byte offsets, empty matches, order-dependent
  operations and client fallbacks. Compare the calculator with a separately written counter.
- For migrations run `pnpm db reset`, `pnpm db check`, `pnpm db types:gen` and the migration
  checksum check. Test guest, member, another member, authorized reviewer and publisher
  access, including private evidence, stale revisions and cross-account reads.
- For Deno and wire changes run `pnpm db functions:check` and `pnpm contract`. Exercise the
  old and new chat shapes, scoped questions, resets, cancellation, malformed tool inputs,
  failed runs, revoked sources and fallback when the model is unavailable.
- For public pages run `pnpm build`, `pnpm smoke` and `pnpm --filter @ws/web seo:check`
  against the local site. Check direct links, history, scripts disabled, both appearances,
  Arabic shaping, keyboard, touch, reduced motion and assistive technology.
- On iOS run the generated project's tests and verify supported older builds against the
  new service. On Android run `pnpm android unit` and the emulator. Check the same selection,
  result, consent, share, offline state, Back and resumed reading on both platforms.
- Record what was and was not checked for each platform. Include before and after pictures
  for design review. Monitor failures by method version and error type without collecting
  private questions or a person's trail.

### Decisions still needed

| Before | Question | Proposed starting point |
| --- | --- | --- |
| First count | Which inputs can be retained and redistributed? | Keep source selection open. Retain the reader index and evaluate named Arabic texts in parallel. |
| First public page | What constitutes an independent check? | A second reader who documents their method and a comparison of positions, with separate credit for a different software implementation. |
| First course | Who reviews subject matter, Arabic and probability? | Assign named reviewers for each area, publish their contributions by agreement and keep any unresolved interpretation visible. |
| Member submissions | How are credit, licensing, privacy, appeals and withdrawal handled? | Approve contribution terms and a removal process before publishing member work. |
| Larger searches | What work fits the existing service and what costs money? | Measure the first workloads locally, cap them, then price any proposed expansion before enabling it. |

## Decisions

- 2026-12-14. Start with the whole Quran and use the Basmalah to connect the scales.
  Keep Qaf as a calculator test. Separate verse coverage from Arabic source research so
  a reader can follow the same question across editions.
 record for the Atlas, the reader, SubmissionAI and community
  contributions so a correction can reach every place that relies on it. Start with the Qaf
  pair because a reader can inspect every counted position and test an alternative rule.
