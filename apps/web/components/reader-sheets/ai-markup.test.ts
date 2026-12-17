import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  blocksOf,
  cardsIn,
  issueSource,
  plainOf,
  type Span,
  scriptureOf,
  spansOf,
  spanText,
  upToUnreadCard,
  verseCards,
  withoutOpenCard,
} from "./ai-markup.ts";

/** The verses spans cite, bold and italic runs included, as their labels. */
const labels = (spans: Span[]): string[] =>
  spans.flatMap((s) =>
    s.kind === "verse" ? [s.label] : s.kind === "strong" || s.kind === "em" ? labels(s.spans) : [],
  );
const cited = (text: string) => labels(spansOf(text));

describe("a verse an answer shows as a card", () => {
  test("a citation alone in its paragraph is its verses, a range each of them", () => {
    assert.deepEqual(verseCards("(20:71)"), { keys: ["20:71"] });
    assert.deepEqual(verseCards("(20:71)."), { keys: ["20:71"] });
    assert.deepEqual(verseCards("(20:71-73)")?.keys, ["20:71", "20:72", "20:73"]);
    assert.deepEqual(verseCards("(2:255, 3:18; 2:255)")?.keys, ["2:255", "3:18"]);
  });

  test("anything else stays text: words beside it, no such verse, a range backward or too long", () => {
    for (const text of ["He said so (20:71).", "20:71", "(20:71) \u00b9", "(20:136)", "(115:1)"])
      assert.equal(verseCards(text), null, text);
    assert.equal(verseCards("(20:73-71)"), null);
    assert.deepEqual(verseCards("(2:1-5)")?.keys.length, 5);
    assert.equal(verseCards("(2:1-6)"), null);
    assert.equal(verseCards("(2:1-3, 3:1-3)"), null);
  });

  test("the words quoted after the citation are what its card marks", () => {
    for (const text of [
      '(20:71) "without my permission"',
      "(20:71) \u201cwithout my permission\u201d.",
      "(20:71). \u00abwithout my permission\u00bb",
    ])
      assert.deepEqual(
        verseCards(text),
        { keys: ["20:71"], phrase: "without my permission" },
        text,
      );
    assert.equal(verseCards('(20:71) "He said, "I will.""')?.phrase, 'He said, "I will."');
    for (const text of [
      '(20:71) "Never", they said.',
      "(20:71) without",
      '(20:71) "without',
      '(115:1) "a"',
    ])
      assert.equal(verseCards(text), null, text);
  });

  test("an answer's cards are read from its paragraphs alone", () => {
    const text = "Pharaoh threatens them.\n\n(20:71)\n\nThey refuse (20:72).\n\n- (2:255)";
    assert.deepEqual(cardsIn(text), ["20:71"]);
  });

  test("a card still being written waits for what follows it", () => {
    const before = "Pharaoh threatens them.";
    for (const part of [
      "(",
      "(20:",
      "(20:71",
      "(20:71)",
      "(20:71-",
      '(20:71) "I will',
      '(20:71) "I will"',
    ])
      assert.equal(withoutOpenCard(`${before}\n\n${part}`), before, part);
    for (const whole of [
      `${before}\n\n(20:71)\n\nThey`,
      `${before} (20:71)`,
      `${before}\n\n(as`,
      `${before}\n\n(20:71) says`,
    ])
      assert.equal(withoutOpenCard(whole), whole);
  });

  test("an answer waits at its first card whose verse is not read yet", () => {
    const text = 'One.\n\n(20:71) "I will"\n\nTwo (3:18).\n\n(20:72-73)\n\nThree.';
    assert.equal(upToUnreadCard(text, new Set()), "One.\n\n");
    assert.equal(
      upToUnreadCard(text, new Set(["20:71", "20:72"])),
      'One.\n\n(20:71) "I will"\n\nTwo (3:18).\n\n',
    );
    assert.equal(upToUnreadCard(text, new Set(["20:71", "20:72", "20:73"])), text);
    assert.equal(upToUnreadCard("No card (3:18).", new Set()), "No card (3:18).");
  });
});

describe("an answer's citations", () => {
  test("a parenthesis of keys cites each verse in it, as the service lists them", () => {
    assert.deepEqual(cited("God is One (112:1)."), ["112:1"]);
    assert.deepEqual(cited("Never kill (4:29, 17:33; 2:255-257)."), ["4:29", "17:33", "2:255-257"]);
    assert.equal(spanText(spansOf("Never kill (4:29, 17:33).")), "Never kill (4:29, 17:33).");
  });

  test("a range links to its first verse", () => {
    const verse = spansOf("(2:255-257)").find((s) => s.kind === "verse");
    assert.deepEqual(verse && { ...verse, at: 0 }, {
      kind: "verse",
      at: 0,
      chapter: 2,
      verse: 255,
      label: "2:255-257",
    });
  });

  test("a Bible reference is not a citation", () => {
    assert.deepEqual(cited("As John 14:16 says, a comforter will come."), []);
    assert.deepEqual(cited("(John 14:16)"), []);
  });

  test("a recording's minute and second is not a citation", () => {
    assert.deepEqual(cited("Dr. Khalifa explains this at 12:34 in the sermon."), []);
  });

  test("a key in a sentence is linked, as the answer names it", () => {
    const line =
      "5:91 says the devil wants to use them, the footnote to 2:219 adds more, and verses such as 52:23, or 2:255-257, describe paradise.";
    assert.deepEqual(cited(line), ["5:91", "2:219", "52:23", "2:255-257"]);
    assert.equal(spanText(spansOf(line)), line);
    assert.deepEqual(cited("Key verses:\n- 2:255 the Throne"), ["2:255"]);
    assert.deepEqual(cited('1. 2:51: "when we summoned Moses for forty nights"'), ["2:51"]);
  });

  test("a Bible reference, a moment or a time of day in a sentence stays text", () => {
    assert.deepEqual(cited("Matthew 5:17 and 1 Corinthians 13:4 say otherwise."), []);
    assert.deepEqual(cited("Rev. 22:18 warns against adding."), []);
    assert.deepEqual(cited("He says so around 4:55, and again at the 12:34 mark."), []);
    assert.deepEqual(cited("The program starts at 5:30 pm, or 1:02:33 into it."), []);
    assert.deepEqual(cited("The ratio 3:2 and 2.5:1 are not verses, nor is 115:1."), []);
  });

  test("an appendix named by its number is linked to it", () => {
    const spans = spansOf("anything that alters the mind (Appendix 35, Drugs & Alcohol).");
    const appendix = spans.find((s) => s.kind === "appendix");
    assert.deepEqual(appendix && { ...appendix, at: 0 }, {
      kind: "appendix",
      at: 0,
      number: 35,
      label: "Appendix 35",
    });
    assert.equal(spanText(spans), "anything that alters the mind (Appendix 35, Drugs & Alcohol).");
    assert.equal(
      spansOf("Appendix 39 and Appendix 0").some((s) => s.kind === "appendix"),
      false,
    );
  });

  test("a Library work the service linked by its name is a link to the work", () => {
    const spans = spansOf(
      "The *[Submitters Perspective](/library/work/sp-1989?page=3)* adds that (65:11).",
    );
    const em = spans.find((s) => s.kind === "em");
    const work = em?.kind === "em" ? em.spans.find((s) => s.kind === "work") : undefined;
    assert.deepEqual(work && { ...work, at: 0 }, {
      kind: "work",
      at: 0,
      href: "/library/work/sp-1989?page=3",
      label: "Submitters Perspective",
    });
    assert.deepEqual(cited("The [newsletter](/library/work/sp-1989) adds that (65:11)."), [
      "65:11",
    ]);
    assert.equal(
      spanText(spansOf("A [site](https://example.com) stays as written.")),
      "A [site](https://example.com) stays as written.",
    );
  });

  test("a verse that does not exist stays as written", () => {
    assert.deepEqual(cited("See (1:30)."), []);
    assert.equal(spanText(spansOf("See (1:30) and [115:1].")), "See (1:30) and [115:1].");
    assert.deepEqual(cited("(1:7, 1:30)"), ["1:7"]);
  });

  test("a key in square brackets is a citation, without its brackets", () => {
    assert.deepEqual(cited("the Throne [2:255]"), ["2:255"]);
    assert.equal(spanText(spansOf("the Throne [2:255]")), "the Throne 2:255");
  });

  test("a citation flush against a word, or after a no-break space, gets a plain space", () => {
    assert.equal(spanText(spansOf("mercy(7:156)")), "mercy (7:156)");
    assert.equal(spanText(spansOf("mercy\u00a0(7:156)")), "mercy (7:156)");
  });

  test("bold and italics keep their citations", () => {
    const [strong] = spansOf("**God alone (39:45)**");
    assert.equal(strong?.kind, "strong");
    assert.deepEqual(cited("**God alone (39:45)**"), ["39:45"]);
    assert.deepEqual(cited("_only God (39:45)_ and *more*"), ["39:45"]);
    assert.equal(spanText(spansOf("2 * 19 * 3")), "2 * 19 * 3");
  });
});

describe("an answer's blocks", () => {
  test("a heading with text under it is a heading, then a paragraph", () => {
    assert.deepEqual(blocksOf("## Intercession\nThe Quran says\nthere is none."), [
      { kind: "heading", text: "Intercession" },
      { kind: "paragraph", text: "The Quran says there is none." },
    ]);
  });

  test("a list after a lead line is a list", () => {
    assert.deepEqual(blocksOf("Key verses:\n- 2:255 the Throne\n- 39:44 intercession"), [
      { kind: "paragraph", text: "Key verses:" },
      { kind: "list", ordered: false, items: ["2:255 the Throne", "39:44 intercession"] },
    ]);
  });

  test("numbered items are an ordered list, a blank line apart or not", () => {
    assert.deepEqual(blocksOf("1. Believe\n\n2. Pray\n3) Give"), [
      { kind: "list", ordered: true, items: ["Believe", "Pray", "Give"] },
    ]);
  });

  test("paragraphs are a blank line apart, and a line after a list starts one", () => {
    assert.deepEqual(blocksOf("One\ntwo.\n\n- a\nThree."), [
      { kind: "paragraph", text: "One two." },
      { kind: "list", ordered: false, items: ["a"] },
      { kind: "paragraph", text: "Three." },
    ]);
  });

  test("bold or italic at the start of a line is not an item", () => {
    assert.deepEqual(blocksOf("**Note:** this\n*Mercy* first"), [
      { kind: "paragraph", text: "**Note:** this *Mercy* first" },
    ]);
  });

  test("an answer as plain text drops its marks and keeps its lines", () => {
    assert.equal(
      plainOf("# Mercy\n**God** is merciful (7:156).\n\n- first\n- *second*"),
      "Mercy\nGod is merciful (7:156).\nfirst\nsecond",
    );
  });
});

describe("a passage's scripture", () => {
  test("references that run on from a Bible book stay the Bible's", () => {
    assert.deepEqual(cited("John 2:11, 4:54, 6:2 count the signs."), []);
    assert.deepEqual(cited("portions of the Gospel of John (1:1\u20136:11; 6:35\u201314:26)"), []);
    assert.deepEqual(cited("Born a Nazarene (Mat 2:23)"), []);
    assert.deepEqual(cited("Revelations 13:15-18"), []);
  });

  test("a prophet the Quran names keeps his verse", () => {
    assert.deepEqual(cited("John (19:7) was given his name by God."), ["19:7"]);
  });

  test("a study of the Bible reads its bare keys as the Bible's, its bracketed ones as the Quran's", () => {
    const texts = [
      "Matthew 28:1 and Mark 16:2 differ.",
      "At dawn (28:1)",
      "[3:59] Jesus is like Adam.",
    ];
    assert.equal(scriptureOf(texts), "bible");
    assert.deepEqual(labels(spansOf("At dawn (28:1)", "bible")), []);
    assert.deepEqual(labels(spansOf("[3:59] Jesus is like Adam.", "bible")), ["3:59"]);
    assert.deepEqual(labels(spansOf("as Quran 6:150 says", "bible")), ["6:150"]);
  });

  test("a passage that cites the Quran more stays the Quran's", () => {
    assert.equal(scriptureOf(["[2:255] God.", "[3:59] Adam.", "John 14:16"]), "quran");
  });
});

test("a superscript number after a claim is a footnote, two numbers apart are two", () => {
  const notes = spansOf("God alone¹. Twelve¹² and more² ³.")
    .filter((s) => s.kind === "note")
    .map((s) => (s.kind === "note" ? s.number : 0));
  assert.deepEqual(notes, [1, 12, 2, 3]);
  assert.equal(spanText(spansOf("God alone¹.")), "God alone.");
});

test("an issue named by its month is the way to the cited issue of that date", () => {
  const spans = spansOf("The November 2017 issue notes it⁴, as does the December 2021 issue.");
  const issues = spans.flatMap((s) => (s.kind === "issue" ? [[s.label, s.date]] : []));
  assert.deepEqual(issues, [
    ["November 2017 issue", "November 2017"],
    ["December 2021 issue", "December 2021"],
  ]);
  assert.equal(
    spanText(spans),
    "The November 2017 issue notes it, as does the December 2021 issue.",
  );
  const sources = [
    { label: "Submitters Perspective, December 2017" },
    { label: "Submitters Perspective, November 2017" },
  ];
  assert.equal(
    issueSource("November 2017", sources)?.label,
    "Submitters Perspective, November 2017",
  );
  assert.equal(issueSource("December 2021", sources), undefined);
});

test("an address a work's text writes out is a link, and an answer's stays as written", () => {
  const links = (text: string) =>
    spansOf(text, "quran", true).flatMap((s) => (s.kind === "link" ? [s.href] : []));
  assert.deepEqual(links("https://sunnah.com/bukhari:3455\nhttps://sunnah.com/ibnmajah:2871"), [
    "https://sunnah.com/bukhari:3455",
    "https://sunnah.com/ibnmajah:2871",
  ]);
  // What ends its sentence, or closes a parenthesis around it, is not the address's.
  assert.deepEqual(links("See https://example.org/a/2:255. Then (https://example.org/b)."), [
    "https://example.org/a/2:255",
    "https://example.org/b",
  ]);
  assert.deepEqual(links("At https://en.wikipedia.org/wiki/Caliph_(title), and 2:255."), [
    "https://en.wikipedia.org/wiki/Caliph_(title)",
  ]);
  const text = "See https://example.org/a. Then 2:255.";
  assert.equal(spanText(spansOf(text, "quran", true)), text);
  assert.deepEqual(labels(spansOf(text, "quran", true)), ["2:255"]);
  assert.equal(
    spansOf("See https://example.org/a.").some((s) => s.kind === "link"),
    false,
  );
});
