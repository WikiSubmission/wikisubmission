// The Quran as a PDF in any language the site holds, from the database as it stands, for the
// Library's International shelf. The page is HTML set in the brand's tones and type roles and
// printed by the Chrome on this machine (puppeteer-core drives it; nothing is downloaded), which
// shapes every script the translations use. Open fonts are embedded, one serif a script (Noto
// Serif, Noto Naskh Arabic, Noto Nastaliq Urdu, Noto Serif Bengali, Noto Serif Tamil), Inter for
// the numbers and labels as the link preview cards use it, and Amiri Quran for the Arabic.
//
//   pnpm db quran:pdf <language|all> [--prod] [--arabic] [--translator bengali=Name,...] [--force] [--out <dir>]
//
// A translation's credit is the Library's: the translator credited on the language's work (the
// International shelf, role translator), which the dashboard edits and this reads; --translator
// seeds one, and the SQL links the name to the work. Reads with the anon key, since the text is
// public: the local stack unless --prod. An edition whose text, credit and layout the Library
// already holds (the work's meta keeps a hash of what it was built from) is skipped, so a
// publish touches only what changed; --force builds it anyway. Writes into
// .written/quran/pdf: the PDF under its hash as library:upload expects (uploads.json), the HTML it
// was printed from, and quran-pdf.sql, which adds or refreshes the International shelf, a work a
// language and its hosted PDF, for prod:run after the upload. Nothing here writes to a database.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import puppeteer from "puppeteer-core";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../..");
const { TRANSLATIONS } = await import(
  pathToFileURL(resolve(root, "packages/quran/src/translations.ts")).href
);

const args = process.argv.slice(2);
const option = (name) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : undefined;
};
const flag = (name) => args.includes(`--${name}`);
/** Bumped when the page's design changes, so every edition is built again on the next publish. */
const LAYOUT = 4;
/** A credited translator that is a machine: the notice says so, and that the English was its source. */
const MACHINE = new Set(["DeepL"]);
const VALUED = new Set(["--out", "--translator"]);
/** `--translator bengali=Mashiul,persian=Name`, or one name when one language is built. */
const translatorsGiven = new Map(
  (option("translator") ?? "")
    .split(",")
    .filter(Boolean)
    .map((pair) => (pair.includes("=") ? pair.split("=", 2) : [null, pair]))
    .map(([l, n]) => [l, n.trim()]),
);
const wanted = args.find((a, i) => !a.startsWith("--") && !VALUED.has(args[i - 1] ?? ""));
const url = process.env.QURAN_PDF_URL;
const key = process.env.QURAN_PDF_KEY;
if (!url || !key)
  throw new Error("QURAN_PDF_URL and QURAN_PDF_KEY are required (quran-pdf.sh sets them)");
const out = resolve(option("out") ?? resolve(here, "../.written/quran/pdf"));
const withArabic = flag("arabic");
const force = flag("force");
const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
if (!existsSync(chrome)) throw new Error(`No Chrome at ${chrome}; set CHROME to its executable`);
mkdirSync(out, { recursive: true });

const languages =
  !wanted || wanted === "all"
    ? Object.keys(TRANSLATIONS)
    : wanted.split(",").map((l) => {
        if (!Object.hasOwn(TRANSLATIONS, l)) throw new Error(`No translation named ${l}`);
        return l;
      });

// ---- the text, read a page at a time as PostgREST serves it

async function rows(table, select, order) {
  const all = [];
  for (let from = 0; ; from += 1000) {
    const r = await fetch(`${url}/rest/v1/${table}?select=${select}&order=${order}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${from}-${from + 999}` },
    });
    if (!r.ok && r.status !== 416) throw new Error(`${table}: ${r.status} ${await r.text()}`);
    const page = r.status === 416 ? [] : await r.json();
    all.push(...page);
    if (page.length < 1000) return all;
  }
}

/**
 * A language's work as the Library holds it, read as a reader may: the translator it credits
 * (role translator, in order) and the hash of what its edition was built from.
 */
async function heldEdition(slug) {
  const r = await fetch(
    `${url}/rest/v1/library_works?select=meta,library_work_authors(role,position,library_authors(name))&slug=eq.${encodeURIComponent(slug)}`,
    { headers: { apikey: key, Authorization: `Bearer ${key}` } },
  );
  // A failed read stops the build: an edition made without it would go out uncredited.
  if (!r.ok) throw new Error(`library_works ${slug}: ${r.status} ${await r.text()}`);
  const [work] = await r.json();
  const credits = (work?.library_work_authors ?? [])
    .filter((c) => c.role === "translator")
    .sort((a, b) => a.position - b.position)
    .map((c) => c.library_authors?.name)
    .filter(Boolean);
  const meta = work?.meta && typeof work.meta === "object" ? work.meta : {};
  return {
    translator: credits.join(", "),
    builtFrom: typeof meta.built_from === "string" ? meta.built_from : "",
  };
}

async function readQuran(language) {
  const [chapters, verses, subtitles, footnotes] = await Promise.all([
    rows(
      "quran_chapters",
      `chapter_number,title_${language},title_arabic,title_transliterated,verse_count`,
      "chapter_number",
    ),
    rows(
      "quran_verses",
      `verse_id,chapter_number,verse_number,verse_index,${language}${withArabic ? ",arabic" : ""}`,
      "verse_index",
    ),
    rows("quran_subtitles", `verse_id,${language}`, "verse_id"),
    rows("quran_footnotes", `verse_id,${language}`, "verse_id"),
  ]);
  const sub = new Map(subtitles.filter((s) => s[language]).map((s) => [s.verse_id, s[language]]));
  const note = new Map(footnotes.filter((f) => f[language]).map((f) => [f.verse_id, f[language]]));
  return { chapters, verses, sub, note };
}

// ---- fonts: each script's serif, Inter for figures and labels, Amiri Quran for the Arabic

const fontsource = (pkg, sheets) =>
  sheets
    .map((sheet) => {
      const dir = resolve(here, `../node_modules/@fontsource/${pkg}`);
      const css = readFileSync(resolve(dir, `${sheet}.css`), "utf8");
      return css.replace(/url\(\.\/files\//g, `url(${pathToFileURL(dir).href}/files/`);
    })
    .join("\n");

/** What a language is set in: the serif family for its script, its measure and its line. */
const SCRIPTS = {
  latin: {
    css: fontsource("noto-serif", ["400", "700", "400-italic"]),
    family: "'Noto Serif'",
    size: "10pt",
    line: "1.45",
    verseSize: "10pt",
    noteLine: "1.4",
    contentsLine: "1.35",
  },
  arabic: {
    css: fontsource("noto-naskh-arabic", ["400", "500"]),
    family: "'Noto Naskh Arabic'",
    size: "11.5pt",
    line: "1.75",
    verseSize: "11.5pt",
    noteLine: "1.65",
    contentsLine: "1.35",
  },
  urdu: {
    css: fontsource("noto-nastaliq-urdu", ["400", "500"]),
    family: "'Noto Nastaliq Urdu'",
    size: "10.5pt",
    line: "2.0",
    verseSize: "10.5pt",
    noteLine: "1.9",
    contentsLine: "1.1",
  },
  bengali: {
    css: fontsource("noto-serif-bengali", ["400", "500", "600"]),
    family: "'Noto Serif Bengali'",
    size: "10pt",
    line: "1.6",
    verseSize: "10pt",
    noteLine: "1.5",
    contentsLine: "1.35",
  },
  tamil: {
    css: fontsource("noto-serif-tamil", ["400", "700"]),
    family: "'Noto Serif Tamil'",
    size: "9pt",
    line: "1.55",
    verseSize: "9pt",
    noteLine: "1.45",
    contentsLine: "1.35",
  },
};
const scriptOf = (language) =>
  language === "persian"
    ? "arabic"
    : language === "urdu"
      ? "urdu"
      : language === "bengali"
        ? "bengali"
        : language === "tamil"
          ? "tamil"
          : "latin";
const interCss = fontsource("inter", ["400", "500", "600"]);
const amiri = pathToFileURL(resolve(root, "apps/web/app/fonts/AmiriQuran-Regular.ttf")).href;
const mark = pathToFileURL(resolve(root, "packages/ui/assets/logo.png")).href;

// ---- the page

/** A string in a CSS content property. */
const cssString = (s) =>
  `"${String(s ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')}"`;
const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
/** The footnote marker the text carries (±) as a sign; a stray asterisk reads the same. */
const marked = (s) => esc(s).replace(/\s*[±*]+/g, '<sup class="mark">*</sup>');
/** A footnote's leading reference, "±2:1 " or "*২:১ ", set as its label. The digits may be the script's own. */
const DIGITS = "\\d\\u0660-\\u0669\\u06f0-\\u06f9\\u09e6-\\u09ef\\u0be6-\\u0bef";
const NOTE_REF = new RegExp(
  `^\\s*[±*]*\\s*([${DIGITS}]+:[${DIGITS}]+(?:\\s*[-\\u2013]\\s*[${DIGITS}]+)?)\\s*`,
);
const noteParts = (text) => {
  const m = String(text).match(NOTE_REF);
  return m
    ? { ref: m[1], body: String(text).slice(m[0].length) }
    : { ref: "", body: String(text).replace(/^\s*[±*]+\s*/, "") };
};

function css(language, chapters = []) {
  const t = TRANSLATIONS[language];
  const s = SCRIPTS[scriptOf(language)];
  const title = `title_${language}`;
  const [start, end] = t.dir === "rtl" ? ["@top-right", "@top-left"] : ["@top-left", "@top-right"];
  const headers = chapters
    .map(
      (c) =>
        `@page sura-${c.chapter_number} { ${start} { content: ${cssString(`${c.chapter_number} · ${c[title] || c.title_english}`)}; font: 7.5pt ${s.family}, serif; color: var(--ink-3); direction: ${t.dir}; } ${end} { content: ${cssString(c.title_arabic)}; font: 9pt "Amiri Quran", serif; color: var(--ink-3); direction: rtl; } }`,
    )
    .join("\n");
  return `
${s.css}
${interCss}
@font-face { font-family: "Amiri Quran"; src: url(${amiri}) format("truetype"); }
:root {
  --ink-1: #000000; --ink-2: #3c3c43; --ink-3: #6c6c70;
  --hairline: rgba(60, 60, 67, 0.29); --hairline-soft: rgba(60, 60, 67, 0.16);
  --serif: ${s.family}, 'Noto Serif', serif;
  --sans: 'Inter', 'Noto Serif', sans-serif;
  --arabic: 'Amiri Quran', 'Noto Naskh Arabic', serif;
}
@page { size: A5; margin: 15mm 14mm 17mm;
  @bottom-center { content: counter(page); font: 500 7.5pt var(--sans); color: var(--ink-3); font-variant-numeric: tabular-nums; } }
@page :first { @bottom-center { content: none } }
@page front { @bottom-center { content: none } }
@page contents { }
${headers}
html { font-family: var(--serif); font-size: ${s.size}; line-height: ${s.line}; color: var(--ink-1); -webkit-print-color-adjust: exact; }
body { margin: 0; }
p { margin: 0; }
.front { page: front; break-after: page; height: 178mm; box-sizing: border-box; }
.cover { display: flex; flex-direction: column; align-items: center; text-align: center; direction: ltr; }
.cover .centered { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7mm; }
.cover img { width: 32mm; height: auto; margin-bottom: 6mm; }
.cover .title { font-family: var(--sans); font-weight: 600; font-size: 16pt; line-height: 1.3; color: var(--ink-1); letter-spacing: -0.01em; }
.cover .language { font-family: var(--serif); font-size: 14pt; line-height: 1.5; color: var(--ink-1); }
.cover .note { font-family: var(--sans); font-size: 8.5pt; line-height: 1.5; color: var(--ink-3); max-width: 70mm; }
.cover .site { font-family: var(--sans); font-size: 8pt; color: var(--ink-3); letter-spacing: 0.02em; }
.notice { display: flex; flex-direction: column; justify-content: flex-end; gap: 4mm; direction: ltr; font-family: var(--sans); font-size: 8pt; line-height: 1.5; color: var(--ink-2); }
.notice b { font-weight: 600; color: var(--ink-1); }
.contents { break-after: page; page: contents; }
.contents h1 { direction: ltr; text-align: start; }
.contents h1 { font-family: var(--sans); font-weight: 600; font-size: 13pt; margin: 0 0 5mm; color: var(--ink-1); }
.contents ol { list-style: none; margin: 0; padding: 0; columns: 3; column-gap: 6mm; }
.contents li { display: flex; gap: 2mm; align-items: baseline; font-size: 7.6pt; line-height: ${s.contentsLine}; break-inside: avoid; }
.contents .n { font-family: var(--sans); font-variant-numeric: tabular-nums; color: var(--ink-3); min-width: 6mm; text-align: right; font-size: 7.5pt; }
.contents a { color: inherit; text-decoration: none; flex: 1; min-width: 0; }
.contents .pg { font-family: var(--sans); font-variant-numeric: tabular-nums; color: var(--ink-3); font-size: 7.5pt; }
section.sura { break-before: page; }
.sura .opening { break-inside: avoid; }
.sura header { break-after: avoid; margin-bottom: 4mm; padding-bottom: 2.5mm; border-bottom: 0.3pt solid var(--hairline); display: grid; grid-template-columns: 1fr auto; gap: 1mm 6mm; align-items: end; }
.sura header .kicker { font-family: var(--sans); font-size: 7.5pt; font-weight: 500; letter-spacing: 0.06em; text-transform: uppercase; color: var(--ink-3); grid-column: 1 / -1; }
.sura header h1 { font-family: var(--serif); font-weight: 600; font-size: 17pt; line-height: 1.25; margin: 0; color: var(--ink-1); }
.sura header .arabic-title { font-family: var(--arabic); font-size: 17pt; line-height: 1.3; color: var(--ink-2); direction: rtl; }
.sura header .translit { font-family: var(--sans); font-size: 8pt; color: var(--ink-3); grid-column: 1 / -1; }
.basmalah { text-align: center; color: var(--ink-2); margin: 0 0 3mm; font-style: italic; }
[dir="rtl"] .basmalah { font-style: normal; }
h2.subtitle { font-family: var(--sans); font-weight: 600; font-size: 8.5pt; line-height: 1.35; letter-spacing: 0.01em; color: var(--ink-1); text-align: center; margin: 3.5mm 0 1.6mm; break-after: avoid; }
p.verse { display: grid; grid-template-columns: 7mm 1fr; gap: 0 2mm; margin: 0 0 1.5mm; font-size: ${s.verseSize}; break-inside: avoid; }
p.verse .n { font-family: var(--sans); font-size: 7.5pt; font-weight: 500; line-height: inherit; color: var(--ink-3); font-variant-numeric: tabular-nums; text-align: right; padding-top: 0.1em; }
[dir="rtl"] p.verse .n { text-align: left; }
p.verse .t { }
p.verse .ar { font-family: var(--arabic); font-size: 14pt; line-height: 1.9; direction: rtl; text-align: right; color: var(--ink-1); margin-bottom: 1mm; display: block; }
sup.mark { font-family: var(--sans); font-size: 0.65em; line-height: 0; color: var(--ink-3); vertical-align: 0.5em; margin-inline-start: 0.1em; }
aside.note { font-size: 0.84em; line-height: ${s.noteLine}; color: var(--ink-2); margin: 0.3mm 0 2.5mm 9mm; padding-top: 1.2mm; border-top: 0.3pt solid var(--hairline-soft); break-before: avoid; }
[dir="rtl"] aside.note { margin: 0.3mm 9mm 2.5mm 0; }
aside.note .ref { font-family: var(--sans); font-size: 7pt; font-weight: 500; color: var(--ink-3); margin-inline-end: 1.2mm; font-variant-numeric: tabular-nums; }
aside.note p + p { margin-top: 1mm; }
`.replace(/\n\s*\n/g, "\n");
}

function page(language, q, translator, pages = new Map()) {
  const t = TRANSLATIONS[language];
  const title = `title_${language}`;
  const sections = q.chapters.map((c) => {
    const verses = q.verses.filter((v) => v.chapter_number === c.chapter_number);
    const [opening, ...rest] = verses;
    const body = [opening, ...rest]
      .map((v, at) => {
        const text = v[language] ?? "";
        if (v.verse_number === 0) return text ? `<p class="basmalah">${marked(text)}</p>` : "";
        const wrap = at === 0 && v.verse_number === 1;
        const subtitle = q.sub.get(v.verse_id);
        const note = q.note.get(v.verse_id);
        const notes = note
          ? `<aside class="note">${note
              .split(/\n\s*\n/)
              .map((n) => {
                const { ref, body } = noteParts(n);
                return `<p>${ref ? `<span class="ref">${esc(ref)}</span>` : ""}${marked(body)}</p>`;
              })
              .join("")}</aside>`
          : "";
        const verse = `${subtitle ? `<h2 class="subtitle">${marked(subtitle)}</h2>` : ""}<p class="verse" id="v${v.verse_id.replace(":", "-")}"><span class="n">${v.verse_number}</span><span class="t">${withArabic && v.arabic ? `<span class="ar">${esc(v.arabic)}</span>` : ""}${marked(text)}</span></p>`;
        return wrap ? `${verse}</div>${notes}` : `${verse}${notes}`;
      })
      .join("\n");
    // The header stays with what opens the sura: its basmalah, or its first verse where it has none.
    const opensWithBasmalah = opening?.verse_number === 0;
    return `<section class="sura" id="sura-${c.chapter_number}" style="page: sura-${c.chapter_number}"><div class="opening"><header><div class="kicker">Sura ${c.chapter_number} · ${c.verse_count} verses</div><h1>${esc(c[title] || c.title_english)}</h1><div class="arabic-title">${esc(c.title_arabic)}</div><div class="translit">${esc(c.title_transliterated)}</div></header>\n${opensWithBasmalah ? body.replace("</p>", "</p></div>") : body}</section>`;
  });
  const contents = q.chapters
    .map(
      (c) =>
        `<li><span class="n">${c.chapter_number}</span><a href="#sura-${c.chapter_number}">${esc(c[title] || c.title_english)}</a><span class="pg">${pages.get(c.chapter_number) ?? ""}</span></li>`,
    )
    .join("");
  const edition =
    language === "english"
      ? "Authorized English Version, translated from the original by Rashad Khalifa, Ph.D."
      : `Translated from the original into English by Rashad Khalifa, Ph.D.${
          translator
            ? MACHINE.has(translator)
              ? ` Translated into ${t.label} by machine (${translator}) from the English edition, and not yet reviewed by a translator.`
              : ` Translated into ${t.label} by ${translator}.`
            : ` The ${t.label} translation.`
        }`;
  const note = language === "english" ? "Authorized English Version" : `The ${t.label} translation`;
  return `<!doctype html>
<html lang="${t.lang}" dir="${t.dir}">
<head>
<meta charset="utf-8">
<title>Quran: The Final Testament (${t.label})</title>
<meta name="author" content="Rashad Khalifa, Ph.D.${translator ? `; ${translator}` : ""}">
<style>${css(language, q.chapters)}</style>
</head>
<body>
<section class="front cover">
  <div class="centered">
    <img src="${mark}" alt="">
    <div class="title">Quran: The Final Testament</div>
    <div class="language" lang="${t.lang}">${esc(t.native)}</div>
    <div class="note">${esc(note)}</div>
  </div>
  <div class="site">wikisubmission.org</div>
</section>
<section class="front notice">
  <p><b>Quran: The Final Testament.</b> ${esc(edition)}</p>
  <p>The text is reproduced as published, with its sura titles, subtitles and footnotes, and is kept and corrected at wikisubmission.org. The translation remains the work of its translator and is reproduced here without alteration; the typesetting is WikiSubmission's. See wikisubmission.org/legal/rights for the rights and credits of what we hold.</p>
  <p>WikiSubmission is a 501(c)(3) nonprofit. This file may be shared freely, whole and unchanged, and never sold.</p>
</section>
<section class="contents">
  <h1>Suras</h1>
  <ol>${contents}</ol>
</section>
${sections.join("\n")}
</body>
</html>`;
}

// ---- print, keep, and the SQL

/** The page each sura begins on, read from the outline the headings gave the first print. */
async function suraPages(pdf, count) {
  const dist = `${pathToFileURL(realpathSync(resolve(root, "apps/web/node_modules/pdfjs-dist"))).href}/build`;
  const reader = resolve(out, "sura-pages.html");
  writeFileSync(
    reader,
    `<!doctype html><meta charset="utf-8"><script type="module">
    import * as pdfjs from "${dist}/pdf.mjs";
    pdfjs.GlobalWorkerOptions.workerSrc = "${dist}/pdf.worker.mjs";
    window.suraPages = async (b64, count) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const doc = await pdfjs.getDocument({ data: bytes }).promise;
      const top = (await doc.getOutline()) ?? [];
      const suras = top.slice(-count);
      const pages = [];
      for (const item of suras) {
        const dest = typeof item.dest === "string" ? await doc.getDestination(item.dest) : item.dest;
        pages.push(dest ? (await doc.getPageIndex(dest[0])) + 1 : null);
      }
      return pages;
    };</script>`,
  );
  const tab = await browser.newPage();
  tab.on("pageerror", (e) => console.error(`sura-pages: ${e.message}`));
  tab.on("console", (m) => m.type() === "error" && console.error(`sura-pages: ${m.text()}`));
  await tab.goto(pathToFileURL(reader).href, { waitUntil: "load" });
  await tab.waitForFunction(() => typeof window.suraPages === "function");
  const pages = await tab.evaluate(
    (b64, count) => window.suraPages(b64, count),
    Buffer.from(pdf).toString("base64"),
    count,
  );
  await tab.close();
  return new Map(pages.map((p, i) => [i + 1, p]));
}

const lit = (v) => (v === null || v === undefined ? "null" : `'${String(v).replace(/'/g, "''")}'`);
// File access from files: the page reads its fonts and the mark from disk, and the page-number
// reader loads pdf.js the same way.
const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: true,
  args: ["--allow-file-access-from-files"],
});
const uploads = [];
const sql = [
  "-- The Quran as PDFs, one a language, on the Library's International shelf. Made by",
  `-- pnpm db quran:pdf on ${new Date().toISOString()}; the files go first with pnpm db library:upload,`,
  "-- then this with pnpm db prod:run.",
  "set local ws.actor = 'quran:pdf';",
  `insert into public.library_shelves (slug, title, description, sort, position, ai_enabled)
  select 'international', 'International', 'The Quran in each language the site holds, as a PDF to read, print and share.', 'position',
    coalesce((select max(position) + 1 from public.library_shelves where parent_id is null), 0), false
  where not exists (select 1 from public.library_shelves where slug = 'international');`,
];
const report = [];
try {
  for (const [i, language] of languages.entries()) {
    const t = TRANSLATIONS[language];
    const q = await readQuran(language);
    const slug = `quran-the-final-testament-${language}${withArabic ? "-with-arabic" : ""}`;
    const held = await heldEdition(slug);
    const translator =
      language === "english"
        ? ""
        : (translatorsGiven.get(language) ??
          (languages.length === 1 ? translatorsGiven.get(null) : undefined) ??
          held.translator);
    // What the edition is made from: the text, its titles, the credit, the label and the layout.
    const builtFrom = createHash("sha256")
      .update(
        JSON.stringify({
          LAYOUT,
          withArabic,
          label: t.label,
          native: t.native,
          translator,
          chapters: q.chapters,
          verses: q.verses,
          sub: [...q.sub],
          note: [...q.note],
        }),
      )
      .digest("hex");
    if (!force && builtFrom === held.builtFrom) {
      report.push({ language, translator, unchanged: true });
      console.log(`${t.label}: unchanged, kept as the Library holds it`);
      continue;
    }
    const when = new Date().toISOString().slice(0, 10);
    // Printed twice: the first pass tells where each sura landed, which the contents then show.
    const name = `quran-${language}${withArabic ? "-arabic" : ""}`;
    const print = async (html) => {
      writeFileSync(resolve(out, `${name}.html`), html);
      const tab = await browser.newPage();
      await tab.goto(pathToFileURL(resolve(out, `${name}.html`)).href, { waitUntil: "load" });
      await tab.evaluate(() => document.fonts.ready);
      const pdf = await tab.pdf({
        preferCSSPageSize: true,
        printBackground: true,
        tagged: true,
        outline: true,
      });
      await tab.close();
      return pdf;
    };
    const first = await print(page(language, q, translator));
    const pdf = await print(
      page(language, q, translator, await suraPages(first, q.chapters.length)),
    );
    const hash = createHash("sha256").update(pdf).digest("hex");
    const file = `${hash}.pdf`;
    writeFileSync(resolve(out, file), pdf);
    writeFileSync(resolve(out, `quran-${language}${withArabic ? "-arabic" : ""}.pdf`), pdf);
    uploads.push({ file, path: `retained/${file}`, hash, media_type: "application/pdf" });
    const workTitle = t.label;
    const description = `Quran: The Final Testament in ${t.label} (${t.native}), the whole translation with its sura titles, subtitles and footnotes, as a PDF to read, print and share.`;
    sql.push(
      `insert into public.library_works (shelf_id, slug, title, format, status, access, authority, source_id, source_key, publisher, published_on, description, meta, position, ai_allowed)
  values ((select id from public.library_shelves where slug = 'international'), ${lit(slug)}, ${lit(workTitle)}, 'document', 'published', 'public', 'primary', 'files', ${lit(`quran-pdf-${language}${withArabic ? "-arabic" : ""}`)}, 'WikiSubmission', ${lit(when)}, ${lit(description)}, ${lit(JSON.stringify({ language, native: t.native, lang: t.lang, dir: t.dir, arabic: withArabic, built_from: builtFrom }))}::jsonb, ${i}, false)
  on conflict (slug) do update set title = excluded.title, description = excluded.description, published_on = excluded.published_on, meta = excluded.meta, position = excluded.position;`,
      `delete from public.library_resources where work_id = (select id from public.library_works where slug = ${lit(slug)}) and kind = 'pdf' and storage_path is distinct from ${lit(`retained/${file}`)};`,
      `insert into public.library_resources (work_id, kind, label, storage_path, file_hash, media_type, size_bytes)
  values ((select id from public.library_works where slug = ${lit(slug)}), 'pdf', 'PDF', ${lit(`retained/${file}`)}, ${lit(hash)}, 'application/pdf', ${pdf.length})
  on conflict (work_id, storage_path) do nothing;`,
    );
    const seeded =
      language === "english"
        ? ""
        : (translatorsGiven.get(language) ??
          (languages.length === 1 ? translatorsGiven.get(null) : "") ??
          "");
    if (seeded)
      sql.push(
        `insert into public.library_authors (name, slug) values (${lit(seeded)}, ${lit(
          seeded
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, ""),
        )})
  on conflict (slug) do nothing;`,
        `insert into public.library_work_authors (work_id, author_id, position, role)
  select w.id, a.id, 0, 'translator' from public.library_works w, public.library_authors a
  where w.slug = ${lit(slug)} and a.slug = ${lit(
    seeded
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, ""),
  )}
  on conflict do nothing;`,
      );
    if (language === "english")
      sql.push(
        `insert into public.library_work_authors (work_id, author_id, position, role)
  select w.id, a.id, 0, 'translator' from public.library_works w, public.library_authors a
  where w.slug = ${lit(slug)} and a.slug = 'dr-rashad-khalifa'
  on conflict do nothing;`,
      );
    report.push({
      language,
      translator,
      file,
      bytes: pdf.length,
      verses: q.verses.length,
      subtitles: q.sub.size,
      footnotes: q.note.size,
    });
    console.log(
      `${t.label}${translator ? ` (${translator})` : ""}: ${(pdf.length / 1048576).toFixed(1)} MB, ${q.verses.length} verses, ${q.sub.size} subtitles, ${q.note.size} footnotes`,
    );
  }
} finally {
  await browser.close();
}
writeFileSync(resolve(out, "uploads.json"), JSON.stringify(uploads, null, 2));
writeFileSync(resolve(out, "quran-pdf.sql"), `${sql.join("\n")}\n`);
writeFileSync(resolve(out, "report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ out, files: uploads.length, sql: resolve(out, "quran-pdf.sql") }));
