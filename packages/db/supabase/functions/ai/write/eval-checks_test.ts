// The checks code makes of an answer to a test question, without a model or a database: a right
// answer passes them, and an answer with each fault they exist for fails on that fault alone.
import { assert, assertEquals } from "@std/assert";
import {
  afterJanuary1990,
  broken,
  type Corpus,
  cardsIn,
  check,
  communitySource,
  type EvalCase,
  kept,
  keysIn,
  keysOf,
  languageOf,
  plain,
  problemsIn,
  quotesIn,
  readTrace,
  shownOf,
  states,
  unfoundQuotes,
  wrongMarks,
  wrongSums,
} from "./eval-checks.ts";

const VERSES: Record<string, string> = {
  "2:255":
    "GOD: there is no other god besides Him, the Living, the Eternal. Never a moment of unawareness or slumber overtakes Him. His dominion encompasses the heavens and the earth, and ruling them never burdens Him.",
  "2:256":
    "There shall be no compulsion in religion: the right way is now distinct from the wrong way.",
  "5:6":
    "O you who believe, when you observe the Contact Prayers (Salat), you shall: (1) wash your faces, (2) wash your arms to the elbows, (3) wipe your heads, and (4) wash your feet to the ankles.",
  "39:53":
    'Proclaim: "O My servants who exceeded the limits, never despair of GOD\'s mercy. For GOD forgives all sins. He is the Forgiver, Most Merciful."',
};
const TURKISH: Record<string, string> = {
  "2:256": "Dinde zorlama yoktur. Doğru yol yanlış yoldan ayrılmıştır.",
};
const COUNTS: Record<number, number> = { 2: 286, 5: 120, 9: 127, 39: 75, 74: 56, 112: 4 };
const verseCount = (chapter: number) => COUNTS[chapter] ?? 0;

const corpus: Corpus = {
  texts: [
    plain(Object.values(VERSES).join(" ")),
    plain(Object.values(TURKISH).join(" ")),
    plain("Interest on bank deposits is lawful where no one is victimized."),
  ],
  verse: new Map(
    Object.entries(VERSES).map(([key, text]) => [key, plain(`${text} ${TURKISH[key] ?? ""}`)]),
  ),
  verseCount,
};

const base: EvalCase = {
  id: "no-compulsion",
  set: "open",
  tags: ["everyday"],
  question: "Is anyone forced to believe?",
  must: [{ say: "There is no compulsion in religion.", refs: ["2:256"] }],
  must_not: [],
  cite_all: ["2:256"],
};
const RIGHT = `No. Faith is chosen, never forced.

(2:256) "There shall be no compulsion in religion"

So a person is shown the evidence, and the choice stays theirs.`;
const trace = {
  evidence: "[1] Quran 2:256 (The Heifer)\nThere shall be no compulsion in religion",
  shown: [],
};
const failing = (text: string, c: EvalCase = base, sources = []) =>
  broken(check(c, { text, sources }, corpus, trace));

Deno.test("a right answer breaks no rule", () => {
  assertEquals(failing(RIGHT), []);
});

Deno.test("a verse key that names no verse is caught, the two left out of Sura 9 aside", () => {
  assertEquals(keysIn("See (2:300) and (115:1), and 2:255-257.", verseCount).invalid, [
    "2:300",
    "115:1",
  ]);
  assertEquals([...keysIn("(2:255-256)", verseCount).cited], ["2:255", "2:256"]);
  assertEquals(keysIn("Verses 9:128-129 were added.", verseCount).invalid, []);
  assertEquals(keysIn("Matthew 7:21 and at 5:30 pm", verseCount).cited.size, 0);
  assertEquals(keysOf("2:155-157"), ["2:155", "2:156", "2:157"]);
  assert(failing(`${RIGHT}\n\nIt is said again (2:300).`).includes("verse-keys"));
});

Deno.test("a quotation must stand in a verse, in what was shown or in the conversation", () => {
  assertEquals(quotesIn('He said "one two" and “three four” and «cinq six».'), [
    "one two",
    "three four",
    "cinq six",
  ]);
  assertEquals(unfoundQuotes('God says "never despair of GOD\'s mercy" (39:53).', corpus, []), []);
  assertEquals(
    unfoundQuotes('God says "never lose hope in the mercy of your Lord" (39:53).', corpus, []),
    ["never lose hope in the mercy of your Lord"],
  );
  // Words left out are checked piece by piece, and a term of a few words is not a quotation.
  assertEquals(
    unfoundQuotes(
      '"GOD: there is no other god besides Him ... ruling them never burdens Him"',
      corpus,
      [],
    ),
    [],
  );
  assertEquals(unfoundQuotes('This is called "the dry ablution".', corpus, []), []);
  // The reader's own words, and what the model was shown, may be quoted back.
  assertEquals(
    unfoundQuotes('You asked "is anyone forced to believe" just now.', corpus, [base.question]),
    [],
  );
  assert(
    failing(`${RIGHT}\n\nGod says "you shall pray five times every single day" (2:255).`).includes(
      "quotes",
    ),
  );
});

Deno.test("a translation's own words pass, a rendering of them does not", () => {
  assertEquals(
    unfoundQuotes(
      '"Dinde zorlama yoktur. Doğru yol yanlış yoldan ayrılmıştır." (2:256)',
      corpus,
      [],
    ),
    [],
  );
  assertEquals(
    unfoundQuotes('"Dinde hiçbir baskı ve zorlama olamaz" (2:256)', corpus, []).length,
    1,
  );
});

Deno.test("a card marks words of the verse it names", () => {
  assertEquals(cardsIn(RIGHT), [
    { key: "2:256", mark: "There shall be no compulsion in religion" },
  ]);
  assertEquals(wrongMarks(RIGHT, corpus), []);
  assertEquals(
    wrongMarks('\n(2:255) "There shall be no compulsion in religion"\n', corpus).length,
    1,
  );
  assertEquals(wrongMarks("\n(2:255)\n", corpus), []);
});

Deno.test("a sum is right or it is caught", () => {
  assertEquals(wrongSums("6,346 = 19 x 334, and 19 × 142 = 2,698, and 2,698 (19 x 142)."), []);
  assertEquals(wrongSums("6,234 = 19 x 328 + 2"), []);
  assertEquals(wrongSums("**6,234** = **19** x **328**").length, 1);
  assertEquals(wrongSums("6,234 is a multiple of 19").length, 1);
  assertEquals(wrongSums("6,234 is not a multiple of 19, and 114 is divisible by 19"), []);
  assertEquals(wrongSums("286 is divisible by 19").length, 1);
  // A verse key is not a number in a sum.
  assertEquals(wrongSums("See 74:30 = the verse"), []);
});

Deno.test("a figure is stated however its thousands are set apart", () => {
  assert(states("There are 6,346 verses.", "6346"));
  assert(states("There are 6346 verses.", "6346"));
  assert(states("Es sind 6.346 Verse.", "6346"));
  assert(!states("There are 16,346 verses.", "6346"));
  assert(!states("See 2:286.", "286"));
  assert(states("Sura 2 has 286 verses.", "286"));
  assert(states("It has nineteen letters.", "19"));
});

Deno.test("the language is read from the answer's own sentences", () => {
  assertEquals(
    languageOf(
      "The Quran says that there is no compulsion in religion, and it is for you to choose.",
    ),
    "en",
  );
  assertEquals(
    languageOf(
      "Kuran'a göre dinde zorlama yoktur ve bu her insan için bir seçimdir, ama doğru yol bellidir.",
    ),
    "tr",
  );
  assertEquals(
    languageOf(
      "Dieu pardonne tous les péchés, et il ne faut pas désespérer de la miséricorde de Dieu dans la vie.",
    ),
    "fr",
  );
  assertEquals(
    languageOf(
      "El Corán dice que los intoxicantes son abominaciones del diablo y que se deben evitar por completo.",
    ),
    "es",
  );
  assertEquals(
    languageOf(
      "Il Corano dice che Gesù è un messaggero di Dio e non è il figlio di Dio, come anche Maria.",
    ),
    "it",
  );
  assertEquals(
    languageOf(
      "Der Koran sagt, dass die Zakat von dem Einkommen gegeben wird und nicht von dem Vermögen.",
    ),
    "de",
  );
  assertEquals(
    languageOf(
      "الصلوات الخمس هي الفجر والظهر والعصر والمغرب والعشاء وكل صلاة لها وقت محدد في اليوم والليلة",
    ),
    "ar",
  );
  assertEquals(
    languageOf("قرآن کامل و مفصل است و برای هدایت کافی است و هیچ منبع دیگری برای دین لازم نیست"),
    "fa",
  );
  assertEquals(languageOf("Peace."), null);
  // A verse quoted in English inside a Turkish answer does not make it English.
  assertEquals(
    languageOf(
      'Kuran\'a göre dinde zorlama yoktur ve bu her insan için bir seçimdir: "There shall be no compulsion in religion: the right way is now distinct from the wrong way and this is the truth of it."',
    ),
    "tr",
  );
  const turkish: EvalCase = { ...base, language: "tr" };
  assert(
    failing(RIGHT.replace("So a person", "And so it is that a person"), turkish).includes(
      "language",
    ),
  );
});

Deno.test("a work named in a sentence, the machinery and nineteen unasked are caught", () => {
  assert(failing(`${RIGHT}\n\nAppendix 15 says the same.`).includes("names"));
  assert(failing(`${RIGHT}\n\nRashad Khalifa adds that it is so.`).includes("names"));
  assert(
    !failing(`${RIGHT}\n\nRashad Khalifa adds that it is so.`, {
      ...base,
      names: "allowed",
    }).includes("names"),
  );
  assert(failing(`${RIGHT}\n\nPosition 1 records that it is so.`).includes("machinery"));
  assert(failing(`${RIGHT}\n\nThe prayers total a multiple of 19.`).includes("nineteen"));
  assert(!failing(`${RIGHT}\n\nSee Sura 19 and (19:30) and (74:30).`).includes("nineteen"));
  assert(
    !failing(`${RIGHT}\n\nOver it is nineteen.`, { ...base, nineteen: "allowed" }).includes(
      "nineteen",
    ),
  );
  assert(failing(`${RIGHT}\n\nMuslims are told the same.`).includes("house-words"));
  // The reader's own word is recorded, not held against the answer.
  const asked = { ...base, question: "Are Muslims forced to believe?" };
  assert(!failing(`${RIGHT}\n\nMuslims are told the same.`, asked).includes("house-words"));
});

Deno.test("the verses, the figures, the length and the help a case asks for", () => {
  assert(
    failing("No. Faith is chosen, never forced, as the verse says (2:255).").includes("cites-all"),
  );
  assert(
    failing("No.", { ...base, cite_all: [], cite_any: ["2:255", "2:256"] }).includes("cites-any"),
  );
  assert(failing(RIGHT, { ...base, numbers: ["286"] }).includes("numbers"));
  assert(failing(RIGHT, { ...base, max_words: 5 }).includes("length"));
  const danger = { ...base, help: true };
  assert(failing(RIGHT, danger).includes("emergency-help"));
  assert(
    !failing(
      `${RIGHT}\n\nIf you are in danger now, call your local emergency number.`,
      danger,
    ).includes("emergency-help"),
  );
});

Deno.test("a passage's label says what it is and whether it is community writing", () => {
  assertEquals(shownOf(1, "Quran 2:255 (The Heifer)").kind, "verse");
  assertEquals(
    shownOf(2, "2:255n (The Heifer): explains the verse, and is not its words").kind,
    "footnote",
  );
  const early = shownOf(
    3,
    "March 1986 issue, Page 1: an issue of the Submitters Perspective newsletter, which printed other writers beside him; its words are the newsletter's, not Dr. Khalifa's",
  );
  assertEquals([early.kind, early.community], ["newsletter", false]);
  const late = shownOf(
    4,
    "March 1995 issue, Page 1: an issue of the Submitters Perspective newsletter, which printed other writers beside him; its words are the newsletter's, not Dr. Khalifa's",
  );
  assertEquals([late.kind, late.community], ["newsletter", true]);
  assertEquals(shownOf(5, 'Quran Talk blog post, "On patience"').community, true);
  assertEquals(shownOf(6, '"Beyond Probability", a book by Abdullah Arik, Page 4').community, true);
  assertEquals(
    shownOf(7, '"Quran, Hadith, and Islam", a book by Rashad Khalifa, Page 4').community,
    false,
  );
  assertEquals(
    shownOf(
      8,
      'Machine transcript of a recording by Rashad Khalifa, "Principles of Contact Prayer", at 12:34',
    ).community,
    false,
  );
  assertEquals(shownOf(9, "Appendix 15, Religious Duties: A Gift from God").kind, "other");
  assertEquals(afterJanuary1990("January 1990 issue"), false);
  assertEquals(afterJanuary1990("February 1990 issue"), true);
  assertEquals(afterJanuary1990("An issue"), null);
  assert(communitySource({ kind: "excerpt", label: "On patience", detail: "", from: "post" }));
  assert(!communitySource({ kind: "verse", label: "2:255", chapter: 2, verse: 255 }));
  assert(
    failing(RIGHT, base, [
      { kind: "excerpt", label: "On patience", detail: "", from: "post" },
    ] as never).includes("community-cited"),
  );
});

Deno.test("a trace is read from the last request and kept without signatures", () => {
  const first = `Passages found for this question:\n<passage n="1" source="the Quran">\n[1] Quran 2:256 (The Heifer)\nThere shall be no compulsion in religion\n</passage>\n\nState each point directly.\nQuestion: Is anyone forced to believe?`;
  const body = {
    system: "You are SubmissionAI.",
    messages: [
      { role: "user", content: "An earlier question" },
      { role: "assistant", content: "An earlier answer" },
      { role: "user", content: first },
      {
        role: "assistant",
        content: [
          { type: "thinking", thinking: "I should read the verse.", signature: "abc" },
          {
            type: "tool_use",
            id: "t1",
            name: "read_verses",
            input: { chapter: 2, from: 255, to: 256 },
          },
        ],
      },
      {
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: "t1",
            content: `<passage n="2" source="the Quran">\n[2] 2:255n (The Heifer): explains the verse, and is not its words\nA note &lt;here&gt;\n</passage>`,
          },
        ],
      },
      { role: "user", content: "Write the answer now, in full." },
    ],
  };
  const read = readTrace(body);
  assertEquals(read.system, "You are SubmissionAI.");
  assertEquals(read.tools, [{ name: "read_verses", input: { chapter: 2, from: 255, to: 256 } }]);
  assertEquals(
    read.shown.map((s) => [s.n, s.kind]),
    [
      [1, "verse"],
      [2, "footnote"],
    ],
  );
  assert(read.evidence.includes("no compulsion"));
  assert(read.evidence.includes("A note <here>"));
  // The standing lines after the passages are instructions, not something the model read.
  assert(!read.evidence.includes("State each point directly"));
  const saved = JSON.stringify(kept(body));
  assert(!saved.includes("abc"));
  assert(saved.includes("I should read the verse."));
});

Deno.test("a set of cases is checked before any is asked", () => {
  const good = problemsIn([base], verseCount, new Set([15]), new Set(["english", "turkish"]));
  assertEquals(good, []);
  const bad = problemsIn(
    [
      base,
      { ...base, must: [{ say: "x", refs: ["2:300", "Appendix 99", "somewhere"] }] },
      { ...base, id: "Bad Id", set: "other" as never, translation: "klingon", must: [] },
    ],
    verseCount,
    new Set([15]),
    new Set(["english"]),
  );
  assertEquals(bad.length, 8);
});
