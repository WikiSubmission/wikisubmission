import { assertEquals } from "@std/assert";
import { practiceEvidence, practicesFor } from "./practices.ts";

Deno.test("questions about performing the prayer, including a follow-up", () => {
  for (const q of [
    "How do I perform the contact prayers?",
    "How to pray?",
    "Teach me to pray",
    "How can I observe Salat?",
    "Walk me through salah",
    "Namaz nasıl kılınır?",
    "What do I recite in the contact prayer?",
  ])
    assertEquals(practicesFor(q).includes("prayer"), true, q);
  for (const q of [
    "How many units is each prayer?",
    "What time is the Noon Prayer in Tucson today?",
    "How do I do ablution before prayer?",
    "How do I pray while traveling?",
    "Why doesn't the Quran explain how to pray?",
    "If the Quran is complete and fully detailed, why doesn't it explain how to pray?",
    "How do I know when to pray?",
    "How do I perform the pilgrimage?",
    "What are the steps?",
  ])
    assertEquals(practicesFor(q).includes("prayer"), false, q);
  assertEquals(practicesFor("What are the steps?", "Tell me about Salat"), ["prayer"]);
  assertEquals(practicesFor("What are the steps?", "What is fasting?"), ["fasting"]);
});

Deno.test("practice questions keep their own subjects across follow-ups and changes of subject", () => {
  for (const question of [
    "What breaks wudu?",
    "How do I wash before prayer?",
    "How do I perform tayammum?",
    "Is wudhu required?",
  ])
    assertEquals(practicesFor(question), ["ablution"], question);
  for (const question of [
    "I missed Fajr",
    "Can I make up my contact prayers?",
    "I slept through the dawn prayer",
  ])
    assertEquals(practicesFor(question), ["missed"], question);
  for (const question of [
    "Who attends Jumu’ah?",
    "Is Friday prayer obligatory?",
    "What is Jummah?",
  ])
    assertEquals(practicesFor(question), ["friday"], question);
  for (const question of [
    "How do I fast?",
    "Who is exempt from fasting?",
    "Can I eat during Ramadan?",
    "When do I break my fast?",
  ])
    assertEquals(practicesFor(question), ["fasting"], question);
  assertEquals(practicesFor("What about women?", "Who attends Friday prayer?"), ["friday"]);
  assertEquals(practicesFor("What are the steps?", "What is ablution before prayer?"), [
    "ablution",
  ]);
  assertEquals(practicesFor("What if I'm traveling?", "How do I fast?"), ["fasting"]);
  assertEquals(practicesFor("Can I make it up?", "When is the Dawn prayer?"), ["missed"]);
  assertEquals(practicesFor("I missed Friday prayer"), ["missed", "friday"]);
  assertEquals(practicesFor("What breaks my fast?", "What breaks wudu?"), ["fasting"]);
  for (const question of [
    "How fast is light?",
    "How fast can I run?",
    "Can I wear makeup for prayer?",
    "Can I buy a fast car?",
    "When is Ramadan this year?",
    "I missed a unit of prayer",
    "When is the Friday meeting?",
    "Is Friday the day of rest?",
    "How do I donate to charity?",
    "What is voluntary charity?",
    "How do I make a pilgrimage to Jerusalem?",
  ])
    assertEquals(practicesFor(question, "What is fasting?"), [], question);
});

Deno.test("Zakat and Hajj questions follow their subjects without carrying them into a new question", () => {
  for (const q of [
    "How much Zakat do I give?",
    "What is zakah?",
    "Wie viel Zakat muss ich geben?",
    "Who receives the obligatory charity?",
  ])
    assertEquals(practicesFor(q), ["zakat"], q);
  for (const q of [
    "What are the steps of Hajj?",
    "How do I perform the pilgrimage?",
    "Pilgrimage to Mecca",
    "What is ihram?",
    "How do I perform tawaf?",
  ])
    assertEquals(practicesFor(q), ["hajj"], q);
  assertEquals(practicesFor("Who receives it?", "How do I calculate zakat?"), ["zakat"]);
  assertEquals(practicesFor("Gross or net?", "How much zakat?"), ["zakat"]);
  assertEquals(practicesFor("Which months?", "How do I perform Hajj?"), ["hajj"]);
  assertEquals(practicesFor("What are the steps?", "Is Hajj required?"), ["hajj"]);
  assertEquals(practicesFor("Who receives it?", "How do I perform Hajj?"), []);
  assertEquals(practicesFor("Who is Jesus?", "Who receives zakat?"), []);
  assertEquals(practicesFor("What is zakat?", "How do I fast?"), ["zakat"]);
});

function passage(id: string, body: string, locator: string, meta = {}) {
  return { id, body, locator, meta };
}

Deno.test("the guide selects indexed verses, appendix passages and timed speech within the reader's scope", async () => {
  const real = globalThis.fetch;
  Deno.env.set("SUPABASE_URL", "https://db.test");
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test");
  const seen: URLSearchParams[] = [];
  let enabled = true;
  let failed = false;
  globalThis.fetch = (input) => {
    const params = new URL(input instanceof Request ? input.url : input.toString()).searchParams;
    seen.push(params);
    const source = params.get("source_id");
    const recording = source === "eq.recordings";
    if (recording && failed)
      return Promise.resolve(Response.json({ message: "unavailable" }, { status: 400 }));
    const verse = source === "eq.quran";
    const kind = recording ? "recording" : verse ? "quran" : "appendix";
    return Promise.resolve(
      Response.json([
        {
          key: kind,
          title: kind,
          meta: verse || recording ? {} : { number: 15 },
          url: null,
          ai_sources: { kind },
          library_works: {
            id: kind,
            slug: kind,
            ai_preface: "Editor note",
            library_shelves: {
              slug: "child",
              ai_enabled: true,
              parent: { slug: recording ? "archives" : "scripture", ai_enabled: enabled },
            },
          },
          ai_passages: recording
            ? [
                passage("intro", "Opening credits", "00:02"),
                passage("past", "Missed prayer", "3:24"),
                passage("washClip", "Washing", "30:58"),
                passage("feet", "Feet", "32:18"),
                passage("open", "Opening", "41:41"),
                passage("bow", "Bowing", "53:11"),
                passage("floor", "Prostration", "55:41", { start: 3341 }),
                passage("end", "Closing", "57:07"),
                passage("late", "Later", "1:10:00"),
                passage("gather", "Gathering", "1:18:00"),
              ]
            : verse
              ? [
                  passage("rateNote", "Explanation", "6:141", {
                    chapter: 6,
                    verse: 141,
                    footnote: true,
                  }),
                  passage("otherNote", "Explanation", "2:215", { footnote: true }),
                  ...[
                    "6:141",
                    "2:215",
                    "3:97",
                    "2:196",
                    "2:197",
                    "2:158",
                    "2:198",
                    "2:203",
                    "22:29",
                  ].map((key) => passage(key, "Verse", key)),
                  passage("wash", "Ablution", "5:6", { chapter: 5, verse: 6 }),
                  passage("note", "Note", "5:6", { footnote: true }),
                  passage("face", "Direction", "2:144", { chapter: 2, verse: 144 }),
                  ...["4:43", "4:103", "62:9", "62:10", "2:187", "2:185", "2:184", "2:183"].map(
                    (key) => passage(key, "Verse", key),
                  ),
                ]
              : [
                  passage("other", "Other duties", ""),
                  passage("mention", "Zakat and Hajj, sacred months", ""),
                  passage("overlap", "End of previous section. Zakat 2.5% of income, parents", ""),
                  passage("partial", "Zakat 2.5% of income", ""),
                  passage("rate", "Zakat 2.5% of income, parents and relatives", ""),
                  passage("start", "Hajj, sacred months and Ihraam", ""),
                  passage("rites", "Arafaat, Muzdalifah and Mina", ""),
                  passage("schedule", "Prayer schedule and Friday", ""),
                  passage("missed", "Missed prayer, repent", "Page 429"),
                  passage("friday", "Friday congregational prayer", "Page 429"),
                  passage("units", "Dawn units", ""),
                  passage("key", "Reciting The Key", ""),
                ],
        },
      ]),
    );
  };
  try {
    const result = await practiceEvidence("How to pray?", "", {});
    assertEquals(
      result.map((p) => p.id),
      ["wash", "face", "units", "key", "open", "bow", "floor", "end"],
    );
    assertEquals(result.at(-1)?.preface, "Editor note");
    assertEquals(result.at(-1)?.locator, "57:07");
    for (const params of seen) {
      for (const field of ["enabled", "ai_sources.enabled", "library_works.ai_allowed"])
        assertEquals(params.get(field), "eq.true");
      assertEquals(params.get("library_works.access"), "eq.public");
      assertEquals(params.get("library_works.status"), "eq.published");
      assertEquals(params.get("content_hash"), "neq.");
    }
    assertEquals(seen[0].get("ai_passages.locator"), "in.(5:6,2:144)");
    assertEquals(seen[1].get("meta->>number"), "eq.15");
    assertEquals(
      seen[2].get("library_works.slug"),
      "eq.principles-of-contact-prayer-6dc89986fe7900e9",
    );
    seen.length = 0;
    assertEquals(
      (await practiceEvidence("How to pray?", "", { sources: ["quran"] })).map((p) => p.id),
      ["wash", "face"],
    );
    assertEquals(seen.length, 1);
    assertEquals(
      (await practiceEvidence("How to pray?", "", { sections: ["scripture"] })).map((p) => p.id),
      ["wash", "face", "units", "key"],
    );
    const check = async (question: string, ids: string[], sources: string[], locators: string) => {
      seen.length = 0;
      const evidence = await practiceEvidence(question, "", {});
      assertEquals(
        evidence.map((p) => p.id),
        ids,
        question,
      );
      assertEquals(
        seen.map((q) => q.get("source_id")),
        sources.map((source) => `eq.${source}`),
      );
      assertEquals(seen[0].get("ai_passages.locator"), `in.(${locators})`);
    };
    await check(
      "How do I do ablution before prayer?",
      ["wash", "4:43", "washClip", "feet"],
      ["quran", "recordings"],
      "5:6,4:43",
    );
    await check(
      "I missed a prayer",
      ["4:103", "missed", "past"],
      ["quran", "appendices", "recordings"],
      "4:103",
    );
    await check(
      "Who attends Friday prayer?",
      ["62:9", "62:10", "friday", "gather"],
      ["quran", "appendices", "recordings"],
      "62:9,62:10",
    );
    await check(
      "How do I fast during Ramadan?",
      ["2:183", "2:184", "2:185", "2:187"],
      ["quran"],
      "2:183,2:184,2:185,2:187",
    );
    await check(
      "How much zakat?",
      ["6:141", "rateNote", "2:215", "rate"],
      ["quran", "appendices"],
      "6:141,2:215",
    );
    await check(
      "How do I perform Hajj?",
      ["3:97", "2:196", "2:197", "2:158", "2:198", "2:203", "22:29", "start", "rites"],
      ["quran", "appendices"],
      "3:97,2:196,2:197,2:158,2:198,2:203,22:29",
    );
    const notes = await practiceEvidence("Who receives it?", "How much zakat?", {
      sources: ["quran"],
    });
    assertEquals(
      notes.filter((p) => p.meta.footnote).map((p) => p.id),
      ["rateNote"],
    );
    assertEquals(
      (await practiceEvidence("Hajj", "", { sources: ["appendices"] })).map((p) => p.id),
      ["start", "rites"],
    );
    const both = (await practiceEvidence("Zakat and Hajj", "", {})).slice(0, 10);
    for (const id of ["rateNote", "rate", "start", "rites", "6:141", "2:215", "3:97"])
      assertEquals(
        both.some((p) => p.id === id),
        true,
        id,
      );
    seen.length = 0;
    assertEquals(await practiceEvidence("How fast is light?", "", {}), []);
    assertEquals(await practiceEvidence("How do I fast?", "", { sources: ["recordings"] }), []);
    assertEquals(seen.length, 0);
    enabled = false;
    assertEquals(await practiceEvidence("How to pray?", "", {}), []);
    enabled = true;
    failed = true;
    assertEquals(
      (await practiceEvidence("How to pray?", "", {})).map((p) => p.id),
      ["wash", "face", "units", "key"],
    );
  } finally {
    globalThis.fetch = real;
  }
});
