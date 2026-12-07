// The Quran's rows shaped into the book quran-book.typ sets: a sura's verses as rows, a language
// a cell, each footnote marker bound to its note. Nothing here reads a database or a file, so
// the shaping is tested alone (src/quran-book.test.mjs).
import { inflateSync } from "node:zlib";

/** A credited translator that is a machine: the notice says so, and that the English was its source. */
export const MACHINE = new Set(["DeepL"]);

/** The face a language is set in, by its script. */
export const scriptOf = (language) =>
  language === "persian"
    ? "arabic"
    : language === "urdu"
      ? "urdu"
      : language === "bengali"
        ? "bengali"
        : language === "tamil"
          ? "tamil"
          : "latin";

/**
 * An edition as its key names it: the languages whose columns it holds, in order, and whether
 * the Arabic stands with them ("english", "english+arabic", "english+turkish+arabic"). The key
 * is what the reader asks for and what `quran_editions` keeps, so the Arabic is always last.
 */
export function editionOf(key, known) {
  const names = key.split("+");
  const arabic = names.at(-1) === "arabic";
  const languages = arabic ? names.slice(0, -1) : names;
  for (const l of languages) if (!known.includes(l)) throw new Error(`No translation named ${l}`);
  if (!languages.length) throw new Error(`${key}: the Arabic stands with a translation`);
  if (new Set(languages).size < languages.length) throw new Error(`${key}: a language twice`);
  if (languages.length > 2)
    throw new Error(`${key}: the page holds two translations side by side at most`);
  return { key, languages, arabic };
}

/** The editions every publish builds: each language alone, and each with the Arabic. */
export const standardEditions = (known) => known.flatMap((l) => [l, `${l}+arabic`]);

// A note's reference, "2:1" or "২:১" or "2:1-5"; the digits may be the script's own.
const DIGITS = "\\d\\u0660-\\u0669\\u06f0-\\u06f9\\u09e6-\\u09ef\\u0be6-\\u0bef";
const NOTE_HEAD = new RegExp(
  `^\\s*([±*]+)\\s*(?:([${DIGITS}]+:[${DIGITS}]+(?:\\s*[-\\u2013]\\s*[${DIGITS}]+)?)\\s*)?`,
);

/**
 * A verse's footnote text as its notes. Each opens with its marker and reference and may run on
 * in paragraphs; a paragraph with no marker belongs to the note before it. The marker is kept
 * at its length, so a verse's second note prints with two signs as the book has it.
 */
export function notesOf(text) {
  const out = [];
  for (const para of String(text ?? "").split(/\n\s*\n/)) {
    const m = para.match(NOTE_HEAD);
    const body = (m ? para.slice(m[0].length) : para).replace(/±/g, "*").trim();
    if (m || !out.length)
      out.push({ mark: "*".repeat(m ? m[1].length : 1), ref: m?.[2] ?? "", paras: [body] });
    else out.at(-1).paras.push(body);
  }
  return out.filter((n) => n.paras.some(Boolean));
}

/**
 * Text as strings and markers. Each marker takes the next note waiting for its verse, in the
 * order the text reaches them; one with no note left stays a bare sign.
 */
export function parts(text, queue) {
  const out = [];
  for (const piece of String(text ?? "").split(/\s*([±*]+)/)) {
    if (!piece) continue;
    if (/^[±*]+$/.test(piece)) {
      const note = queue.shift();
      out.push({
        mark: "*".repeat(piece.length),
        ...(note ? { ref: note.ref, paras: note.paras } : {}),
      });
    } else out.push(piece);
  }
  return out;
}

/** The notice's sentence on whose translation this is, a language at a time. */
export function noticeOf(langs) {
  if (langs.length === 1 && langs[0].key === "english")
    return "Authorized English Version, translated from the original by Rashad Khalifa, Ph.D.";
  return [
    "Translated from the original into English by Rashad Khalifa, Ph.D.",
    ...langs
      .filter((l) => l.key !== "english")
      .map((l) =>
        l.translator
          ? MACHINE.has(l.translator)
            ? `Translated into ${l.label} by machine (${l.translator}) from the English edition, and not yet reviewed by a translator.`
            : `Translated into ${l.label} by ${l.translator}.`
          : `The ${l.label} translation.`,
      ),
  ].join(" ");
}

/**
 * The book: `langs` in the order their columns stand, each `{ key, label, native, dir, lang,
 * translator }`; `subtitles` and `footnotes` as maps from a verse's id to its row. A subtitle's
 * markers take their notes before the verse's, since the subtitle prints first.
 */
export function shapeBook({ langs, arabic, chapters, verses, subtitles, footnotes }) {
  const byChapter = Map.groupBy(verses, (v) => v.chapter_number);
  const keys = langs.map((l) => l.key);
  return {
    title: `Quran: The Final Testament (${langs.map((l) => l.label).join(", ")})`,
    authors: [
      "Rashad Khalifa, Ph.D.",
      ...langs.map((l) => l.translator).filter((name) => name && !MACHINE.has(name)),
    ],
    notice: noticeOf(langs),
    arabic,
    langs: langs.map((l) => ({
      key: l.key,
      label: l.label,
      native: l.native,
      dir: l.dir,
      lang: l.lang,
      script: scriptOf(l.key),
      // The title page names a person or a body, never a machine; the notice says the rest.
      credit: l.translator && !MACHINE.has(l.translator) ? l.translator : "",
    })),
    suras: chapters.map((c) => ({
      n: c.chapter_number,
      arabic: c.title_arabic ?? "",
      translit: c.title_transliterated ?? "",
      titles: keys.map((k) => c[`title_${k}`] || c.title_english || ""),
      rows: (byChapter.get(c.chapter_number) ?? []).map((v) => ({
        c: v.chapter_number,
        v: v.verse_number,
        ar: arabic ? (v.arabic ?? "") : "",
        cells: keys.map((k) => {
          const queue = notesOf(footnotes.get(v.verse_id)?.[k]);
          const sub = subtitles.get(v.verse_id)?.[k];
          const cell = { sub: sub ? parts(sub, queue) : null, parts: parts(v[k], queue) };
          // A note no marker claimed still prints, after its verse.
          cell.parts.push(...queue.map((n) => ({ ...n, loose: true })));
          return cell;
        }),
      })),
    })),
  };
}

/**
 * A WOFF file as the TrueType or OpenType file it wraps. The typesetter reads only those, and
 * the faces the repository holds (@fontsource) come as WOFF.
 */
export function woffToSfnt(woff) {
  if (woff.toString("latin1", 0, 4) !== "wOFF") throw new Error("not a WOFF file");
  const flavor = woff.readUInt32BE(4);
  const count = woff.readUInt16BE(12);
  const tables = [];
  for (let i = 0; i < count; i++) {
    const at = 44 + i * 20;
    const offset = woff.readUInt32BE(at + 4);
    const packed = woff.readUInt32BE(at + 8);
    const length = woff.readUInt32BE(at + 12);
    const raw = woff.subarray(offset, offset + packed);
    tables.push({
      tag: woff.subarray(at, at + 4),
      sum: woff.readUInt32BE(at + 16),
      data: packed < length ? inflateSync(raw) : raw,
    });
  }
  const pow = 2 ** Math.floor(Math.log2(count));
  const head = Buffer.alloc(12 + count * 16);
  head.writeUInt32BE(flavor, 0);
  head.writeUInt16BE(count, 4);
  head.writeUInt16BE(pow * 16, 6);
  head.writeUInt16BE(Math.log2(pow), 8);
  head.writeUInt16BE(count * 16 - pow * 16, 10);
  let offset = head.length;
  const bodies = [];
  tables.forEach((t, i) => {
    const at = 12 + i * 16;
    t.tag.copy(head, at);
    head.writeUInt32BE(t.sum, at + 4);
    head.writeUInt32BE(offset, at + 8);
    head.writeUInt32BE(t.data.length, at + 12);
    // Tables start on four-byte boundaries.
    const pad = (4 - (t.data.length % 4)) % 4;
    bodies.push(t.data, Buffer.alloc(pad));
    offset += t.data.length + pad;
  });
  return Buffer.concat([head, ...bodies]);
}
