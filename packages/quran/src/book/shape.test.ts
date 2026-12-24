import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { deflateSync } from "node:zlib";
import {
  builtFrom,
  editionOf,
  notesOf,
  noticeOf,
  parts,
  shapeBook,
  standardEditions,
  woffToSfnt,
} from "./index.ts";

const english = { key: "english", label: "English", native: "English", dir: "ltr", lang: "en" };
const turkish = { key: "turkish", label: "Turkish", native: "Türkçe", dir: "ltr", lang: "tr" };

test("an edition's key names its languages in order, and the Arabic last", () => {
  const known = ["english", "turkish", "french"];
  assert.deepEqual(editionOf("english", known), {
    key: "english",
    languages: ["english"],
    arabic: false,
  });
  assert.deepEqual(editionOf("turkish+english+arabic", known), {
    key: "turkish+english+arabic",
    languages: ["turkish", "english"],
    arabic: true,
  });
  assert.throws(() => editionOf("arabic", known), /stands with a translation/);
  assert.throws(() => editionOf("arabic+english", known), /No translation named arabic/);
  assert.throws(() => editionOf("english+klingon", known), /No translation named klingon/);
  assert.throws(() => editionOf("english+english", known), /twice/);
  assert.throws(() => editionOf("english+turkish+french", known), /two translations/);
});

test("the standard editions are each language alone and with the Arabic", () => {
  assert.deepEqual(standardEditions(["english", "turkish"]), [
    "english",
    "english+arabic",
    "turkish",
    "turkish+arabic",
  ]);
});

test("a footnote row is its notes, each with its marker, reference and paragraphs", () => {
  assert.deepEqual(notesOf("±2:1 First.\n\nIt runs on.\n\n±±2:1-5 Second."), [
    { mark: "*", ref: "2:1", paras: ["First.", "It runs on."] },
    { mark: "**", ref: "2:1-5", paras: ["Second."] },
  ]);
});

test("a note's reference may be in its script's own digits, or absent", () => {
  assert.deepEqual(notesOf("*২:১ নোট"), [{ mark: "*", ref: "২:১", paras: ["নোট"] }]);
  assert.deepEqual(notesOf("A note with no marker."), [
    { mark: "*", ref: "", paras: ["A note with no marker."] },
  ]);
  assert.deepEqual(notesOf(null), []);
  assert.deepEqual(notesOf("  \n\n "), []);
});

test("a marker inside a note prints as the sign", () => {
  assert.deepEqual(notesOf("±3:7 See ±4:1 too.")[0]?.paras, ["See *4:1 too."]);
});

test("each marker takes the next note of its verse, and keeps its length", () => {
  const queue = notesOf("±1:1 One.\n\n±±1:1 Two.");
  assert.deepEqual(parts("In the name± of GOD±± Most Gracious.", queue), [
    "In the name",
    { mark: "*", ref: "1:1", paras: ["One."] },
    " of GOD",
    { mark: "**", ref: "1:1", paras: ["Two."] },
    " Most Gracious.",
  ]);
  assert.equal(queue.length, 0);
});

test("a marker with no note left is a bare sign", () => {
  assert.deepEqual(parts("Text*", []), ["Text", { mark: "*" }]);
});

test("the notice names each translation, and says when one is a machine's", () => {
  assert.equal(
    noticeOf([english]),
    "Authorized English Version, translated from the original by Rashad Khalifa, Ph.D.",
  );
  assert.equal(
    noticeOf([{ ...turkish, translator: "Teslim Olanlar" }]),
    "Translated from the original into English by Rashad Khalifa, Ph.D. Translated into Turkish by Teslim Olanlar.",
  );
  assert.equal(
    noticeOf([english, { ...turkish, translator: "DeepL" }]),
    "Translated from the original into English by Rashad Khalifa, Ph.D. Translated into Turkish by machine (DeepL) from the English edition, and not yet reviewed by a translator.",
  );
  assert.equal(
    noticeOf([{ ...turkish, translator: "" }]),
    "Translated from the original into English by Rashad Khalifa, Ph.D. The Turkish translation.",
  );
});

const quran = {
  chapters: [
    {
      chapter_number: 1,
      title_english: "The Key",
      title_turkish: "",
      title_arabic: "الفاتحة",
      title_transliterated: "Al-Faatihah",
    },
  ],
  verses: [
    {
      verse_id: "1:1",
      chapter_number: 1,
      verse_number: 1,
      english: "In the name of GOD.±",
      turkish: "Tanrı'nın adıyla.",
      arabic: "بسم الله",
    },
    {
      verse_id: "1:2",
      chapter_number: 1,
      verse_number: 2,
      english: "Praise be to GOD.",
      turkish: "Övgü Tanrı'ya.",
      arabic: "الحمد لله",
    },
  ],
  subtitles: new Map([["1:2", { verse_id: "1:2", english: "Praise±", turkish: null }]]),
  footnotes: new Map([
    ["1:1", { verse_id: "1:1", english: "±1:1 A note.", turkish: "±1:1 Yersiz bir not." }],
    ["1:2", { verse_id: "1:2", english: "±1:2 On the subtitle.", turkish: null }],
  ]),
};

test("a book holds a row a verse and a cell a language", () => {
  const book = shapeBook({
    langs: [english, { ...turkish, translator: "Teslim Olanlar" }],
    arabic: false,
    ...quran,
  });
  assert.equal(book.title, "Quran: The Final Testament (English, Turkish)");
  assert.deepEqual(book.authors, ["Rashad Khalifa, Ph.D.", "Teslim Olanlar"]);
  assert.deepEqual(
    book.langs.map((l) => [l.key, l.script, l.credit]),
    [
      ["english", "latin", ""],
      ["turkish", "latin", "Teslim Olanlar"],
    ],
  );
  const [sura] = book.suras;
  // A language with no title of its own takes the English.
  assert.deepEqual(sura?.titles, ["The Key", "The Key"]);
  assert.equal(sura?.rows.length, 2);
  // Without the Arabic asked for, none is carried.
  assert.equal(sura?.rows[0]?.ar, "");
  assert.deepEqual(sura?.rows[0]?.cells[0]?.parts, [
    "In the name of GOD.",
    { mark: "*", ref: "1:1", paras: ["A note."] },
  ]);
});

test("a note no marker claims still prints, after its verse", () => {
  const book = shapeBook({ langs: [turkish], arabic: true, ...quran });
  const first = book.suras[0]?.rows[0];
  assert.equal(first?.ar, "بسم الله");
  assert.deepEqual(first?.cells[0]?.parts, [
    "Tanrı'nın adıyla.",
    { mark: "*", ref: "1:1", paras: ["Yersiz bir not."], loose: true },
  ]);
});

test("a subtitle's marker takes its note before the verse's", () => {
  const book = shapeBook({ langs: [english], arabic: false, ...quran });
  const cell = book.suras[0]?.rows[1]?.cells[0];
  assert.deepEqual(cell?.sub, ["Praise", { mark: "*", ref: "1:2", paras: ["On the subtitle."] }]);
  assert.deepEqual(cell?.parts, ["Praise be to GOD."]);
});

test("a machine is credited in the notice, never on the title page or as an author", () => {
  const book = shapeBook({
    langs: [{ ...turkish, translator: "DeepL" }],
    arabic: false,
    ...quran,
  });
  assert.equal(book.langs[0]?.credit, "");
  assert.deepEqual(book.authors, ["Rashad Khalifa, Ph.D."]);
  assert.match(book.notice, /by machine \(DeepL\)/);
});

/** A WOFF file around the given tables, the second one compressed. */
function woff(tables: [string, Buffer][]) {
  const head = Buffer.alloc(44 + tables.length * 20);
  head.write("wOFF", 0, "latin1");
  head.writeUInt32BE(0x00010000, 4);
  head.writeUInt16BE(tables.length, 12);
  let offset = head.length;
  const bodies: Buffer[] = [];
  tables.forEach(([tag, data], i) => {
    const packed = i === 1 ? deflateSync(data) : data;
    const at = 44 + i * 20;
    head.write(tag, at, "latin1");
    head.writeUInt32BE(offset, at + 4);
    head.writeUInt32BE(packed.length, at + 8);
    head.writeUInt32BE(data.length, at + 12);
    head.writeUInt32BE(i + 1, at + 16);
    bodies.push(packed);
    offset += packed.length;
  });
  return new Uint8Array(Buffer.concat([head, ...bodies]));
}

test("a WOFF file unpacks into the font it wraps", async () => {
  const cmap = Buffer.from("abcde");
  const glyf = Buffer.alloc(400, "g");
  const sfnt = Buffer.from(
    await woffToSfnt(
      woff([
        ["cmap", cmap],
        ["glyf", glyf],
        ["head", Buffer.from("1234")],
      ]),
    ),
  );
  assert.equal(sfnt.readUInt32BE(0), 0x00010000);
  assert.equal(sfnt.readUInt16BE(4), 3);
  // Three tables: the search range is the largest power of two under them, times sixteen.
  assert.equal(sfnt.readUInt16BE(6), 32);
  assert.equal(sfnt.readUInt16BE(8), 1);
  assert.equal(sfnt.readUInt16BE(10), 16);
  const table = (i: number) => {
    const at = 12 + i * 16;
    const offset = sfnt.readUInt32BE(at + 8);
    assert.equal(offset % 4, 0);
    return {
      tag: sfnt.toString("latin1", at, at + 4),
      sum: sfnt.readUInt32BE(at + 4),
      data: sfnt.subarray(offset, offset + sfnt.readUInt32BE(at + 12)),
    };
  };
  assert.deepEqual(table(0), { tag: "cmap", sum: 1, data: cmap });
  assert.deepEqual(table(1), { tag: "glyf", sum: 2, data: glyf });
  assert.equal(table(2).data.toString(), "1234");
  await assert.rejects(woffToSfnt(new TextEncoder().encode("OTTO and the rest")), /not a WOFF/);
});

test("the template reads only what the shaping gives it", () => {
  const template = readFileSync(new URL("./book.typ", import.meta.url), "utf8");
  const book = shapeBook({ langs: [english], arabic: false, ...quran });
  const given = new Set([...Object.keys(book), "edition"]);
  // Not the file names in its comments, which a hyphen leads.
  for (const [, field] of template.matchAll(/(?<![-\w])book\.([a-z]+)/g))
    assert.ok(
      given.has(field ?? ""),
      `the template reads book.${field}, which the shaping does not set`,
    );
});

test("an edition is named by its text and by everything that sets it", async () => {
  const bytes = (s: string) => new TextEncoder().encode(s);
  const made = {
    typesetter: "1",
    template: bytes("t"),
    mark: bytes("m"),
    fonts: [bytes("a"), bytes("b")],
    book: { title: "Quran" },
  };
  const from = await builtFrom(made);
  assert.match(from, /^[0-9a-f]{64}$/);
  assert.equal(await builtFrom({ ...made }), from);
  for (const change of [
    { typesetter: "2" },
    { tags: true },
    { template: bytes("u") },
    { mark: bytes("n") },
    { fonts: [bytes("b"), bytes("a")] },
    { book: { title: "Qur'an" } },
  ])
    assert.notEqual(await builtFrom({ ...made, ...change }), from);
});
