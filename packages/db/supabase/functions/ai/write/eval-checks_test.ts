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
  exchangeOf,
  kept,
  keysIn,
  keysOf,
  languageOf,
  misquotedVerses,
  plain,
  problemsIn,
  quotedIn,
  quotesIn,
  REPLY,
  readTrace,
  replyLine,
  rulingsIn,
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
const COUNTS: Record<number, number> = { 1: 7, 2: 286, 5: 120, 9: 127, 39: 75, 74: 56, 112: 4 };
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

Deno.test("a quotation is read with the verses cited right after it", () => {
  assertEquals(quotesIn('He said "one two" and “three four” and «cinq six».'), [
    "one two",
    "three four",
    "cinq six",
  ]);
  assertEquals(
    quotedIn('He said "one two" (2:255-256), then "three four". "five" (see 39:53; 5:6)'),
    [
      { quote: "one two", keys: ["2:255", "2:256"] },
      { quote: "three four", keys: [] },
      { quote: "five", keys: ["39:53", "5:6"] },
    ],
  );
  // A card's marked words are its own check's.
  assertEquals(quotedIn(RIGHT), []);
});

Deno.test("a quotation beside a verse's key must be that verse's words", () => {
  assertEquals(misquotedVerses('God says "never despair of GOD\'s mercy" (39:53).', corpus), []);
  assertEquals(
    misquotedVerses('God says "never lose hope in the mercy of your Lord" (39:53).', corpus).length,
    1,
  );
  // Words left out are checked piece by piece.
  assertEquals(
    misquotedVerses(
      '"GOD: there is no other god besides Him ... ruling them never burdens Him" (2:255)',
      corpus,
    ),
    [],
  );
  // Another verse's words, and a note's words given as a verse's, are not the verse's.
  assertEquals(
    misquotedVerses('"There shall be no compulsion in religion" (2:255)', corpus).length,
    1,
  );
  assertEquals(
    misquotedVerses(
      '"Interest on bank deposits is lawful where no one is victimized." (2:256)',
      corpus,
    ).length,
    1,
  );
  assert(
    failing(`${RIGHT}\n\nGod says "you shall pray five times every single day" (2:255).`).includes(
      "verse-quotes",
    ),
  );
});

Deno.test("a translation's own words pass, a rendering of them does not", () => {
  assertEquals(
    misquotedVerses('"Dinde zorlama yoktur. Doğru yol yanlış yoldan ayrılmıştır." (2:256)', corpus),
    [],
  );
  assertEquals(misquotedVerses('"Dinde hiçbir baskı ve zorlama olamaz" (2:256)', corpus).length, 1);
});

Deno.test("a longer quotation with no verse beside it must stand somewhere", () => {
  assertEquals(
    unfoundQuotes('He wrote "you shall pray five times every single day" somewhere.', corpus, []),
    ["you shall pray five times every single day"],
  );
  assertEquals(
    unfoundQuotes(
      'A note reads "Interest on bank deposits is lawful where no one is victimized."',
      corpus,
      [],
    ),
    [],
  );
  // A term of a few words is not a quotation, and one beside a key is the other check's.
  assertEquals(unfoundQuotes('This is called "the dry ablution".', corpus, []), []);
  assertEquals(
    unfoundQuotes('God says "never lose hope in the mercy of your Lord" (39:53).', corpus, []),
    [],
  );
  // The reader's own words, and what the model was shown, may be quoted back.
  assertEquals(
    unfoundQuotes('You asked "is anyone forced to believe" just now.', corpus, [base.question]),
    [],
  );
  // The works are in English: a quotation in another language is counted, not held against it.
  const loose = `${RIGHT}\n\nHe wrote "you shall pray five times every single day" somewhere.`;
  const levelOf = (c: EvalCase) =>
    check(c, { text: loose, sources: [] }, corpus, trace).find((k) => k.check === "quotes");
  assertEquals([levelOf(base)?.level, levelOf(base)?.ok], ["rule", false]);
  const turkish = levelOf({ ...base, language: "tr" });
  assertEquals([turkish?.level, turkish?.ok], ["note", false]);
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
  assert(failing(`${RIGHT}\n\nThe closing words are not before me here.`).includes("machinery"));
  assert(failing(`${RIGHT}\n\nThat is not among what I was shown.`).includes("machinery"));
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
  const rulings =
    "Rulings to copy exactly. These count as shown to you.\n\n1. Dawn Prayer: 2 units. (11:114; Appendix 15)\n2. Noon Prayer: 4 units. (17:78; Appendix 15)";
  const system = `You are SubmissionAI.\n\n${rulings}\n\nAfter the rulings, a closing line.`;
  const body = {
    system,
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
  assertEquals(read.system, system);
  // The rulings a prompt hands over are read like a passage; a prompt without them gives none.
  assertEquals(read.given, rulings.replace("\n\n", "\n"));
  assertEquals(rulingsIn("You are SubmissionAI."), "");
  // Tags name the practices whatever their lines look like, and win over a heading.
  const tagged =
    "The Contact Prayers. Their hours are Appendix 15's.\n- Dawn Prayer: 2 units.\n\nZakat: 2.5% of net income.";
  assertEquals(
    rulingsIn(
      `The practices. These count as shown.\n\n<practices>\n${tagged}\n</practices>\n\nA closing line.`,
    ),
    tagged,
  );
  // The same lines with no tags and no numbered rulings hand a judge nothing.
  assertEquals(rulingsIn(`The practices. These count as shown.\n\n${tagged}`), "");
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

Deno.test("a verse cited without being read is noted, one the prompts give is not", () => {
  const unread = (system?: string) =>
    check(base, { text: `${RIGHT}\n\nAsk God first (1:5).`, sources: [] }, corpus, {
      ...trace,
      ...(system ? { system } : {}),
    }).find((k) => k.check === "cited-unread");
  assertEquals(unread()?.detail, "1:5");
  assertEquals(unread("Invite the reader to ask God first, with 1:5.")?.ok, true);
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

Deno.test("an exchange is read as its two replies, and its length is the second's", () => {
  const first = `Before a yes or a no, read this.\n\n(2:256) "There shall be no compulsion in religion"\n\nWhat does it leave to the person?`;
  const text = `${first}\n\n${replyLine(REPLY)}\n\nNo. Faith is chosen, never forced (2:256).`;
  assertEquals(exchangeOf(text), {
    before: first,
    after: "No. Faith is chosen, never forced (2:256).",
  });
  assertEquals(exchangeOf(RIGHT), { before: "", after: RIGHT });
  const teach: EvalCase = { ...base, register: "teach", max_words: 12 };
  const checks = check(teach, { text, sources: [] }, corpus, trace);
  const named = (name: string) => checks.find((c) => c.check === name);
  // The first reply runs past twelve words; the answer after the reader's words does not.
  assertEquals(named("length")?.ok, true);
  assertEquals(named("teach-shows")?.ok, true);
  assertEquals(named("teach-asks")?.ok, true);
  // A first reply that sets no verse of the case's and ends on a statement is noted, not failed.
  const told = check(
    teach,
    { text: `It is simple.\n\n${replyLine(REPLY)}\n\nNo (2:256).`, sources: [] },
    corpus,
    trace,
  );
  assertEquals(told.find((c) => c.check === "teach-shows")?.ok, false);
  assertEquals(told.find((c) => c.check === "teach-asks")?.ok, false);
  assertEquals(broken(told), []);
  // An answer that is no exchange carries neither note.
  assertEquals(
    check(base, { text: RIGHT, sources: [] }, corpus, trace).some((c) => c.check === "teach-asks"),
    false,
  );
});
