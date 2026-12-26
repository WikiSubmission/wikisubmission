// The days of the Daily reading without a model or a database: the schedule from dates to the
// list's passages and topics, the list woven so neighbors differ, and the model's day and its cards
// checked against a fixture of the text, good and bad, down to the SQL a day loads with.
import { assert, assertEquals, assertThrows } from "@std/assert";
import { hasVerse } from "../../../../../quran/src/keys.ts";
import type { VerseRow } from "./quran-text.ts";
import {
  type AskedDay,
  addDays,
  BACK_LENGTH,
  bookOf,
  CARD_VERSES,
  CARDS,
  type Card,
  cardProblem,
  contextOf,
  DAY_BOUND,
  type DayCard,
  DEEPER,
  dayFrom,
  daySchema,
  dayStatement,
  deeperIn,
  type Entry,
  FRONT_LENGTH,
  FURTHER,
  keysBetween,
  type Line,
  LONGEST_PASSAGE,
  latest,
  MAX_HEADING,
  MAX_THEME,
  PARAGRAPH_LENGTH,
  PASSAGES,
  planFor,
  planOf,
  promptVersion,
  REMINDER_LENGTH,
  readingsFrom,
  readTodayPrompts,
  SCHEDULE,
  STUDY_QUOTES,
  SUBJECT_TOPICS,
  surasOf,
  TODAY_PROMPT_VERSION,
  TODAY_START,
  todayPrompts,
  topicKeys,
  VERSE_WORDS,
  WORSHIP_TOPICS,
  wordsProblem,
} from "./today.ts";

// ---------------------------------------------------------------------------------------------
// The schedule

Deno.test("a date's entry is its day count since the start, round the list", () => {
  assertEquals(planOf(TODAY_START).entry, SCHEDULE[0]);
  assertEquals(planOf(addDays(TODAY_START, 5)).entry, SCHEDULE[5]);
  assertEquals(planOf(addDays(TODAY_START, SCHEDULE.length + 3)).entry, SCHEDULE[3]);
  assertEquals(planOf(addDays(TODAY_START, 40)), planOf(addDays(TODAY_START, 40)));
  assertThrows(() => planOf("2026-11-22"));
  assertThrows(() => planOf("2026-13-01"));
  // A passage day reads its one passage; a topic day is kept under its key.
  const throne = planFor(TODAY_START, PASSAGES[0] as Entry);
  assertEquals([throne.kind, throne.unit], ["passage", "passage 2:254 to 2:260"]);
  const prayers = planFor(TODAY_START, WORSHIP_TOPICS[0] as Entry);
  assertEquals([prayers.kind, prayers.unit], ["topic", "topic contact-prayers"]);
});

const LISTS = [PASSAGES, WORSHIP_TOPICS, SUBJECT_TOPICS];
const listOf = (e: Entry) => LISTS.findIndex((l) => l.includes(e));
const keyOf = (key: string) => key.split(":").map(Number) as [number, number];

Deno.test("the list holds every entry once, with no shape to the week", () => {
  const all = LISTS.flat();
  assertEquals(SCHEDULE.length, all.length);
  assertEquals(new Set(all.map((e) => e.key)).size, all.length);
  assertEquals(new Set(SCHEDULE).size, all.length);
  // The passages and the topics are mixed through the list, not gathered on certain days.
  const week = (start: number) =>
    SCHEDULE.slice(start, start + 7)
      .map((e) => e.kind)
      .join(" ");
  assert(week(0).includes("passage") && week(0).includes("topic"), week(0));
  assert(week(70).includes("passage") && week(70).includes("topic"), week(70));
});

Deno.test("no two days running share a sura or take topics of the same list, round the list too", () => {
  SCHEDULE.forEach((a, i) => {
    const b = SCHEDULE[(i + 1) % SCHEDULE.length] as Entry;
    const shared = surasOf(a).filter((s) => surasOf(b).includes(s));
    assertEquals(shared, [], `${a.key} then ${b.key}`);
    assert(a.kind === "passage" || listOf(a) !== listOf(b), `${a.key} then ${b.key}`);
  });
});

Deno.test("every entry is whole, and every passage's verses exist in the book", () => {
  assertEquals(PASSAGES.length >= 50, true);
  assertEquals(WORSHIP_TOPICS.length >= 20, true);
  assertEquals(SUBJECT_TOPICS.length >= 50, true);
  for (const p of PASSAGES) {
    assertEquals(p.kind, "passage");
    assertEquals([p.passages.length, p.terms.length, p.appendices], [1, 0, undefined], p.key);
  }
  for (const t of [...WORSHIP_TOPICS, ...SUBJECT_TOPICS]) {
    assertEquals(t.kind, "topic");
    assert(t.terms.length > 0, t.key);
  }
  for (const e of LISTS.flat()) {
    assert(/^[a-z0-9-]+$/.test(e.key), e.key);
    // A working title; the model's title is held to MAX_THEME, bettering a longer one.
    assert(e.name.length >= 3 && e.name.length <= 50, e.name);
    assert(e.about.length > 10 && e.passages.length > 0, e.key);
    for (const [from, to] of e.passages) {
      const [a, b] = keyOf(from);
      const [c, d] = keyOf(to);
      assert(hasVerse(a, b) && hasVerse(c, d), `${e.key} ${from} to ${to}`);
      assert(a < c || (a === c && b <= d), `${e.key} ${from} to ${to}`);
    }
    for (const n of e.appendices ?? []) {
      assert(n >= 1 && n <= 38, `${e.key} appendix ${n}`);
    }
  }
  // A passage may run across suras, and reads each of them.
  const hoarding = PASSAGES.find((p) => p.key === "hoarding") as Entry;
  assertEquals(hoarding.passages, [["102:1", "104:9"]]);
  assertEquals(surasOf(hoarding), [102, 103, 104]);
});

// ---------------------------------------------------------------------------------------------
// A fixture of the text: Sura 12, 4 to 19, as the translation has it

const SURA_12: Array<[number, string]> = [
  [
    4,
    'Recall that Joseph said to his father, "O my father, I saw eleven planets, and the sun, and the moon; I saw them prostrating before me."',
  ],
  [
    5,
    "He said, \"My son, do not tell your brothers about your dream, lest they plot and scheme against you. Surely, the devil is man's worst enemy.",
  ],
  [
    6,
    '"Your Lord has thus blessed you, and has given you good news through your dream. He has perfected His blessings upon you and upon the family of Jacob, as He did for your ancestors Abraham and Isaac before that. Your Lord is Omniscient, Most Wise."',
  ],
  [7, "In Joseph and his brothers there are lessons for the seekers."],
  [
    8,
    'They said, "Joseph and his brother are favored by our father, and we are in the majority. Indeed, our father is far astray.',
  ],
  [
    9,
    '"Let us kill Joseph, or banish him, that you may get some attention from your father. Afterwards, you can be righteous people."±',
  ],
  [
    10,
    'One of them said, "Do not kill Joseph; let us throw him into the abyss of the well. Perhaps some caravan can pick him up, if this is what you decide to do."',
  ],
  [
    11,
    'They said, "Our father, why do you not trust us with Joseph? We will take good care of him.',
  ],
  [12, '"Send him with us tomorrow to run and play. We will protect him."'],
  [
    13,
    'He said, "I worry lest you go away with him, then the wolf may devour him while you are not watching him."',
  ],
  [
    14,
    'They said, "Indeed, if the wolf devours him, with so many of us around, then we are really losers."',
  ],
  [
    15,
    'When they went away with him, and unanimously decided to throw him into the abyss of the well, we inspired him: "Some day, you will tell them about all this, while they have no idea."',
  ],
  [16, "They came back to their father in the evening, weeping."],
  [
    17,
    'They said, "Our father, we went racing with each other, leaving Joseph with our equipment, and the wolf devoured him. You will never believe us, even if we were telling the truth."',
  ],
  [
    18,
    'They produced his shirt with fake blood on it. He said, "Indeed, you have conspired with each other to commit a certain scheme. All I can do is resort to a quiet patience. May GOD help me in the face of your conspiracy."',
  ],
  [
    19,
    'A caravan passed by, and soon sent their waterer. He let down his bucket, then said, "How lucky! There is a boy here!" They took him along as merchandise, and GOD was fully aware of what they did.',
  ],
];

const rows: VerseRow[] = [
  {
    key: "1:1",
    sura: 1,
    verse: 1,
    text: "In the name of GOD, Most Gracious, Most Merciful.",
  },
  ...SURA_12.map(([verse, text]) => ({
    key: `12:${verse}`,
    sura: 12,
    verse,
    text,
  })),
  {
    key: "12:100",
    sura: 12,
    verse: 100,
    text: "He raised his parents onto the throne.",
  },
];
const book = bookOf({
  rows,
  headings: new Map([
    ["12:9", "Joseph's Fate Already Decided by God"],
    ["12:15", "Believers are Blessed with God's Assurances"],
    ["12:19", "Joseph is Taken to Egypt"],
  ]),
  notes: new Map([
    ["12:9", "We learn from Joseph's dream that he was destined for a bright future."],
  ]),
  titles: new Map([
    [1, "The Key"],
    [12, "Joseph"],
  ]),
  noted: new Set(rows.map((r) => r.key)),
});
const joseph: Entry = {
  key: "joseph-brothers",
  kind: "passage",
  name: "Joseph and his brothers",
  about: "Joseph's dream, and his brothers' plot against him.",
  terms: [],
  passages: [["12:4", "12:19"]],
};
const plan = planFor(TODAY_START, joseph);
const context = contextOf(book, plan);

const card = (front: string, back: string, verses: string[], deeper: Card[] = []): DayCard => ({
  front,
  back,
  verses,
  deeper,
});

/** The deck as the model should write it: seven cards on the day's verses, one going deeper. */
const cards = (): DayCard[] => [
  card(
    "What did Joseph see in his dream?",
    "Eleven planets, the sun and the moon, all prostrating before him.",
    ["12:4"],
    [
      card(
        "When does the dream come true?",
        "When he raises his parents onto the throne, at the end of his story.",
        ["12:100"],
      ),
    ],
  ),
  card(
    "Why did Jacob tell Joseph to keep the dream to himself?",
    "So his brothers would not plot and scheme against him, since the devil is man's worst enemy.",
    ["12:5"],
  ),
  card(
    "Why were the brothers jealous?",
    'They said Joseph and his brother were "favored by our father," though the rest of them were the majority.',
    ["12:8"],
  ),
  card(
    "What did one brother say in place of killing him?",
    "To throw him into the abyss of the well, where some caravan might pick him up.",
    ["12:10"],
  ),
  card(
    "What did God tell Joseph at the bottom of the well?",
    'That one day he would tell his brothers about all this, "while they have no idea."',
    ["12:15"],
  ),
  card(
    "How did Jacob answer the shirt with fake blood?",
    'He saw through the scheme and said, "All I can do is resort to a quiet patience."',
    ["12:18"],
  ),
  card(
    "What did the waterer find when he let down his bucket?",
    'A boy. He called out, "How lucky! There is a boy here!"',
    ["12:19"],
  ),
];

/** A day as the model should write it. */
const good = (): AskedDay => ({
  theme: "Joseph and his brothers",
  cover_sura: 12,
  verse: "12:15",
  heading: "God speaks to the one in the well",
  reminder:
    "God told Joseph at the bottom of the well that he would one day tell his brothers all of this. Hold on to His promise today.",
  study: {
    context:
      "The passage opens the story of Joseph near the start of his sura. Jacob speaks first, to his young son, about a dream; then the brothers speak among themselves, out of their father's hearing.",
    paragraphs: [
      "Joseph tells his father of a dream in 12:4: eleven planets, the sun and the moon bowing before him. Jacob sees what it means and tells him to keep it from his brothers.",
      "The brothers are jealous of how much their father loves Joseph. They talk of killing him, settle on throwing him into a well, and bring Jacob his shirt with fake blood on it.",
      "At the bottom of the well God tells Joseph that one day he will tell his brothers all of this. Jacob, who can see through the lie, answers it with a quiet patience, and a caravan comes by and finds the boy.",
    ],
    quotes: [
      {
        key: "12:4",
        quote:
          "O my father, I saw eleven planets, and the sun, and the moon; I saw them prostrating before me.",
        after: 0,
      },
      {
        key: "12:15",
        quote: "Some day, you will tell them about all this, while they have no idea.",
        after: 2,
      },
    ],
    further: [
      {
        from: "12:100",
        to: "12:100",
        why: "The dream of 12:4 comes true when his parents are raised onto the throne.",
      },
    ],
  },
  cards: cards(),
});

Deno.test("the day's request: the passage with its headings and footnotes, and the cards asked", () => {
  assertEquals(context.within, keysBetween(book, "12:4", "12:19"));
  assert(
    context.prompt.includes(
      "Today reads one passage, chosen for its subject: Joseph and his brothers. Joseph's dream",
    ),
  );
  assert(context.prompt.includes("The passage is 12:4 to 12:19, from Sura 12, Joseph."));
  assert(!/walk|in order|weekday|Friday|weekend/i.test(context.prompt.split("Write:")[0] ?? ""));
  assert(context.prompt.includes("[Heading: Joseph is Taken to Egypt]"));
  assert(context.prompt.includes("[Footnote to 12:9: We learn"));
  assert(context.prompt.includes("a deck of cards"));
  assert(
    !/\b(who am i|rounds?|challenges?|games?)\b/i.test(context.prompt),
    "the request names no game",
  );
  // Where the passage sits, for the study's context: the sura's length and headings.
  assert(
    context.prompt.includes(
      "Where it sits: Sura 12, Joseph, runs 17 verses; its headings: 12:9 Joseph's Fate Already Decided by God;",
    ),
  );
  // A passage day's schema asks no passage; a topic's does. Both ask a study and the cards, a
  // card's deeper cards with no deeper of their own.
  assertEquals("passage" in daySchema("passage").properties, false);
  assertEquals("passage" in daySchema("topic").properties, true);
  type Shape = {
    required: string[];
    items: Shape;
    properties: Record<string, Shape>;
  };
  const props = daySchema("passage").properties as Record<string, Shape>;
  assertEquals(props.study?.required, ["context", "paragraphs", "quotes", "further"]);
  assertEquals(props.cards?.items.required, ["front", "back", "verses", "deeper"]);
  assertEquals(props.cards?.items.properties.deeper?.items.required, ["front", "back", "verses"]);
});

Deno.test("a good day keeps its cards in order, the deeper cards with them", () => {
  const made = dayFrom(good(), { book, context });
  assertEquals(made.problem, null);
  assertEquals(made.dropped, []);
  assert(made.day);
  assertEquals(
    made.day.cards.map((c) => c.verses[0]),
    ["12:4", "12:5", "12:8", "12:10", "12:15", "12:18", "12:19"],
  );
  assertEquals(made.day.cards[0]?.deeper, [
    {
      front: "When does the dream come true?",
      back: "When he raises his parents onto the throne, at the end of his story.",
      verses: ["12:100"],
    },
  ]);
  assertEquals(deeperIn(made.day.cards), 1);
  // Kept tidy: single spaces, no edges, a verse named twice named once.
  const loose = good();
  loose.cards[1] = {
    ...card("  Why did Jacob   tell Joseph to keep the dream?", (loose.cards[1] as DayCard).back, [
      "12:5",
      " 12:5",
    ]),
  };
  const tidied = dayFrom(loose, { book, context }).day?.cards[1];
  assertEquals(
    [tidied?.front, tidied?.verses],
    ["Why did Jacob tell Joseph to keep the dream?", ["12:5"]],
  );
});

Deno.test("a card rests on the day's verses; a deeper card on any verse that exists", () => {
  const a = good();
  a.cards.push(
    card(
      "What is the first verse of the Quran?",
      "In the name of GOD, Most Gracious, Most Merciful.",
      ["1:1"],
    ),
  );
  a.cards.push(
    card(
      "What did the caravan do with Joseph?",
      "They took him along as merchandise and sold him.",
      ["12:20"],
    ),
  );
  (a.cards[1] as DayCard).deeper = [
    card("Where does the Quran open?", "With God's name, Most Gracious and Most Merciful.", [
      "1:1",
    ]),
    card("Is there more to Joseph's story?", "It runs to the end of his sura, many verses on.", [
      "12:400",
    ]),
  ];
  const made = dayFrom(a, { book, context });
  assertEquals(made.day?.cards.length, 7);
  assertEquals(
    made.day?.cards[1]?.deeper.map((d) => d.verses[0]),
    ["1:1"],
  );
  assertEquals(made.dropped, [
    'card "What is the first verse of the Quran?": it rests on 1:1, which is not one of the day\'s verses',
    'card "What did the caravan do with Joseph?": it rests on 12:20, which is not a verse',
    'deeper card "Is there more to Joseph\'s story?": it rests on 12:400, which is not a verse',
  ]);
});

Deno.test("a card quotes its verses word for word, and its back says more than its front", () => {
  const check = (c: Card, allowed = (k: string) => context.within.includes(k)) =>
    cardProblem(c, { book, allowed, fronts: new Set() });
  // A quote not word for word, or from a verse the card does not name, is refused.
  assert(
    check(
      card("What did Jacob say?", 'He said, "I can only be patient and quiet."', ["12:18"]),
    )?.includes("not word for word"),
  );
  assert(
    check(
      card("What did Jacob say?", 'He said, "All I can do is resort to a quiet patience."', [
        "12:17",
      ]),
    )?.includes("not word for word"),
  );
  // A quote may close a sentence of the card's own, and begin with a capital the verse does not.
  assertEquals(
    check(
      card(
        "Who are favored, the brothers say?",
        '"Joseph and his brother," who are "Favored by our father."',
        ["12:8"],
      ),
    ),
    null,
  );
  // Part of a word is no quote.
  assert(
    check(
      card("What did they say?", 'Something "ndeed, our father" said of him.', ["12:8"]),
    )?.includes("not word"),
  );
  // An exclamation mark or a dash is the verse's alone.
  assert(
    check(
      card("What did the waterer say?", "He was lucky, he said! There was a boy.", ["12:19"]),
    )?.includes("exclamation"),
  );
  assert(
    check(
      card("What did the waterer find?", "A boy - and he took him along.", ["12:19"]),
    )?.includes("dash"),
  );
  assert(
    check(
      card("What does 12:400 tell?", "It tells of what happened to Joseph later.", ["12:19"]),
    )?.includes("12:400"),
  );
  assert(
    check(
      card("Who threw Joseph in the well?", "The Muslims of his family, his brothers.", ["12:15"]),
    )?.includes("translation does not use"),
  );
  assert(
    check(
      card("Did Joseph see the eleven planets?", "Yes, Joseph did see the eleven planets.", [
        "12:4",
      ]),
    )?.includes("says the front again"),
  );
  assert(
    check(card("Short?", "A back long enough to keep.", ["12:4"]))?.includes(
      "the front is 6 characters",
    ),
  );
  assert(
    check(card("What did Joseph see?", "Planets.", ["12:4"]))?.includes("the back is 8 characters"),
  );
  assert(
    check(card("What did Joseph see?", "Eleven planets, the sun and the moon.", []))?.includes(
      "names 0 verses",
    ),
  );
  assert(
    check(
      card("What did Joseph see?", "Eleven planets, the sun and the moon.", [
        "12:4",
        "12:5",
        "12:6",
        "12:7",
      ]),
    )?.includes("names 4 verses"),
  );
  assert(
    check(
      card(
        `What did Joseph see ${"in the dream ".repeat(12)}?`,
        "Eleven planets, the sun and the moon.",
        ["12:4"],
      ),
    )?.includes("the front is"),
  );
});

Deno.test("no two cards ask the same, a card leads to two deeper cards, a day holds ten", () => {
  const a = good();
  a.cards.push(
    card("What did Joseph see in his dream ?", "The sun, the moon and eleven planets.", ["12:4"]),
  );
  (a.cards[0] as DayCard).deeper.push(
    card("Why were the brothers jealous?", "Their father favored Joseph and his brother.", [
      "12:8",
    ]),
    card("Who raised whom onto the throne?", "Joseph raised his parents onto the throne.", [
      "12:100",
    ]),
    card("Whom did Joseph honor at the last?", "His parents, raised upon the throne beside him.", [
      "12:100",
    ]),
  );
  const made = dayFrom(a, { book, context });
  assertEquals(made.day?.cards[0]?.deeper.length, 2);
  assertEquals(
    made.day?.cards[0]?.deeper.map((d) => d.front),
    ["When does the dream come true?", "Who raised whom onto the throne?"],
  );
  assertEquals(made.dropped, [
    'card "What did Joseph see in his dream ?": another card asks the same',
    'deeper card "Why were the brothers jealous?": another card asks the same',
    'deeper card "Whom did Joseph honor at the last?": past the 2 a card leads to',
  ]);
  // Past ten, the rest are dropped.
  const many = good();
  for (let i = 1; i <= 4; i++) {
    many.cards.push(
      card(`What else happens, part ${i}?`, `The brothers come home weeping, part ${i}.`, [
        "12:16",
      ]),
    );
  }
  const long = dayFrom(many, { book, context });
  assertEquals(long.day?.cards.length, CARDS[1]);
  assertEquals(long.dropped, ['card "What else happens, part 4?": past the 10 a day holds']);
});

Deno.test("a day with fewer than six cards left is not written, and says what was dropped", () => {
  const a = good();
  a.cards = a.cards.slice(0, 6);
  (a.cards[5] as DayCard).verses = ["1:1"];
  const made = dayFrom(a, { book, context });
  assertEquals(made.day, null);
  assertEquals(made.problem, "only 5 cards passed the checks; a day holds 6 to 10");
  assert(made.dropped.some((d) => d.includes("not one of the day's verses")));
  assertEquals(
    dayFrom({ ...good(), cards: good().cards.slice(0, 6) }, { book, context }).problem,
    null,
  );
});

Deno.test("a quote not word for word is dropped, one after no paragraph set at the end", () => {
  const a = good();
  a.study.quotes[1] = {
    key: "12:15",
    quote: "One day you will tell them all about it.",
    after: 1,
  };
  a.study.quotes.push({
    key: "12:18",
    quote: "All I can do is resort to a quiet patience.",
    after: 7,
  });
  a.study.quotes.push({
    key: "1:1",
    quote: "In the name of GOD, Most Gracious, Most Merciful.",
    after: 0,
  });
  const made = dayFrom(a, { book, context });
  assert(made.day);
  assertEquals(
    made.day.study.quotes.map((q) => [q.key, q.after]),
    [
      ["12:4", 0],
      ["12:18", undefined],
    ],
  );
  assert(made.dropped[0]?.startsWith("study quote 12:15"));
  assert(made.dropped[1]?.startsWith("study quote 12:18: after paragraph 7"));
  assert(made.dropped[2]?.startsWith("study quote 1:1"));
  // No quote at all is a study still.
  assertEquals(
    dayFrom(
      { ...good(), study: { ...good().study, quotes: [] } },
      {
        book,
        context,
      },
    ).problem,
    null,
  );
});

Deno.test("the study is prose: enough paragraphs, no list, no filler, no verse made up", () => {
  const with_ = (paragraphs: string[]) =>
    dayFrom(
      { ...good(), study: { ...good().study, paragraphs } },
      {
        book,
        context,
      },
    ).problem;
  const [one, two, three] = good().study.paragraphs as [string, string, string];
  assert(with_([one])?.includes("1 paragraphs"));
  assert(with_([one, two, "Too short."])?.includes("10 characters"));
  assert(with_([one, two, `- ${three}`])?.includes("a list or a heading"));
  assert(with_([one, two, `## The well\n${three}`])?.includes("a list or a heading"));
  assert(with_([one, two, `${three} Let's delve into it.`])?.includes("filler"));
  assert(with_([one, two, `${three} It is told again in 12:400.`])?.includes("12:400"));
  assert(with_([one, two, `${three} What a story!`])?.includes("exclamation"));
  assertEquals(with_([one, two, three, one]), null);
});

Deno.test("the study leads with a context, prose as its paragraphs are, or the day fails", () => {
  const with_ = (lead: string) =>
    dayFrom(
      { ...good(), study: { ...good().study, context: lead } },
      {
        book,
        context,
      },
    ).problem;
  const made = dayFrom(good(), { book, context });
  assert(made.day?.study.context?.startsWith("The passage opens the story of Joseph"));
  assert(with_("Too short.")?.includes("the context is 10 characters"));
  assert(with_(`${good().study.context} Let's dive in.`)?.includes("filler"));
  assert(with_(`${good().study.context} It starts at 12:400.`)?.includes("12:400"));
});

Deno.test("a reading to go on to is real, one sura, short and not the day's; a bad one is dropped", () => {
  const reading = (from: string, to: string, why = "Joseph's family bows before him at last.") => ({
    from,
    to,
    why,
  });
  const made = dayFrom(
    {
      ...good(),
      study: {
        ...good().study,
        further: [
          reading("12:100", "12:100"),
          reading("12:4", "12:9"),
          reading("12:19", "12:100"),
          reading("12:100", "13:1"),
          reading("12:100", "1:1"),
          reading("12:100", "12:100"),
          reading("1:1", "1:1", "Short."),
          reading("1:1", "1:1", "Read this, it is truly great!"),
          reading("1:1", "1:1", "The Key, which every Contact Prayer recites."),
        ],
      },
    },
    { book, context },
  );
  assert(made.day);
  assertEquals(made.day.study.further, [
    reading("12:100", "12:100"),
    reading("1:1", "1:1", "The Key, which every Contact Prayer recites."),
  ]);
  const said = made.dropped.filter((d) => d.startsWith("reading"));
  assertEquals(said, [
    "reading 12:4 to 12:9: the day's own passage, or another reading's",
    `reading 12:19 to 12:100: runs 82 verses; at most ${LONGEST_PASSAGE}`,
    "reading 12:100 to 13:1: not a verse",
    "reading 12:100 to 1:1: runs across suras",
    "reading 12:100 to 12:100: the day's own passage, or another reading's",
    "reading 1:1 to 1:1: its line is 6 characters; it is 20 to 140",
    "reading 1:1 to 1:1: its line is not in the house voice",
  ]);
  // None at all is a study still, kept without the field, as a study written before them.
  const none = dayFrom(
    { ...good(), study: { ...good().study, further: [] } },
    {
      book,
      context,
    },
  );
  assertEquals(none.problem, null);
  assertEquals("further" in (none.day?.study ?? {}), false);
});

Deno.test("a reading runs at most the longest passage, and never backward", () => {
  const long = bookOf({
    rows: Array.from({ length: 50 }, (_, i) => ({
      key: `2:${i + 1}`,
      sura: 2,
      verse: i + 1,
      text: `Verse ${i + 1}.`,
    })),
    headings: new Map(),
    notes: new Map(),
    titles: new Map([[2, "The Heifer"]]),
    noted: new Set(),
  });
  const why = "The heifer and the people who argued over it.";
  const { further, dropped } = readingsFrom(
    [
      { from: "2:1", to: "2:41", why },
      { from: "2:10", to: "2:5", why },
      { from: "2:1", to: `2:${LONGEST_PASSAGE}`, why },
    ],
    { book: long, own: null },
  );
  assertEquals(further, [{ from: "2:1", to: `2:${LONGEST_PASSAGE}`, why }]);
  assertEquals(dropped, [
    `reading 2:1 to 2:41: runs 41 verses; at most ${LONGEST_PASSAGE}`,
    "reading 2:10 to 2:5: runs backward",
  ]);
  // Past three, the rest are dropped.
  const many = readingsFrom(
    [1, 5, 9, 13].map((n) => ({ from: `2:${n}`, to: `2:${n + 2}`, why })),
    { book: long, own: null },
  );
  assertEquals(many.further.length, FURTHER);
  assertEquals(many.dropped, ["reading 2:13 to 2:15: past the 3 a study offers"]);
});

Deno.test("the day's words: a verse of the passage, whole, short enough, and said plainly", () => {
  const within = new Set(context.within);
  const ok = { ...good() };
  const check = (x: Partial<AskedDay>) =>
    wordsProblem({ ...ok, ...x }, { book, within, used: new Set() });
  assertEquals(check({}), null);
  assert(check({ verse: "1:1" })?.includes("not one of the day's"));
  // 12:7 is eleven words, and the passage holds verses of fifteen and more.
  assert(check({ verse: "12:7" })?.includes("runs 11 words"));
  // 12:18 runs past forty words.
  assert(check({ verse: "12:18" })?.includes("runs 43 words"));
  assert(
    check({
      reminder: "Take a moment today to think about the patience Jacob showed his sons.",
    })?.includes("stock phrase"),
  );
  assert(
    check({
      reminder: "As 12:18 says, patience is the answer to every lie that is told.",
    })?.includes("names a verse"),
  );
  assert(check({ heading: "Joseph and his brothers" })?.includes("repeats the title"));
  assert(
    check({
      theme: "A title that runs on far past the forty characters allowed",
    })?.includes("title"),
  );
  assert(
    check({
      reminder: "Muslims know that God helps the patient; trust Him with what you cannot change.",
    })?.includes("translation does not use"),
  );
  assert(wordsProblem(ok, { book, within, used: new Set(["12:15"]) })?.includes("another day's"));
  // A passage with no verse of fifteen words takes a shorter one.
  assertEquals(
    wordsProblem(
      { ...ok, verse: "1:1" },
      {
        book,
        within: new Set(["1:1"]),
        used: new Set(),
      },
    ),
    null,
  );
});

Deno.test("a topic's verses are its passages and the verses that name its terms", () => {
  const topic: Entry = {
    key: "jacob",
    kind: "topic",
    name: "Jacob",
    about: "Jacob and his sons.",
    terms: ["wolf"],
    passages: [["12:4", "12:5"]],
  };
  assertEquals(topicKeys(book, topic), ["12:4", "12:5", "12:13", "12:14", "12:17"]);
});

Deno.test("a topic day names a passage of one sura among its verses", () => {
  const topic = planFor(addDays(TODAY_START, 5), {
    key: "x",
    kind: "topic",
    name: "Joseph",
    about: "Joseph.",
    terms: ["Joseph"],
    passages: [["12:4", "12:19"]],
  });
  const ctx = contextOf(book, topic);
  const made = dayFrom(
    { ...good(), passage: { from: "12:11", to: "12:18" } },
    {
      book,
      context: ctx,
    },
  );
  assertEquals(made.day?.kind, "topic");
  assertEquals([made.day?.passage_from, made.day?.passage_to], ["12:11", "12:18"]);
  // A passage across suras, or not among the day's verses, is no passage; the day stands.
  const far = dayFrom(
    { ...good(), passage: { from: "1:1", to: "12:19" } },
    {
      book,
      context: ctx,
    },
  );
  assertEquals(far.day?.passage_from, null);
  assert(far.dropped.some((d) => d.startsWith("passage 1:1 to 12:19")));
  assertEquals(far.day?.cards.length, 7);
});

Deno.test("a day loads as one upsert with its cards that spares an edited day", () => {
  const made = dayFrom(good(), { book, context });
  assert(made.day);
  const line: Line = {
    date: TODAY_START,
    unit: plan.unit,
    prompt_version: "test",
    day: made.day,
    dropped: [],
  };
  const sql = dayStatement(line, "claude-opus-5-5");
  assert(sql.startsWith("insert into public.quran_days (date, kind, theme,"));
  assert(sql.includes("study, cards, verse_id, heading, reminder, model, prompt_version)"));
  assert(sql.includes(`'[{"front":"What did Joseph see in his dream?"`));
  assert(sql.includes("on conflict (date) do update set kind = excluded.kind"));
  assert(sql.includes("cards = excluded.cards"));
  assert(sql.includes("where quran_days.edited_at is null and (quran_days.kind,"));
  assert(!/\b(round_ids|rounds|challenge)/.test(sql));
  // A date written again: the newest line stands.
  assertEquals(
    latest([line, { ...line, unit: "again" }]).map((l) => l.unit),
    ["again"],
  );
});

Deno.test("a day's request takes its kind's prompt and the rules from ai_prompts, then a job's note", async () => {
  const prompts = todayPrompts([
    { id: "today-passage", body: "Passage words from the dashboard." },
    { id: "today-topic", body: "" },
  ]);
  assertEquals(prompts.topic, todayPrompts().topic);
  const asked = contextOf(book, plan, {
    prompts,
    note: "Make the cards harder.",
  });
  assert(asked.prompt.includes("Passage words from the dashboard."));
  assert(asked.prompt.includes(todayPrompts().rules.slice(0, 60)));
  assert(asked.prompt.trimEnd().endsWith("This time, also: Make the cards harder."));
  assertEquals(contextOf(book, plan).prompt.includes("This time, also"), false);
  assertEquals(await promptVersion(todayPrompts()), TODAY_PROMPT_VERSION);
  assert((await promptVersion(prompts)).startsWith(`${TODAY_PROMPT_VERSION}.`));
});

Deno.test("a draft's words for a day stand over the dashboard's, and only where it gives any", async () => {
  // The one read the prompts make of the database, answered with a row an editor changed.
  const rows = [
    { id: "today-passage", body: "Passage words from the dashboard." },
    { id: "today-rules", body: "Rules from the dashboard." },
  ];
  const db = {
    from: () => ({ select: () => ({ in: () => Promise.resolve({ data: rows, error: null }) }) }),
  } as unknown as Parameters<typeof readTodayPrompts>[0];
  assertEquals((await readTodayPrompts(db)).passage, "Passage words from the dashboard.");
  const tried = await readTodayPrompts(db, { "today-passage": "Passage words being tried." });
  assertEquals(tried.passage, "Passage words being tried.");
  assertEquals(tried.rules, "Rules from the dashboard.");
  assertEquals(tried.topic, todayPrompts().topic);
});

Deno.test("the default prompts name the numbers the checks hold to", () => {
  const { passage, topic, rules } = todayPrompts();
  for (const kind of [passage, topic]) {
    assert(kind.includes(`at most ${MAX_THEME} characters`));
    assert(kind.includes(`${VERSE_WORDS[0]} to ${VERSE_WORDS[1]} words`));
  }
  assert(topic.includes(`4 to ${LONGEST_PASSAGE} consecutive verses`));
  assert(rules.includes(`under ${MAX_HEADING} characters`));
  assert(rules.includes(`${REMINDER_LENGTH[0]} to ${REMINDER_LENGTH[1]} characters`));
  assert(rules.includes(`each ${PARAGRAPH_LENGTH[0]} to ${PARAGRAPH_LENGTH[1]} characters`));
  assert(rules.includes(`up to ${STUDY_QUOTES} from the day's verses`));
  assert(rules.includes(`${CARDS[0]} to ${CARDS[1]} cards`));
  assert(rules.includes(`${FRONT_LENGTH[0]} to ${FRONT_LENGTH[1]} characters`));
  assert(rules.includes(`${BACK_LENGTH[0]} to ${BACK_LENGTH[1]} characters`));
  assert(rules.includes(`${CARD_VERSES[0]} to ${CARD_VERSES[1]} of the day's verses`));
  assert(rules.includes(`up to ${DEEPER} follow-up cards`));
  assert(!/\b(rounds?|games?|who am i)\b/i.test(`${passage} ${topic} ${rules}`));
});

Deno.test("a day's bound covers a full answer to the longest request", () => {
  // Opus at $4 in and $20 out a million tokens: 50k in and 16k out.
  assertEquals(Math.round(DAY_BOUND * 100), 52);
});
