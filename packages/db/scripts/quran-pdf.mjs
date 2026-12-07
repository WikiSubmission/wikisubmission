// The Quran as a PDF in any language the site holds, from the database as it stands, for the
// Library's International shelf. It is set as a book by Typst (quran-book.typ, through the
// compiler's Node binding; nothing else is installed or downloaded): verses in two justified
// columns with their notes at the foot of the column, a running head that names the verses on
// the page, and the suras listed with the pages they open on. Open faces are embedded, one a
// script (Libertinus Serif, Noto Naskh Arabic, Noto Nastaliq Urdu, Noto Serif Bengali, Noto
// Serif Tamil), Amiri Quran for the Arabic as the reader sets it, and Inter for the notice.
//
//   pnpm db quran:pdf <language|all> [--prod] [--arabic] [--translator bengali=Name,...] [--force] [--tags] [--out <dir>]
//
// Languages are named with commas; two joined by a plus (english+turkish) stand side by side,
// verse by verse. --arabic sets the Arabic beside one language, or across the page above two.
//
// A translation's credit is the Library's: the translator credited on the language's work (the
// International shelf, role translator), which the dashboard edits and this reads; --translator
// seeds one, and the SQL links the name to the work. Reads with the anon key, since the text is
// public: the local stack unless --prod. An edition the Library already holds as it would be
// built now (the work's meta keeps a hash of the text, the credit and everything that sets the
// page) is skipped, so a publish touches only what changed; --force builds it anyway. The first
// eight characters of that hash are printed on the notice page as the edition.
//
// Writes into .written/quran/pdf: the PDF under its hash as library:upload expects
// (uploads.json), a copy under a readable name, and quran-pdf.sql, which adds or refreshes the
// International shelf, a work a language and its hosted PDF, for prod:run after the upload. Two
// languages side by side are built to read and are not published: the Library holds a work a
// language. Nothing here writes to a database.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { NodeCompiler } from "@myriaddreamin/typst-ts-node-compiler";
import { shapeBook, woffToSfnt } from "./quran-book.mjs";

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
// Tags for assistive readers about double a file, so an edition goes out without them unless asked.
const tags = flag("tags");
mkdirSync(out, { recursive: true });

/** Each edition as the languages whose columns it holds, in order. */
const editions = (
  !wanted || wanted === "all" ? Object.keys(TRANSLATIONS) : wanted.split(",").filter(Boolean)
).map((edition) => {
  const languages = edition.split("+");
  for (const l of languages)
    if (!Object.hasOwn(TRANSLATIONS, l)) throw new Error(`No translation named ${l}`);
  if (languages.length > 2)
    throw new Error(`${edition}: the page holds two translations side by side at most`);
  return languages;
});
const languages = [...new Set(editions.flat())];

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

const works = new Map();
/**
 * A work as the Library holds it, read as a reader may: the translator it credits (role
 * translator, in order) and the hash of what its edition was built from.
 */
function heldWork(slug) {
  if (!works.has(slug))
    works.set(
      slug,
      (async () => {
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
      })(),
    );
  return works.get(slug);
}
const slugOf = (language, arabic = false) =>
  `quran-the-final-testament-${language}${arabic ? "-with-arabic" : ""}`;
/** A language's credit: the one given here, else the one on its own work, with or without the Arabic. */
async function translatorOf(language) {
  if (language === "english") return "";
  const given =
    translatorsGiven.get(language) ??
    (languages.length === 1 ? translatorsGiven.get(null) : undefined);
  return given ?? (await heldWork(slugOf(language))).translator;
}

const columns = languages.join(",");
const [chapters, verses, subtitleRows, footnoteRows] = await Promise.all([
  rows(
    "quran_chapters",
    // The English title stands in where a language has none.
    [
      "chapter_number,title_arabic,title_transliterated",
      ...new Set(["english", ...languages].map((l) => `title_${l}`)),
    ].join(","),
    "chapter_number",
  ),
  rows(
    "quran_verses",
    `verse_id,chapter_number,verse_number,verse_index,${columns}${withArabic ? ",arabic" : ""}`,
    "verse_index",
  ),
  rows("quran_subtitles", `verse_id,${columns}`, "verse_id"),
  rows("quran_footnotes", `verse_id,${columns}`, "verse_id"),
]);
const subtitles = new Map(subtitleRows.map((s) => [s.verse_id, s]));
const footnotes = new Map(footnoteRows.map((f) => [f.verse_id, f]));

// ---- the typesetter and what it sets with

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const fontsource = (pkg, subset, weights) =>
  weights.map((w) =>
    woffToSfnt(
      readFileSync(
        resolve(here, `../node_modules/@fontsource/${pkg}/files/${pkg}-${subset}-${w}-normal.woff`),
      ),
    ),
  );
// Handed over from memory, so no font file is kept beside the ones the repository already holds.
const fonts = [
  readFileSync(resolve(root, "apps/web/app/fonts/AmiriQuran-Regular.ttf")),
  ...fontsource("noto-naskh-arabic", "arabic", [400, 700]),
  ...fontsource("noto-nastaliq-urdu", "arabic", [400, 700]),
  ...fontsource("noto-serif-bengali", "bengali", [400, 700]),
  ...fontsource("noto-serif-tamil", "tamil", [400, 700]),
  ...fontsource("inter", "latin", [400, 500, 600]),
];
const template = resolve(here, "quran-book.typ");
const typesetter = JSON.parse(
  readFileSync(
    resolve(here, "../node_modules/@myriaddreamin/typst-ts-node-compiler/package.json"),
    "utf8",
  ),
).version;
// Everything but the text that decides how a page comes out. It is part of an edition's hash, so
// a change to the template, a face or the typesetter builds every edition again on the next publish.
const setWith = sha(
  JSON.stringify({
    typesetter,
    tags,
    template: sha(readFileSync(template)),
    mark: sha(readFileSync(resolve(root, "packages/ui/assets/logo.png"))),
    fonts: fonts.map(sha),
  }),
);
// The workspace is the repository, so the template reads the mark where the site keeps it.
const compiler = NodeCompiler.create({ workspace: root, fontArgs: [{ fontBlobs: fonts }] });

// ---- set, keep, and the SQL

const lit = (v) => (v === null || v === undefined ? "null" : `'${String(v).replace(/'/g, "''")}'`);
const authorSlug = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const held = (map, language) => [...map.values()].filter((row) => row[language]).length;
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
for (const [i, edition] of editions.entries()) {
  const langs = [];
  for (const language of edition)
    langs.push({
      key: language,
      ...TRANSLATIONS[language],
      translator: await translatorOf(language),
    });
  const [language] = edition;
  const t = TRANSLATIONS[language];
  const published = edition.length === 1;
  const label = langs.map((l) => l.label).join(" and ") + (withArabic ? " with Arabic" : "");
  const translators = langs.map((l) => l.translator).filter(Boolean);
  const book = shapeBook({ langs, arabic: withArabic, chapters, verses, subtitles, footnotes });
  // What the edition is made from: the text, its titles, the credits and what sets the page.
  const builtFrom = sha(`${setWith}${JSON.stringify(book)}`);
  const slug = slugOf(language, withArabic);
  if (published && !force && builtFrom === (await heldWork(slug)).builtFrom) {
    report.push({ edition, translators, unchanged: true });
    console.log(`${label}: unchanged, kept as the Library holds it`);
    continue;
  }
  const set = compiler.compile({
    mainFilePath: template,
    inputs: { book: JSON.stringify({ ...book, edition: builtFrom.slice(0, 8) }) },
  });
  set.printDiagnostics();
  if (!set.result) throw new Error(`${label}: the book did not set`);
  const pages = set.result.numOfPages;
  const pdf = compiler.pdf(set.result, { pdfTags: tags });
  // A book's layout is remembered for the next compile; no two editions share one.
  compiler.evictCache(0);
  const hash = sha(pdf);
  const file = `${hash}.pdf`;
  const name = `quran-${edition.join("+")}${withArabic ? "-arabic" : ""}`;
  writeFileSync(resolve(out, `${name}.pdf`), pdf);
  const subtitleCount = edition.reduce((n, l) => n + held(subtitles, l), 0);
  const footnoteCount = edition.reduce((n, l) => n + held(footnotes, l), 0);
  report.push({
    edition,
    translators,
    file: published ? file : `${name}.pdf`,
    bytes: pdf.length,
    pages,
    verses: verses.length,
    subtitles: subtitleCount,
    footnotes: footnoteCount,
  });
  console.log(
    `${label}${translators.length ? ` (${translators.join("; ")})` : ""}: ${pages} pages, ${(pdf.length / 1048576).toFixed(1)} MB, ${verses.length} verses, ${subtitleCount} subtitles, ${footnoteCount} footnotes`,
  );
  if (!published) continue;

  writeFileSync(resolve(out, file), pdf);
  uploads.push({ file, path: `retained/${file}`, hash, media_type: "application/pdf" });
  const when = new Date().toISOString().slice(0, 10);
  const description = `Quran: The Final Testament in ${t.label} (${t.native}), the whole translation with its sura titles, subtitles and footnotes, as a PDF to read, print and share.`;
  sql.push(
    `insert into public.library_works (shelf_id, slug, title, format, status, access, authority, source_id, source_key, publisher, published_on, description, meta, position, ai_allowed)
  values ((select id from public.library_shelves where slug = 'international'), ${lit(slug)}, ${lit(t.label)}, 'document', 'published', 'public', 'primary', 'files', ${lit(`quran-pdf-${language}${withArabic ? "-arabic" : ""}`)}, 'WikiSubmission', ${lit(when)}, ${lit(description)}, ${lit(JSON.stringify({ language, native: t.native, lang: t.lang, dir: t.dir, arabic: withArabic, built_from: builtFrom }))}::jsonb, ${i}, false)
  on conflict (slug) do update set title = excluded.title, description = excluded.description, published_on = excluded.published_on, meta = excluded.meta, position = excluded.position;`,
    `delete from public.library_resources where work_id = (select id from public.library_works where slug = ${lit(slug)}) and kind = 'pdf' and storage_path is distinct from ${lit(`retained/${file}`)};`,
    `insert into public.library_resources (work_id, kind, label, storage_path, file_hash, media_type, size_bytes)
  values ((select id from public.library_works where slug = ${lit(slug)}), 'pdf', 'PDF', ${lit(`retained/${file}`)}, ${lit(hash)}, 'application/pdf', ${pdf.length})
  on conflict (work_id, storage_path) do nothing;`,
  );
  // A name given here is linked to the work; one the Library already holds needs no row. A
  // machine is credited as any translator is, and the notice says what it is.
  const seeded =
    language === "english"
      ? "dr-rashad-khalifa"
      : authorSlug(
          translatorsGiven.get(language) ??
            (languages.length === 1 ? translatorsGiven.get(null) : undefined) ??
            "",
        );
  if (seeded && language !== "english")
    sql.push(
      `insert into public.library_authors (name, slug) values (${lit(langs[0].translator)}, ${lit(seeded)})
  on conflict (slug) do nothing;`,
    );
  if (seeded)
    sql.push(
      `insert into public.library_work_authors (work_id, author_id, position, role)
  select w.id, a.id, 0, 'translator' from public.library_works w, public.library_authors a
  where w.slug = ${lit(slug)} and a.slug = ${lit(seeded)}
  on conflict do nothing;`,
    );
}
writeFileSync(resolve(out, "uploads.json"), JSON.stringify(uploads, null, 2));
writeFileSync(resolve(out, "quran-pdf.sql"), `${sql.join("\n")}\n`);
writeFileSync(resolve(out, "report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ out, files: uploads.length, sql: resolve(out, "quran-pdf.sql") }));
