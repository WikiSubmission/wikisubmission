# AI

One AI function for the site, used case by case. Update this file in the same change that makes it stale.

## What it is

One function, `ai`, asked by task, with the models' keys kept in its environment. In production
it is its own always-on Deno service (`packages/db/ai.Dockerfile`), one process; locally
`pnpm db ai:serve` runs it as production does. The web app asks only `NEXT_PUBLIC_AI_URL`, never
the stack's `/functions/v1/ai`, whose edge runtime cuts a streamed chat short. The answers are
WikiSubmission's own: Claude writing from the AI library (`ai-library.md`). The site calls it
SubmissionAI, a name kept in one place (`apps/web/content/assistant.ts`). The uses:

- **The overview** above every word search's results, written as they load.
- **Chat**: a conversation in a sheet or on its own page, over everything or narrowed to one
  body of material.
- **The reader's search**, no model at all: the library ranked by meaning and words
  (`search.md`).
- **Library search**, no model at all: passages from the sources beside the Quran. No part of
  the site calls it today.
- **Written ahead**, not when a reader asks: the accounts, verse notes and other
  content `pnpm db ai:write` leaves as SQL, and what the writers keep filled (`writers.md`).

## Where it lives

- `packages/db/supabase/functions/ai/`:
  - `tasks.ts`: the uses (`overview`, `search`, `chat`, `share`, `open`, `allowance`, `library`,
    `library-extract`), each with the role it needs and the day's allowance it spends.
  - `handler.ts`: HTTP, who is calling and their role, the limits, CORS, errors, the cache
    headers and the log line. `index.ts` is the entry and `serve.ts` how it stops.
  - `wikisubmission.ts`: answers from the library with Claude, through `claude.ts` (the one
    client: its retry, idle clock and what a round settles at). `tools.ts`: the searches and
    verse reads Claude may make in a chat. `stream.ts`: a streamed reply read back into a whole
    one. `citations.ts`: an answer's citations as sources and footnotes.
  - `quotes.ts`: whether a text quotes a verse in its own words, and the lines no screen draws.
  - `overviews.ts`: the stored overviews and how one is written. `conversations.ts`: saved
    chats. `sharing.ts` and `seal.ts`: sharing a chat and the seal on an answer.
  - `limits.ts`: the burst buckets, trusted-address handling, and the address a caller is
    counted by (`addressKey`). `allowances.ts`: chat admission, each address's overviews,
    service counts and spend reservations.
  - `models.ts`: every Claude model id the service and `pnpm db ai:write` ask, the variables
    that override them, and their list prices.
  - `library/`: the AI library (`ai-library.md`). `writers/`: the writers (`writers.md`).
  - `write/`: `pnpm db ai:write`, one file a kind, sharing `common.ts`, with `run.ts` its entry;
    `packages/db/scripts/ai-write.sh` runs it. `eval.ts` asks the test questions, with what code
    checks in `eval-checks.ts`, the judge, the scoring and the report in `eval-report.ts`, and
    two runs set side by side and the judge's check against a reader's marks in
    `eval-compare.ts`.
- `packages/db/supabase/functions/_shared/contract/`: what the service and the web app say to
  each other, read by both (the web app as `@ws/db/contract`): the answer and its sources, the
  parts of a streamed answer, the error kinds, a library hit, the chat's bounds (`MAX_TURNS`,
  `MAX_TURN_CHARS`, `MAX_BODY_BYTES`, and a shared chat's `MAX_ANSWER_CHARS` and
  `MAX_SHARE_BODY_BYTES`), and the prompts (`prompts.ts`:
  `AI_PROMPTS`, each use's name, note and default, and `promptBodies`, which lays the
  `ai_prompts` rows over them).
- `apps/web/lib/ai/index.ts`: `askAi` (GET), `streamAi` (POST, for a conversation),
  `searchEverything` (the reader's search), and `aiOrigin`,
  which the root layout preconnects to.
- `apps/web/lib/ai/chat-session.ts`, with `chat-saved.ts`, `chat-composer.ts`, `chat-hooks.ts`
  and `chat-fast.ts` beside it: the conversation as the web app holds it (`useChat`), and the
  dock's hand-off to it (`claimComposer`, `sendToChat`).
- `apps/web/components/reader-sheets/`: `chat-view.tsx`, `chat-history.tsx`, `share-chat.tsx`,
  `ai-text.tsx` (an answer drawn from what `ai-markup.ts` reads in it, with every verse,
  appendix and footnote it names as a link, and its sources in rows by kind; the overview and
  the chat share it) and `unfurl.ts` (the pace a streamed answer is written at).
- `apps/web/components/ai-overview.tsx`: the overview's card. `apps/web/app/chat/`: the chat's
  page and a shared chat's.
- `apps/web/app/dashboard/developer/ai/submissionai/`: the dashboard's SubmissionAI tool
  (shelves, indexing, prompts, limits, usage).

## How it works

- **Overview** (`GET ?task=overview&q=&scope=`). Every word search asks for one as its results
  load, from the scope searched: the topic is asked as a question of that scope and the library
  is searched within it. The function judges the answer: long enough to say something, not a
  refusal, and citing a verse in the Quran's scope or any source in another. An explanatory
  note alone does not meet the verse requirement for a new overview or topic account.
  A useful one opens as a compact card with Show more, its sources and Ask a follow-up;
  a poor one, or one that never came, shows nothing. A verse key, a sura number, a set of passages and a search that
  finds nothing get no overview. Before a model is asked, the task reads `search_overviews` for
  the scope and the words (lowercased, single spaced): a row is the answer and spends none of
  the day, and a failed or slow read (over two seconds) asks the model. The tab keeps each
  overview it is given, by scope and query; a failure is not kept. An overview on a model that
  cannot answer with thinking off thinks at low effort with 6000 tokens of room. Each new
  overview, asked live or written ahead, is read against the verses it quotes (`misquotedIn` in
  `quotes.ts`, the check the topic pages have): one that misquotes goes back to the model once with
  the verses' own words, and is not useful if it still does or if the verses cannot be read. No
  row is stored now, so every overview is written live; a row added is served as it stands.
- **Ask a follow-up** carries the search and its overview into the chat as its first exchange,
  in the same scope, with nothing asked. A useful overview carries the service's seal
  (`seal.ts`, an HMAC keyed with `AI_GUEST_SECRET`). A signed-in reader's first follow-up hands
  the overview and its seal back (`seed`), and the saved conversation opens on them: as the
  service's own when the seal holds, or, for a page's overview, when its words are a stored
  account in `quran_overviews`; otherwise as brought over from the browser.
- **A theme's, a figure's or a Library topic's account** heads its topic page. The backend
  writes it ahead of any visit: each full library run writes the accounts still missing, three
  at most (`library/accounts.ts`, `writeAccountAhead` in `tasks.ts`), like a chat answer, and
  keeps it in `quran_overviews` under the subject's kind and title. An answer cut short or too
  poor is not kept, and the next run asks again; nor is one whose sentence credits the man
  where the work is to be credited ("In Dr. Khalifa's words", `creditsAuthor`), while a
  sentence he is the subject of stands. `pnpm db ai:write accounts`, which writes every page
  again, also reads each quotation a verse's key follows at once against that verse
  (`misquoted`): a draft that changes a word or leaves a sentence out with no mark is not
  counted, and a page left with no draft is written again, three times at most in a run. A
  quotation a footnote follows is left alone, since its words may be the work's, and the
  library's own run does not make this check. An opening note about the research and a heading
  at its head are dropped (`asAccount`). Every topic's page is written from the one `topic` prompt, whatever kind its row keeps (a
  theme and a figure are topics; the kind only words the question asked, since a prophet's
  page asks who he was). The prompt has the page teach from the verses' own words, with who
  is speaking and to whom where it matters, and keeps the sections from following one
  pattern: a question is asked only where the verses themselves give a reader pause, twice
  a page at most, and no paragraph ends on one. Headings are in sentence case. The verses a
  section turns on are shown as cards, each on a line of its own as a chat's are
  (`(2:255) "the words to mark"`), and never quoted beside their card; citations are kept
  light (a point cited once, no key or footnote twice in a paragraph); the few words that
  carry a section's point are set in bold. `misquoted` holds a card's marked words to its
  verse as it holds a quotation, and `brokenLines` names what a reader would see broken: a
  quotation mark without its partner, and a card no screen draws (one that shares its
  paragraph, names a verse that is not there or asks for more than five). A draft with either
  is not counted, so its page is written again. A trial's page is also kept, as it would be stored, in
  `.written/accounts/trials.jsonl`, so it can be loaded into a local database and seen as the
  site draws it. `pnpm db ai:write accounts --fresh` writes every page again and leaves SQL
  that passes over a page a person corrected since it was written, by the change log. Only a missing row is filled, so an editor's
  correction stands. No page and no reader's request writes one.
- **The introduction's and an appendix's overview** (kind `document`) are written ahead by
  `pnpm db ai:write accounts`, so a page without one shows none. It is an item in the page
  sheet's menu (`DocumentMenu`): a press raises the chat over the page on the question it answers
  and the overview as the answer, ready to be followed up. A sura's (kind `sura`) are kept but
  shown nowhere: a sura's menu offers Ask, a chat about the sura (`quran-reader.md`). The model
  is given the whole sura or document beside the question (`material` in `answerFromLibrary`,
  set in a `<material>` block and never searched).
- **Chat** is a sheet (`?open=chat`, a first message in `&ask=`) over whatever page it was
  raised on, and a page of its own, `/chat`, kept out of search results. Both show the same
  conversation, which the chat's store holds outside them, so the sheet's Expand opens the page
  with an answer still arriving.
  - While the chat is open the dock is its composer ("Ask anything", then "Ask a follow-up").
    A question offered or carried in is set in the composer (`draftForChat`), never sent for the
    reader. While an answer is on its way, Enter holds the message in the field and sends it
    once the answer is in (`useHeldMessage`).
  - A chat asked for from outside it (Ask SubmissionAI, a composer, a New chat link) is a new
    conversation, on the site (`chatAnew`) and in both apps, unless the one in hand is still
    writing its answer, which it comes back to rather than stopping.
  - The chat reads as a thread of messages: an answer close under its question, a new question a
    step apart from the turn before, each coming in as it is sent. While an answer is on its way
    its place holds a typing indicator, three dots in a bubble on the leading side
    (`TypingIndicator` in `@ws/ui`, `Design/TypingIndicator.swift`), with "Still working. Some
    answers take a minute." (`STILL_WORKING`) beneath it after ten seconds. The first words fade
    in where the dots were.
  - The openings on an empty chat are the day's questions from the suggestions run
    (`suggestions.md`), or a work's own questions when Ask on a work's page began the chat.
  - Ask on one verse (the reader, the verse sheet, a search result) opens a chat about that
    verse: "Ask about 2:255" centered as the chat about anything is titled, the verse itself shown
    only as the attachment over the composer, and the openings are the questions to ask of it
    (explain it, its context, the verses that relate, how it applies today), in that order, one to a
    line in the apps. The composer
    says "Ask about 2:255", and a first question that does not name the verse is sent as "About
    verse 2:255: ...". Several verses chosen together still set "Explain verses ..." in the
    composer. Ask in a sura's menu does the same for the sura ("Ask about Sura 78", its own
    openings, "About sura 78: ...").
  - What a chat was begun about (a verse, a sura, a Library work) is its attachment, one
    component per platform (`ChatAttachment` in `components/reader-sheets/chat-attachment.tsx`
    and `Features/Assistant/ChatAttachment.swift`), drawn as Messages draws an attachment: a
    small card on the bubble's own surface, the kind's glyph bare in the second ink, the name
    ("Verse 2:255", "Sura 98" with its title beneath, a work's title). Before anything is asked
    it stands over the composer at the leading side with a dismiss, which lets the subject go
    and leaves a chat about everything. The first question carries it: it rides above that
    bubble at the trailing side, and opens the verse's sheet or the sura (a work's opens
    nothing, the chat holding its id and not its address). The bubble shows the question as it
    was typed; the "About verse ...: " lead still goes to the service and is kept, and is read
    back off a kept or shared question to find its subject again (`splitAbout`,
    `ChatSubject.split`), so a shared chat shows the attachment too. Nothing on the wire
    changed.
  - Under the last finished answer stand up to three follow-up questions the quick model writes
    from the question and the answer (`ai/follow-ups.ts`, the `follow-ups` prompt row). A client
    asks for them with `followUps: true`; the stream sends `done`, then a `followups` line, so
    the answer stands and the field is free while they are written, and a build that does not
    ask (iOS 4.0) neither waits nor pays for them. Each is a call to the quick model of about
    $0.0002, counted against the day's answers. A refusal, an error or twelve seconds passing
    offers none, and none show. They stand under "Related", set as the sources' parts are: each
    question whole on a full-width row under a hairline, an arrow at its end (`FollowUps` on the
    site, `related` in the app). A follow-up pressed is asked at once, as if typed and sent; the
    composer keeps what was in it. A reload of the tab keeps them.
    No client makes questions of its own from an answer's sources: those read as generic.
  - A verse the answer turns on stands in it as its card: the reader's own compact card
    (`StudyVerse`), the key and the translation, the rest a tap away on the verse's sheet. The
    model asks for one by citing the verse alone on a line of its own, `(20:71)`, or a short run,
    `(20:71-73)`, a card each; when to is the `cards` prompt row's to say. A client that draws
    them sends `cards: true`, and only then is the model told of them, so an installed build
    without them is answered as before. The text kept is that citation, so a saved or shared chat
    opened where cards are unknown shows the link instead. `verseCards` in `ai-markup.ts` reads
    it, mirrored in `AiText` in both apps: words beside it, a verse that does not exist or more
    than `MAX_VERSE_CARDS` verses leave it a link. While an answer is written its last line waits
    until it is whole (`withoutOpenCard`). Only a chat draws cards: an overview and a page's
    account are not told of them. Copy takes the citation, not the verse's words.
  - A card comes in whole while an answer is written: its verse is read as its key arrives, what
    follows waits until the card has its words (2.5 seconds at most), and the card takes the house
    fade, or none under Reduce Motion. An answer already there stands at once. The site
    (`useReadCards` in `chat-view.tsx`) and both apps (`AiBlocks`) do the same.
  - A card can mark the words the answer turns on, in the accent on its wash. The model quotes
    them after the citation on the same line, `(20:71) "without my permission"`, which an older
    build reads as a link and a quote. The card shows the reader's own translation, so the client
    names it (`translation`, a column of `VERSE_LANGUAGES`), and where it is not the English each
    verse the model finds or reads is given to it in that language as well
    (`ai/reader-translation.ts`), to copy from. That is one more read of the verses found and the
    tokens of their text, for those readers alone. Each platform finds the phrase by its words
    (`phraseSpan` in `@ws/reader`, `VersePhrase` in both apps, tested on the shared
    `phrase.json`), whatever quotes, dashes or footnote marks stand between them. A phrase the
    verse does not hold marks nothing, nor does one that is over three quarters of the verse, so a
    saved or shared chat opened in another translation shows its cards unmarked.
  - Stop ends an answer where it is: the words written stand under "Stopped" with Try again,
    and a stopped answer is never context for the next question and never on a share. A failure
    offers Try again and keeps the words written. A question the model declined says
    "SubmissionAI does not answer that." (`DECLINED`) with no Try again. A day's allowance spent
    offers no Try again until it resets.
  - Copy takes an answer as plain text (`plainOf`).
  - Outside the reader the chat is one of the site's sheets (`SiteVerseSheets`), and the site's
    dock is its composer.
- **Scope.** The chat's More holds what the answers draw on (Answers from), the same scopes a
  search has, shown only before the first message. A conversation keeps its scope. A new chat starts
  from Everything, and one begun from a search or an overview takes the search's
  (`handScopeToChat`, `takeHandedScope`). Each message sends it: the first search and every
  search Claude makes stay within its sources, and Claude is told the reader narrowed it.
- **A chat about a work.** Ask on a work's page sends the work's id (`work`), on the site and in
  both apps, and the answer is given the work's own text rather than what a search of it finds
  (`library/work-text.ts`): whole up to 60,000 characters, which holds every newsletter issue,
  nearly every article and most recordings, and the first 12,000 of a longer one, whose rest is
  searched. The text is read from the index, or from the Library where the work is not indexed
  yet. The `work` prompt says how to answer about it. A source, shelf or document an editor
  turned off for answers is never given.
- **What answers leave aside.** Answers rest on the Quran and what Dr. Khalifa published. Books by
  other authors, the Quran Talk blog and Submitters Perspective issues dated after January 31,
  1990 are community writing: the Library keeps it and answers leave it out. The `system` prompt
  says so, and since overviews cited it regardless, it is also held back from the model: the
  Community section's AI switch is off, as is each later issue's, which `import_library_work`
  sets as it adds one, and the chat's search tool does not offer the blog. A newsletter
  passage's label names the Submitters Perspective, which printed other writers beside him.
- **Context.** A guest's message goes with the last eight finished turns before it
  (`finishedPairs`), each cut at 1500 characters (`MAX_TURNS`, `MAX_TURN_CHARS`), so a long chat
  never passes the 64 KB body cap. The library and the reviewed positions are each searched
  for the new message on its own, and once more joined with the question before it; the results
  are taken in turn, the joined search leading for a message of three words or fewer, which may
  still be a new subject. A message that answers a question the last reply put to the reader
  names no subject of its own, so it is answered from the joined search alone, the other only
  filling what that one left (`fillPassages`). The prompt says the question just asked governs
  and earlier turns are context for it.
- **Answering.** A chat thinks first and may search the library again, search the positions or
  read verses in full before it answers. The answer mode, **Fast** or **Deeper**, is a menu for
  a signed-in reader (`AnswerMode`), as the apps set it: a pill under "Ask anything." before the
  first question, each choice with its line and the deeper answers left today beneath, and in
  the chat's More. Fast is the default, and a guest's answers are always fast: Haiku 5.5 answers at low effort in two tool rounds at most (`FAST` in
  `wikisubmission.ts`), within 120 seconds and 12,000 tokens a round. Off, for a signed-in
  reader, Sonnet 5.5 is shown six more passages and two more positions, may take six rounds,
  thinks at high effort, and has 240 seconds and 24,000 tokens a round (`DEEP`). The dock holds no switch of its own. The choice is remembered in the browser and sent with each message (`deep: true`). The overview is
  one quick answer from Haiku 5.5, with thinking off. The details are in `ai-library.md`.
- **Practice questions.** In Fast and Deeper chat, a request for the Contact Prayer steps
  in English or a Turkish question such as "Namaz nasıl kılınır?" brings evidence into the
  first round. The service looks for 5:6 and 2:144 separately from their notes, passages in
  Appendix 15 on the units, The Key and movements, and timed transcript passages from
  Principles of Contact Prayer. For ablution it reads 5:6 and 4:43, for a missed prayer
  4:103, and for Friday prayer 62:9 and 62:10. Each gets its own recording clip. Missed
  and Friday prayers also get the relevant passage from Appendix 15. Missing a unit in
  congregation is a separate question. Fasting gets 2:183, 2:184, 2:185 and 2:187 without
  a recording or appendix lookup.
  For Zakat the service retrieves 6:141 and its footnote as distinct passages, 2:215 for
  recipients and the passage on income in Appendix 15. The rate belongs to the footnote
  and appendix. For Hajj it retrieves 3:97, 2:196, 2:197, 2:158, 2:198, 2:203 and 22:29,
  plus passages on the months and rites in Appendix 15. Neither needs a prayer recording.
  Short follow-ups can carry the previous topic forward. When practices share a question,
  each gets its first verse before the remaining references fill the budget.
  The web guide supplies clip times only. Each indexed passage keeps its
  own citation. These reads use the public, published index within the chosen sources and
  sections. Reviewed positions still lead. Ordinary search fills the remaining places in
  the same budget, including when a lookup fails. A chat opened on a work stays within it.
- **Streaming.** The chat asks with `stream=1` and the function answers in newline-delimited
  JSON: `text` parts to append, a `reset` when text turns out not to be the answer, then `done`
  with the answer as plain JSON would carry it, or `error`. A round's text is held until it is
  long enough not to be a note before a search, and taken back if a search follows anyway. What
  goes out is cleaned and footnoted as the finished answer is, and the finished answer replaces
  it at the end. A failure before the stream opens is plain JSON with its status. While nothing
  else goes out for 15 seconds the stream says `wait`, which clients ignore; the page gives up a
  stream silent for 45 seconds (`STREAM_IDLE_MS`). The page writes the text in a word at a time
  at a pace that follows it, or as it comes with reduced motion (`unfurl.ts`).
- **Sources** come as verse, appendix and introduction chips, then library excerpts (a
  recording at its minute, a newsletter page), each carrying its footnote's number where the
  answer cites it. A verse chip or a verse cited in the text opens in a sheet over the chat.
  On the site and both phones a verse and its footnote have separate labels, even when
  both open the same verse. The service marks the explanation with the existing `note`
  field. A raised number alone can point to any kind of source.
- **Evidence.** A verse read in context keeps its key. Each explanation returned beside it
  has its own numbered passage, shared with search in either order. A named footnote or
  appendix can become a raised number only when a matching public passage was supplied.
  A missing footnote never becomes a citation of the verse. An ordinary verse key is left
  alone, even when another source mentions it.
- **Crediting.** An answer states each point as plain fact and lets the footnote's number be the
  only sign of where it comes from. It opens no sentence on a work and does not say "footnote"
  or "appendix": those support the translation and are not the message. A work or its author is
  named only where the reader asked about it, where a quote's words must be someone's, or where
  two works differ (the `sources` prompt). It never speaks of passages, of a reviewed position
  as such, or of what the model was or was not shown (`system`, `positions`). A passage's label
  to the model (`ai/citations.ts`) says what it is and whose words it holds and never how to
  credit it: read on every passage, a label's wording outweighed the prompt's rule.
- **How AI text is set.** Every AI text reads alike, a chat's answer as a search's overview, a
  shared chat, the day's study and a topic's account: at the lead's size in the regular weight,
  headings in the heading role, paragraphs `md` apart. `AiText` on the site and `AiBlocks` in
  both apps set it and take no size from a caller.
- **The open conversation** is held in a store (`chat-session.ts`, read with `useChat` and
  `useChatPhase`), so an answer keeps arriving while the sheet is lowered. One answer at a time:
  a new message, a retry or the chat's own New chat stops the one on its way. It lives in the tab's
  session storage; a page left mid-answer marks that answer failed on return, and a saved
  conversation is read again from the account (`reread`).
- **Saved chats.** A conversation begun while signed in is saved to the account: its id is a
  UUID made in the browser, and each send names the conversation and a request id instead of
  carrying turns.
  - The service (`conversations.ts`) keeps the question with `ai_chat_begin`, reads the context
    from the conversation's own finished turns, writes the answer, and keeps it with
    `ai_chat_finish`, whole, stopped or failed with what was written. Both functions are the
    service role's alone, so no answer in a saved chat was written by the browser. A guest's
    turns are kept nowhere but the guest's tab.
    A saved answer is kept before the stream says `done`, in one quick call once its words are
    all out, so a reload or a question asked at once finds it; one that could not be kept is done
    with `unsaved: true`, which no client reads.
  - A repeated send is one message: a failed or stopped answer is replaced, an answered send
    refused. A conversation is held while an answer is written (a 150-second lease, 300 for a
    deeper answer), so two devices cannot write it at once. A send refused while held is a
    `busy` wait with the lease's time left.
    A reader is admitted one answer at a time as well (`reserve_ai_chat`), and the service
    writes on when a connection is lost without its knowing, as a phone's is once its app is
    suspended. So a send that ends `busy`, or whose stream broke, is most often waiting on its
    own first answer. Both apps wait it out with the dots still going: a kept conversation is
    read for that answer every two seconds and shown once the service has kept it, and a held
    send goes again after the service's wait, for no longer than the lease. The iOS app also
    asks the system for background time while an answer is on its way, which Android's process
    does not need. The site says an answer is being written, offers Try again once the wait
    has passed, and reads the conversation again when the send is told it is answered
    (`readAnswered`).
  - An answer written with a private Library passage among those it was given (`drewOnPrivate`)
    is marked protected: once the account loses that role it is left out of the context and
    withheld where it is read (`ai_conversation_messages`).
  - A saved chat whose session cannot be read fails with "Sign in again".
  - The toolbar holds Usage (the day's allowance, `AllowanceSummary`), Save this chat (a
    conversation begun as a guest), New chat once anything is said, and More, as the app's bar.
    More holds an account's Chats and the answer mode, then Answers from before the first
    message, or Share chat and Delete chat after it.
  - History (`chat-history.tsx`, `chat-saved.ts`) lists the account's chats, the latest first,
    thirty at a time, by period. A chat can be renamed (`rename_ai_conversation`) or removed,
    and History's More removes a stretch of them or all, asked first.
  - Share makes a link to the chat as it stands (`share_ai_conversation`); anyone with the link
    reads it at `/chat/<link>`, read-only and kept out of search, through
    `ai_shared_conversation`, which never shows an answer made from private material. Sharing
    again carries the same link on to the newer messages; Stop sharing takes it away. A guest's
    chat is shared through the `share` task, which verifies each answer's seal in order; seals
    and guest links expire after 30 days.
  - A guest's conversation comes with the reader to the account they sign in to only when the
    chat's own Sign in marked it (`carryOnSignIn`, `ws.chat.carry`), within fifteen minutes and
    once. Save this chat brings a guest's conversation into the account at the reader's asking,
    its messages marked imported; a link shows an imported answer's place, never its words.
  - The account's settings download every chat as JSON (`/api/chats/export`) and remove them
    all. The download and History on the site and in the app read a conversation's messages a
    page at a time in order (`apps/web/lib/read-all.ts`), since one answer stops at the API's
    1,000 rows. Summaries for long conversations and memory are not built.
- **Library search** (`GET ?task=library&q=`) answers `{ passages }` from the public sources
  beside the Quran. `sources` names the sources to search; without it, `BESIDE_THE_QURAN` in
  `tasks.ts`.
- **Reading a file into a work** (`POST ?task=library-extract` with `{ work, resource,
  revision }`, contributors only, no model): the dashboard's Library asks it to read a kept
  file's text into its work (`library/extract.ts`, called from
  `apps/web/app/dashboard/contributor/library/files.ts`). It spends none of the day.
- **Written ahead** (`pnpm db ai:write <kind>`). Reads production's Quran and library with the
  service role and writes no database: each kind leaves a SQL file under `.written` in
  `packages/db` for `pnpm db prod:run`, then `pnpm db prod:revalidate`. `--trial=` writes one
  and prints it. A run keeps what it has written and picks up where it stopped. A run is held to
  `--max-dollars` (5 unless named) at the list price: past it no new request starts and what is
  left waits for the next run. One key and one spend limit serve both the live service and
  these runs, so a run that is not a trial asks before it starts when a person is at the
  terminal. Where `.env` names `ANTHROPIC_WRITE_KEY`, the runs are billed to that key in its
  place and say so as they start: a large job then has a limit of its own. A writer's `max_tokens` leaves room for the model's thinking, which spends from the
  same allowance. The kinds:
  - `accounts`: every figure, theme, topic, sura and document, drafted through
    `answerFromLibrary` on Opus 5.6 at high effort, then judged on faithfulness, coverage, voice
    and clarity, one kept. `--kinds=` narrows it, `--drafts=` sets the drafts, `--fresh` writes
    chosen pages again.
  - `passages`: for each theme and figure without passages, three to eight chosen from the
    verses the verse notes tag with it, in reading order, at most 12 verses for a theme and 40
    for a figure, none overlapping (`checkPassages`), into `library_topic_passages`.
  - `verses`: a topic list made from the whole translation, then a note on every verse
    (`quran_verse_notes`): a gist, up to five related verses, up to four topics from the list,
    through the Batch API. Related keys that do not exist and topics not on the list are
    dropped.
  - `overviews`: a list of searches kept in queries.json to read and cut before the run, each
    written for Everything and for the Quran by `writeOverview`, the live task's own path. Only
    a useful one is kept. `--fresh` writes stored ones again and `--scopes=` narrows it.
  - `topics`: the Library's topic list, then every published work filed under one to six of
    them through the Batch API. A topic five works or more ask for is made, up to forty a run.
  - `contents`: what each published newsletter issue holds, its articles with their titles,
    signers and pages, kept in the work's `meta.contents` only where an issue lists nothing yet.
  - `descriptions`: two or three sentences about each published work that has text and no
    description, through the Batch API; the SQL writes only where the description is still
    empty. The prompt is `library/describe.ts`, which the hourly run shares. `--sql` leaves the
    SQL from what has come back so far. Requests the Batch API never answered are sent once
    more.
  - `positions`, `entries` and `compare`: `ai-positions.md`.
  - `today`: a day of the Daily reading, as the writer writes it (`writers.md`).
  - `eval`: the test questions, asked of the chat's own path and scored. It writes no SQL. A
    case is a question, what a right answer contains and must not, each point with the verse or
    work it comes from, and what code checks of it. Each question is asked several times, on the
    fast chat and, where marked, the deeper one. Code checks what code can: every verse key
    names a verse; a quotation with a verse's key right after it is that verse's words, in any
    of the site's translations or in Arabic, so a verse rendered in the answer's own words is
    caught; a longer quotation with no key beside it stands in a verse, a footnote, an appendix
    or what the model was shown (held against an English answer, and only counted in another
    language, where the works have no text); a card's marked words are in its verse; sums and
    claims of divisibility are right; the answer is in the reader's language; no work or author
    is named in a sentence and nineteen is not mentioned, unless the case allows it; the answer
    does not speak of what it was shown; no community source is cited; the verses and figures
    the case names are there. A judge on the writer's model then gives one verdict for each
    stated point and each must-not, and looks for a claim nothing supports, a point credited to
    a verse that only a footnote or an appendix states, advice nobody asked for, an argument
    against a view nobody raised, the answer speaking as God, a report on its own sources, a
    hedge, and a manner that does not fit the reader. The judge reads the cited verses in
    English and in the reader's translation, what the model searched for, and the practices its
    prompt handed it as already shown (what stands between `<practices>` tags, or the numbered
    rulings of a prompt written before them); the opening the prompts ask of a first reply is
    set aside and counted by code. A question a case marks as one to teach is asked as an
    exchange: the first reply, what a reader still thinking says back ("I'm not sure. What
    should I be noticing?", or the case's own words) and the reply to that, kept as one answer
    with the reader's words on a line between. The
    judge reads the two as one, code notes whether the first reply set a verse the points rest
    on and ended on a question, and a length is the second reply's. Each answer's trace is kept: the last request its path sent to Claude,
    read off the wire, so the service is not changed to be tested. The cases are kept out of
    this repository, since a question a prompt was tuned on tests nothing: `--questions=<file>`
    copies them in. Held cases are scored and reported as totals alone. `--plan` checks every
    reference against the Quran, writes the document an editor reviews the cases in and the
    estimate, and asks no model. One `--label` is one state of the prompts: a run under changed
    prompts is refused the old label, and a run reads the prompts once and holds them
    (`holdPrompts`), so an edit on the dashboard does not reach its later answers.
    `--prompts=<file>` answers under a draft of the prompts it names, a JSON object of prompt id
    to text, in place of the database's rows: a change is measured against production's library
    before it is live, and the report says it ran under a draft. A trial of a page's account
    (`ai:write accounts --trial=topic:Angels`) or of a day (`ai:write today --trial=<date>`)
    takes the same file and prints what it wrote, kept nowhere; a run that leaves SQL takes
    none, so no page is stored in words production does not hold. Two flags work over
    the answers a label already holds and write no new one. `--recheck` makes the code checks
    again from the kept traces and asks no model, so a check that is corrected costs nothing to
    apply. `--rejudge` gives again each verdict given under another wording of the judge's brief
    or by another judge; a verdict keeps a mark of its brief, and a report that mixes two says
    so. Three more read kept answers and ask no model. `--against=<label>` sets a run beside an
    earlier one: a question counts once, as the mean of its runs, the two are paired question by
    question, and a difference is called a change only where it is larger than twice its
    standard error and at least eight questions carry it; held cases enter as totals alone.
    `--sheet` writes about twenty open answers for a reader to mark, one a question, without the
    judge's verdicts, and after them findings the judge made on other answers (a point credited
    to a verse that does not state it, a claim nothing supports) with the words of the verses
    each names, to confirm or reject. Each list says beside itself what to write, and the sheet
    has a line for who marks it. `--marks` reads the marked sheet and lists where the reader and
    the judge differ, so the judge's brief is corrected before its verdicts are leaned on. A
    mark the sheet did not ask for stops it, with the line named: a tick beside a point may mean
    that the answer met it or that the point is right, and it is not guessed at. A sheet that
    holds any mark is never written over.
- **Who may ask, and how much.** Every call carries the site's public anon key or a verified
  session. By default guests have 5 messages a day and a burst of 2 a minute; members have 30
  messages, including up to 5 deeper answers, and a burst of 5 a minute. One answer may be in
  progress per guest address or account. A guest is counted by their IPv4 address whole, or by
  their IPv6 address's /64, stored as an HMAC hash keyed with `AI_GUEST_SECRET`, never as the
  address itself. Daily counts and burst state live in `ai_chat_usage`; the database locks the
  row when admitting a request. One call admits a chat (`reserve_ai_chat`): the reader's
  allowance, the answering lease and one of the service's answers for the day, or a refusal
  that takes none. The lease is longer than the answer's deadline; finishing or canceling
  releases it by request id (`finish_ai_chat`). A request counts once Claude takes it: earlier
  failures, a busy Claude and a refused request refund it, and stopping or failing after Claude
  took it still counts. Invalid input spends nothing.
  The service tracks guest and signed-in answers separately on the same daily row. A refund
  applies once to the matching lease and its original UTC day. Usage shows earlier totals
  without guessing who asked. The counters add no identifiers or chat text.
- **Managing allowances.** Developer > AI > SubmissionAI > Limits edits `ai_limits`, every edit
  in `content_changes`. An admin edits them (`save_ai_limits`); developers read them and reset
  allowances. Without a saved row, `ai_limit_settings` returns the defaults.
  `ai_chat_allowance` resolves the policy for an account or a guest. The Profile overview and
  the chat's Usage show a member's remaining messages and deeper answers with the reset time
  (`apps/web/components/ai-allowance.tsx`), read from `my_ai_allowance`. A guest reads their
  day from the service (`GET ?task=allowance`, through `ai_chat_allowance_of`). In the apps a
  guest's Usage ends on Sign in, the tinted glass action History and Bookmarks end on: the iOS
  app raises its sign-in sheet over Usage and lowers both once an account is in, so the arrival
  is not covered; Android lowers Usage and opens Settings.
- **Resets.** The Limits view resets selected accounts or every guest and member, each account
  its own reset and audit entry in `ai_allowance_resets`. A reset restores daily personal
  allowances; burst state, active locks and service-wide usage remain.
- **The service ceiling.** `ai_service_usage` holds separate daily allowances for answers and
  search overviews (3000 each by default) and searches (30000). Cached reads and removals spend
  none. Each live answer reserves in
  `ai_spend_reservations` what it may cost at its model's list price (`priceOf` in
  `models.ts`): every model round reserves its complete request before sending, with input
  bounded by its UTF-8 bytes and output at its token limit, and settles at its reported usage.
  A lost or incomplete response keeps the full reservation, and a round the reader stops
  settles at what it had used (`stoppedSpend` in `claude.ts`). Overviews have their own dollar
  ceiling (`service_overview_microdollars`) beside the other answers' (`service_microdollars`).
  Each address may have only so many overviews written a day (`ai_overview_usage`, 100 by
  default), refused with `overview_daily`. The ceilings are list prices, not the invoice.
  Embeddings and OpenAI's images are subject to their own provider limits. Daily ceilings reset
  at midnight UTC, survive deploys, and are editable under Limits; zero disables the group.
  Allowance storage failing refuses new work.
- **Burst protection and errors.** Coarse buckets protect Auth and all accounts at an address
  (60 a minute, 300 an hour); session verification is held to 30 a minute per address. Images
  have a 30-an-hour caller cap and other tasks 30 a minute. Forwarded addresses depend on the
  host proxy appending the last hop; Cloudflare's reader header is trusted only behind its
  published ranges. A limit refusal carries `reason`, `retryAfter` and, for daily limits,
  `resetsAt`, with 429 and `retry-after` before a stream, or an error part inside it. The chat
  shows the reason and reset time, Use Fast when deeper answers are spent, and Sign in for a
  guest's daily refusal. POST bodies are bounded to 64 KB and ten seconds; the `share` task
  alone reads up to 1 MB.
- **Caching.** A search ranked by meaning and a useful overview are `private, max-age=300` with
  `Vary: origin, authorization` (a task's `keep`); every other answer is `no-store`.
- **Health and the log.** `/health` answers 503 while a required variable is missing; without
  the anon key every task is 503 `config`. Each request leaves one JSON line: the task,
  anonymous or signed in, the status, milliseconds and any error kind, and when Claude answered,
  the model, its rounds and their tokens, with where the time went (`found_ms`, `first_ms`). A
  request the reader left is logged as 499.
- **Deadlines and stopping.** Every database call from the service ends within 15 seconds,
  retries included (120 in the indexer and the writers). A streamed reply that closes before
  Claude's `message_stop` is an upstream failure, never a finished answer. On SIGTERM the server
  takes no new request, finishes those in flight and the bookkeeping they left (`later`), and
  waits up to 110 seconds on a writer's job. The application's stop grace period is 130 seconds,
  under the 150-second lease; a deeper answer may run 240 seconds, so a deploy can cut one
  short.

## What it stores

- `ai_limits`: saved allowance settings, as content, logged in `content_changes`. Runtime usage
  is in `ai_chat_usage`, `ai_overview_usage`, `ai_service_usage`, `ai_spend_reservations` and
  `ai_allowance_resets`, which hold no conversation text. Guest rows and overview rows expire
  after a week of inactivity, service usage and reservations after thirty days. Member usage
  keeps only the current day's counts.
- `ai_conversations` (id, user_id, title from the first question, scope, work, the answering
  lease, times) and `ai_messages` (conversation, seq, role, text, sources, status, request_id,
  protected, imported, model): an account's saved chats, runtime data never copied down. An
  account reads its own alone; only the service writes them; removing a chat or closing the
  account removes its messages. `pnpm db check ai-chats` proves it.
- `ai_prompts`: content, one row a use (`system`, `paradigm`, `chat`, `cards`, `sources`, `work`,
  `positions`, `voice`, `lesson`, `overview`, `topic`, `sura`, `document`, and the Daily reading
  writer's `today-passage`, `today-topic`, `today-rules`, and for music and pictures `music-read`,
  `music-score`, `music-sound`, `artwork-subject`, `artwork-look`). A row missing or empty leaves the code's
  default in force, and an admin's first save of a prompt with no row adds it (`add_ai_prompt`),
  so a new prompt is editable once the site that lists it deploys. The service reads the rows at most once a minute, and a
  failed read keeps the prompts it had. Developers read them and admins edit them on the dashboard;
  a save is refused when the row was saved since it was read, and Use default, asked first, empties
  an edited row.
- `quran_overviews`: one account per figure, theme, topic, sura and document (`kind`, with
  `name` the key; `text`, `sources`, `model`, `generated_at`). `quran_verse_notes`: one row a
  verse (`gist`, `related`, `topics`, `model`, `generated_at`). `search_overviews`: `scope`,
  `query` (lowercased), `text`, `sources`, `model`, `generated_at`. All three are content,
  public to read and logged in `content_changes`. To redo an account, delete its row in
  production and the next library run writes it, or run `pnpm db ai:write accounts`.
- The AI library (`ai-library.md`).
- The browser: session storage holds the open conversation under `ws.chat.session`, its scope
  included, and `ws.chat.carry` while a guest is away signing in; local storage holds
  `ws.chat.fast` as `off` once a reader turns Fast off.
- Variables on the service, as `packages/db/ai.Dockerfile` lists and allows them:
  `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`,
  `OPENAI_API_KEY` and `AI_GUEST_SECRET`, all required; optional `AI_ALLOWED_ORIGINS`,
  `AI_MODEL`, `AI_DEEP_MODEL`, `AI_FAST_MODEL`, `OPENAI_MODEL`, `AI_WRITERS` and `ELEVENLABS_API_KEY` (the music studio,
  `docs/Features/music.md`; without it nothing is recorded or painted). On the web app: `NEXT_PUBLIC_AI_URL`.

## What it touches

The Quran search page, the chat, the dock, the AI library. Anthropic and OpenAI, outside this
repository.

## Decisions

- 2026-12-29: The prompt alone did not keep an overview's quotations exact, so every new overview
  is held to the topic pages' check and written again once when it fails. The owner had the
  stored overviews removed, so each is written fresh: do not run `pnpm db ai:write overviews`
  again without asking.
- 2026-12-29: The apps wait out a `busy` send and read a kept answer back. Leaving the iOS app
  while an answer was written suspended it within seconds; the connection was lost while the
  service wrote on, and the send asked again was refused as busy, then as answered, with the
  answer never shown. The site already read the answer back and is left as it is.

- 2026-12-29: Give the verse reader's notes the same numbers as search. In the 313 open
  traces of 3f and 3f-search, 124 had at least one note without a numbered counterpart.
  Across 483 turns, 266 of 394 distinct notes per turn lacked a number. Replaying the 394
  pairs with a simulated verse read and a fixed citation recovered the right note each time.
  This measures access to evidence. How often a new answer credits the right source still
  needs a fresh evaluation. Evaluation keeps the source lists of both replies
  separate so the judge and the human reviewer can tell what each raised number means.
  Old exchanges have no reliable boundary and show the combined labels without numbers.

- 2026-12-18: At the owner's request, the site's chat toolbar matches the app's: Usage, New chat
  and More, with Chats, the answer mode and Answers from moved into More.
- 2026-12-18: The owner asked that the stored pages follow the voice, handled as pages and not
  as chats. A topic's, a theme's and a figure's account now teach in the page's own form (see
  the accounts above), since a page cannot wait for a reply. Tried first on four pages under a
  draft: the first wording had every page speak of itself ("This page explains"), the second
  does not, and its quotations are word for word in the translation. A draft that credits the
  man in a sentence is written again, and a rewrite leaves a page an editor corrected.
- 2026-12-22: The owner read the twelve themes and found the form too predictable: every
  opening ended on a question and every section ran verse, question, answer. The owner also
  recalled that themes, figures and topics are one thing, topics. So the `theme` and `figure`
  prompts and modes are gone and one `topic` prompt writes every topic's page, in a form that
  varies its sections and asks only where the verses raise a question. On a verse the
  translation ties to a person, as 46:35, the owner's ruling is that it refers to him most
  accurately and is layered, so other plausible meanings can be drawn; the prompt says so.
- 2026-12-22: The owner read the looser pages and asked for three things: fewer citation marks
  (a page carried about 45, four a paragraph), the verses shown where the account speaks of
  them as a chat shows them, with the list of verses that closed the Overview retired and the
  way into SubmissionAI in its place, and bold. The `topic` prompt follows, and the topic's
  page on the site and in both apps.
- 2026-12-23: Two of the twelve looser pages closed a quotation they never opened, found only
  by a search after the run and mended by hand. Before the other 170 pages are written the
  writer names such a line itself, with a card no screen would draw, and writes the page
  again. Over the 380 drafts kept from earlier runs it names those two pages and no other.
- 2026-12-23: At the owner's request the writer and the judge moved from Opus 5.5 to Opus 5.6
  (`WRITER` in `ai/models.ts`), at the same price. The chat's models did not change. A draft's
  record now names the model that wrote it, and its page is stored under that name.
- 2026-12-22: The twelve themes were written first, one draft a page. Of 350 quoted stretches
  three were not their verse's words (a word changed to fit the sentence twice, a sentence
  left out once), so the writer now reads a quotation against the verse cited beside it and
  writes such a page again.
- 2026-12-18: The owner chose a voice that teaches: on a question of meaning, belief or whether
  a thing is allowed, a chat lays out the verses with the context a reader needs to think about
  them, puts questions to the reader, and says the answer once they have said something back.
  It is to steer a reader's mind and not to drive it, in a dialogue and not a quiz with a blunt
  answer behind it, and to sound like someone: a person's habits of noticing, slowing down and
  dry humor, never a body or a past. It runs against this document's own measure of an answer,
  which had every answer come first, so the measure follows: such a question is asked as an
  exchange with a reader who is still thinking, and judged over both replies. A number, a
  practice, a fact and a reader in need or in distress are answered at once; a reader who asks
  outright is told; no reader leaves a conversation not told. Nothing is published until the
  draft is run against the same questions as what production answers today. Trial runs showed
  the fast chat laying a lesson out well and then, in about half its second replies, saying
  what to notice and never the answer. So that is not left to the voice's wording: beside the
  reader's words in every reply after the first, the service repeats what they asked before
  and adds the `lesson` prompt. It has a reply that follows a lesson settle that question in
  its first sentence and then give the whole answer, and has any other reply leave it aside.
  A lesson is not told by its last mark: in the full run one lesson in ten ended on a word to
  read again and not on a question, and a line sent only after a question mark missed them.
  The full run of that draft then showed what the reply after a lesson was written from. A
  reader's "I'm not sure, what should I be noticing?" was searched on its own words, and the
  reviewed positions only on them, so the reply that settles the question was handed passages
  beside the point (a third of them shared with the lesson's) and positions on other subjects.
  In the 85 such exchanges of that run, every one of the 473 passages the reader's own words
  found was a machine transcript of a recording, five of them among the lesson's; of the 473
  the joined search found, 356 were the lesson's. So a message that answers the last reply's
  question is answered from the joined search alone, for passages and positions both, and its
  own words only fill what that search left. The 39 questions that touches were then run
  again: on the fast chat the lesson exchanges state 79% of their right points, against 75%
  before the search was corrected and 81% in what production answers, and say something
  nothing supports in 11 of 69, against 16 and 9. With the questions the search does not
  touch, the draft states 78% of the right points on the fast chat against 80%, within the
  run-to-run error, and breaks a rule in fewer answers. The code's defaults for `system`,
  `chat`, `cards` and `voice` are that draft's words, and production's rows have been since
  December 18: the teaching voice is what a chat answers in.
- 2026-12-17: The prompts a chat is sent were rewritten so each rule is said once, and the
  code's defaults are the same words. `system` holds who the AI is, what it answers from and
  leaves aside, fifteen rules and the practices, which stand between `<practices>` tags;
  `paradigm` what settles a matter and the messenger's role, said as what is so, with what is
  left open said to be open; `chat` how a question is read, the first reply and the turns;
  `sources`, `voice` and `cards` changed by a sentence or a paragraph each. The owner settled
  the doctrine the rewrite waited on, in words the prompts now carry. It was run
  twice as a draft against the same questions before any row changed. The first draft moved a
  rule from the numbered list to a paragraph and advice nobody asked for doubled on the fast
  chat, so where a rule stands is part of the rule. The second answered as well as what it
  replaced on every headline measure and named a work in a sentence a fifth as often (14% of
  answers to 3%); a point credited to a verse that does not state it did not move under either,
  which is left to code. The rule on how a citation is written stays in `system`, though
  `cards` says it too: an overview and a chat from a client that draws no cards are never sent
  `cards`, and neither was among the questions measured.
- 2026-12-17: A chat begun on a work is given the work. It was only searched, by the question's own
  words and for two passages a document at most, so "Explain it simply" on an article found little
  or nothing of it. The standing instructions also leave community writing out of answers, and an
  article given to them was declined. That rule stands: it is about what a teaching rests on. The
  `work` prompt sets explaining what the reader has open apart from it, with the work's claims kept
  as its own. A search of one work is no longer held to two passages.
- 2026-12-17: At the owner's request, the writing can be billed to a key of its own. A key
  put in `.env` as `ANTHROPIC_API_KEY` did nothing under `pnpm secrets run`, since the file fills
  only what the environment has not set and the catalog sets that name. `ANTHROPIC_WRITE_KEY` is
  outside the catalog, so the file supplies it and `ai-write.sh` hands it to the writer as its
  key. The run still reads production's library with the catalog's credentials.
- 2026-12-17: Answers are measured before they are changed. `pnpm db ai:write eval` asks a set
  of questions several times each, since one question was answered differently from run to run,
  checks by code what code can check and leaves a judge only the rest, one verdict a stated
  point. A third of the questions are held back and read as totals alone, and the set stays out
  of the public repository, so a prompt is not tuned to the test. The trace is read off the
  request rather than handed out by the service, so nothing a reader's answer runs through
  changed. A change to a prompt is tried as a draft file against the same questions before the
  row is edited, never by editing production to see. The judge was then read against a second
  reader's marks on twenty answers and sixteen of its findings. On the questions' own points
  they agreed. Of its findings that an answer states something nothing supports, fewer than half
  held: the rest were the answer's own reasoning on a verse it quotes, a verse said again in
  other words, or advice it credits to no one. The brief now lists only what an answer gives as
  scripture, a ruling or a fact of its sources, and reads a verse with its passage. Every
  verdict was then given again under it: more of its findings held against a second sheet, and
  the checks whose wording had not changed also read more leniently, 52 verdicts against 13. So
  a corrected brief moves more than the lines it rewrites, the kept answers are judged again
  after every correction, and two runs are compared only under one brief. The first draft run
  showed a second way a measure moves with no answer behind it: the judge was handed a
  prompt's practices only where they stood as numbered lines under one heading, the draft set
  them out otherwise, and its own hours and units were counted against it. The practices are
  named by `<practices>` tags now, and a run says how many answers it judged with nothing told
  as already shown.
- 2026-12-17: At the owner's request, a card never marks its whole verse: a mark draws the eye to a
  part among the rest. The `cards` prompt said so and answers did it regardless, so each platform
  leaves a phrase over three quarters of its verse unmarked, in saved chats as well.
- 2026-12-17: At the owner's request, a chat talks as a person does, working the question through
  with the reader, sets the words an answer comes down to in bold, and cites a run of sentences on
  one source once. The `voice` prompt says so, for chats alone. It keeps asides out of rulings,
  numbers and practices and away from a reader in distress, and never hedges a verse. How many
  verses an answer shows follows from the question, with no figure given.
- 2026-12-17: A footnote is labeled to the model by its verse and an n ("12:9n"), not "The
  translation's footnote to 12:9", since answers repeated the label as the one speaking. Over the
  last eight test answers one still named an appendix.
- 2026-12-17: At the owner's request, the dashboard adds a prompt's row on its first save. It saved
  only to a row that was there, so each new prompt read as closed until a row was put in by hand.
  A function adds it rather than an insert grant, which no browser role holds on any table.
- 2026-12-17: Answers still named footnotes and appendices in their sentences ("Appendix 37 works
  this out further", "The translation's footnote to 2:178 holds"). The line beside the question
  forbade it of works, issues and authors and named neither, while the defaults offered "as Appendix
  1 sets out" as the way to mention one. The line now names both and the defaults no longer offer
  it. An edited `system` or `paradigm` row may still, until it is edited or set to default. The line
  itself, and the one on reviewed positions, were constants in the service; at the owner's request
  they are the `sources` and `positions` prompts, edited on the dashboard as the others are.
- 2026-12-17: At the owner's request, a chat's answer is built along its verses: each point said,
  the verse that establishes it shown as its card with the words that make the point marked, and
  the reasoning carried on to the next. The `cards` prompt
  leads with it. It keeps the standing rule that an answer explains and does not string quotes
  together: a verse with no point of its own beside it is left out. The other verses and the
  works are cited within the sentences as before.
- 2026-12-17: At the owner's request, a card marks the part of its verse the answer points at, in
  every translation the reader offers. The words are quoted as text rather than counted as places,
  since a model copies words more surely than it counts them, and a wrong copy marks nothing
  rather than the wrong words.
- 2026-12-17: At the owner's request, a chat's answer can show a verse as its card, on the site and
  in both apps. The form is a citation alone on its line rather than a tag of its own, so the
  stored words stay plain and every older build still links it, and the flag is the client's
  (`cards`), as `followUps` is. The instructions are a prompt row of their own, since the `chat`
  row is edited in production and would not take a change to its default. The card is the compact
  one, so an answer stays the thing being read.
- 2026-12-16: The questions offered after an answer ask about the verses, never about a footnote
  or an appendix ("What do the footnotes say about") unless the conversation is about one: they
  support the translation and are not the message. The `follow-ups` default says so; a row edited
  on the dashboard keeps its own wording until it is edited or set to default. The quick model
  reads the answer without its sources' numbers, which it took for footnotes ("What does
  footnote 1 say")
  (`ai/follow-ups.ts`). What may be asked stays the prompt row's to say; no code filters a
  question by its subject.
- 2026-12-16: A verse key before a colon is a link ("2:51: when we summoned"), on the site and in
  both apps; a colon counts against a key only where a figure follows it, as in a time of three
  parts. A numbered list's markers take the width of its last, so an item past the ninth starts
  where the first nine do, in both apps; the site's lists hang their markers already.
- 2026-12-15: The apps' Usage told a guest that signing in gives more and offered no way to do
  it. It ends on the app's Sign in action, as the other guest footers do.
