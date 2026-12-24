import { type Edition, editionKey, TRANSLATIONS, type Translation } from "@ws/quran";
import { type BookLanguage, type BookRow, FACES, sha256, shapeBook } from "@ws/quran/book";
import { browserAuth } from "../../../../../../lib/auth/client";
import { readAll } from "../../../../../../lib/read-all";
import type { Setting, Typeset } from "./typeset.worker";

/** What is being done, as its row says it. */
export type BuildStep = "Reading the text" | "Setting the pages" | "Keeping the file";

/** An address on the site, which the worker, whose own address may be a blob's, can ask for. */
const at = (url: URL) => new URL(url.href, window.location.href).href;
/** The faces by the names `FACES` gives them: a bundler follows only an address written out. */
const WOFF: Record<string, URL> = {
  "noto-naskh-arabic-arabic-400": new URL(
    "@fontsource/noto-naskh-arabic/files/noto-naskh-arabic-arabic-400-normal.woff",
    import.meta.url,
  ),
  "noto-naskh-arabic-arabic-700": new URL(
    "@fontsource/noto-naskh-arabic/files/noto-naskh-arabic-arabic-700-normal.woff",
    import.meta.url,
  ),
  "noto-nastaliq-urdu-arabic-400": new URL(
    "@fontsource/noto-nastaliq-urdu/files/noto-nastaliq-urdu-arabic-400-normal.woff",
    import.meta.url,
  ),
  "noto-nastaliq-urdu-arabic-700": new URL(
    "@fontsource/noto-nastaliq-urdu/files/noto-nastaliq-urdu-arabic-700-normal.woff",
    import.meta.url,
  ),
  "noto-serif-bengali-bengali-400": new URL(
    "@fontsource/noto-serif-bengali/files/noto-serif-bengali-bengali-400-normal.woff",
    import.meta.url,
  ),
  "noto-serif-bengali-bengali-700": new URL(
    "@fontsource/noto-serif-bengali/files/noto-serif-bengali-bengali-700-normal.woff",
    import.meta.url,
  ),
  "noto-serif-tamil-tamil-400": new URL(
    "@fontsource/noto-serif-tamil/files/noto-serif-tamil-tamil-400-normal.woff",
    import.meta.url,
  ),
  "noto-serif-tamil-tamil-700": new URL(
    "@fontsource/noto-serif-tamil/files/noto-serif-tamil-tamil-700-normal.woff",
    import.meta.url,
  ),
  "inter-latin-400": new URL(
    "@fontsource/inter/files/inter-latin-400-normal.woff",
    import.meta.url,
  ),
  "inter-latin-500": new URL(
    "@fontsource/inter/files/inter-latin-500-normal.woff",
    import.meta.url,
  ),
  "inter-latin-600": new URL(
    "@fontsource/inter/files/inter-latin-600-normal.woff",
    import.meta.url,
  ),
};
const woff = (name: string) => {
  const url = WOFF[name];
  if (!url) throw new Error(`No face named ${name}`);
  return at(url);
};

/** Everything a book is set with beside its text. The version is the one both typesetters share. */
const setWith = (): Omit<Setting, "book" | "kept"> => ({
  typesetter: "0.7.0",
  compiler: at(new URL("@myriaddreamin/typst-ts-web-compiler/wasm", import.meta.url)),
  template: at(new URL("@ws/quran/book.typ", import.meta.url)),
  mark: at(new URL("@ws/ui/assets/logo.png", import.meta.url)),
  faces: [
    at(new URL("../../../../../fonts/AmiriQuran-Regular.ttf", import.meta.url)),
    ...FACES.flatMap(([face, subset, weights]) =>
      weights.map((w) => woff(`${face}-${subset}-${w}`)),
    ),
  ],
  carried: [
    at(new URL("@ws/quran/fonts/LibertinusSerif-Regular.otf", import.meta.url)),
    at(new URL("@ws/quran/fonts/LibertinusSerif-Bold.otf", import.meta.url)),
    at(new URL("@ws/quran/fonts/LibertinusSerif-Italic.otf", import.meta.url)),
    at(new URL("@ws/quran/fonts/LibertinusSerif-BoldItalic.otf", import.meta.url)),
    at(new URL("@ws/quran/fonts/DejaVuSansMono.ttf", import.meta.url)),
  ],
});

/** Whoever the language's work credits as its translator, in the order the Library has them. */
async function translatorOf(language: Translation) {
  if (language === "english") return "";
  const { data, error } = await browserAuth()
    .from("library_works")
    .select("library_work_authors(role, position, library_authors(name))")
    .eq("slug", `quran-the-final-testament-${language}`)
    .maybeSingle();
  // An edition made without it would go out uncredited.
  if (error) throw error;
  return (data?.library_work_authors ?? [])
    .filter((c) => c.role === "translator")
    .sort((a, b) => a.position - b.position)
    .map((c) => c.library_authors?.name)
    .filter(Boolean)
    .join(", ");
}

/** The edition's text as it stands, shaped as `pnpm db quran:pdf` shapes it. */
async function textOf({ language, beside, arabic }: Edition) {
  const db = browserAuth();
  const languages = beside ? [language, beside] : [language];
  const columns = languages.join(",");
  const titles = [...new Set(["english", ...languages])].map((l) => `title_${l}`).join(",");
  const rows = (
    table: "quran_chapters" | "quran_verses" | "quran_subtitles" | "quran_footnotes",
    select: string,
    order: string,
  ) =>
    readAll<BookRow>(
      (from, to) =>
        db
          .from(table)
          .select(select as "*")
          .order(order as "updated_at")
          .range(from, to) as unknown as PromiseLike<{ data: BookRow[] | null; error: unknown }>,
    );
  const [langs, chapters, verses, subtitles, footnotes] = await Promise.all([
    Promise.all(
      languages.map(
        async (key): Promise<BookLanguage> => ({
          key,
          ...TRANSLATIONS[key],
          translator: await translatorOf(key),
        }),
      ),
    ),
    rows(
      "quran_chapters",
      `chapter_number,title_arabic,title_transliterated,${titles}`,
      "chapter_number",
    ),
    rows(
      "quran_verses",
      `verse_id,chapter_number,verse_number,verse_index,${columns}${arabic ? ",arabic" : ""}`,
      "verse_index",
    ),
    rows("quran_subtitles", `verse_id,${columns}`, "verse_id"),
    rows("quran_footnotes", `verse_id,${columns}`, "verse_id"),
  ]);
  const byVerse = (list: BookRow[]) => new Map(list.map((r) => [String(r.verse_id), r]));
  return shapeBook({
    langs,
    arabic,
    chapters,
    verses,
    subtitles: byVerse(subtitles),
    footnotes: byVerse(footnotes),
  });
}

function typeset(setting: Setting, onStep: (step: BuildStep) => void) {
  return new Promise<Extract<Typeset, { from: string }>>((resolve, reject) => {
    const worker = new Worker(new URL("./typeset.worker.ts", import.meta.url), { type: "module" });
    const end = (then: () => void) => {
      worker.terminate();
      then();
    };
    worker.onerror = (e) => end(() => reject(new Error(e.message)));
    worker.onmessage = ({ data }: MessageEvent<Typeset>) => {
      if ("step" in data) onStep("Setting the pages");
      else if ("failed" in data) end(() => reject(new Error(data.failed)));
      else end(() => resolve(data));
    };
    worker.postMessage(setting);
  });
}

export interface Built {
  from: string;
  hash: string;
  size: number;
}

/**
 * An edition built from the text as it stands and kept in the Library's files, ready to be
 * published; "unchanged" where the kept one was built from the same things.
 */
export async function buildEdition(
  edition: Edition,
  kept: string | null,
  onStep: (step: BuildStep) => void,
): Promise<Built | "unchanged"> {
  onStep("Reading the text");
  const book = await textOf(edition);
  const { from, pdf } = await typeset({ ...setWith(), book, kept }, onStep);
  if (!pdf) return "unchanged";
  onStep("Keeping the file");
  const hash = await sha256(pdf);
  const { error } = await browserAuth()
    .storage.from("library")
    .upload(`retained/${hash}.pdf`, new Blob([pdf], { type: "application/pdf" }), {
      contentType: "application/pdf",
      upsert: false,
    });
  // One kept already is the same file, by its hash.
  if (error && !/exists|duplicate/i.test(error.message)) throw error;
  return { from, hash, size: pdf.length };
}

/** Why a build stopped, as a person reads it. */
export const whyNot = (edition: Edition, error: unknown) => {
  console.error(`edition ${editionKey(edition)}`, error);
  return /memory|unreachable|RangeError/i.test(String(error))
    ? "This browser ran out of memory. Close other tabs, or build it on a computer with more."
    : "The edition was not built. Try again.";
};
