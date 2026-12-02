import { blocksText, quoteVerse, TRANSLATIONS, type Translation } from "@ws/quran";
import { describe } from "@ws/site/meta";
import { DOCUMENTS } from "../../content/quran";
import { getAppendices, getDocument, getReading } from "../quran";
import { appendixHref, BASE, introductionHref, plainState, suraHref } from "../reader/href";
import type { QuranQuery } from "../reader/params";
import { DESCRIPTION, type PageMeta, TITLE_MAX } from "./page-meta.ts";

/*
 * What the Quran's pages say about themselves. Each builder returns the `PageMeta` a route hands
 * to `pageMeta` for its head and to `JsonLd` for its structured data, so the two never disagree.
 */

const QURAN: readonly [string, string] = ["Quran", BASE];

/** A description from the text alone when that is long enough, else with the lead before it. */
const lead = (before: string, text: string) => {
  const own = describe(text, 155);
  return own.length >= DESCRIPTION.min ? own : describe(`${before} ${text}`, 155);
};

/**
 * Verses as a description, each after its key: "[1:1] In the name of GOD, ...". The title names
 * the sura or the verse, so the description is the text alone, in any language. Enough verses
 * are taken to fill it, so a short verse runs on into the ones after it.
 */
const keyed = (verses: Array<{ key: string; plain: string }>) => {
  let text = "";
  for (const v of verses) {
    if (text.length > 160) break;
    text += `${text ? " " : ""}${quoteVerse(v.key, v.plain)}`;
  }
  return text;
};

/** A verse and the ones after it, or, at a sura's end, the ones before it too. */
const keyedFrom = (verses: Array<{ key: string; verse: number; plain: string }>, at: number) => {
  let from = at;
  let text = keyed(verses.filter((v) => v.verse >= from));
  while (text.length < DESCRIPTION.min && from > 1) {
    from--;
    text = keyed(verses.filter((v) => v.verse >= from));
  }
  return text;
};

/** A title that fits a search result's line as it stands, or undefined. */
const fits = (title: string) => (title.length <= TITLE_MAX ? title : undefined);

const langOf = (t: Translation) => (t === "english" ? {} : { lang: TRANSLATIONS[t].lang });

/**
 * A sura, or a verse or a root raised over it. The canonical address is always the sura's: a
 * verse's sheet and its landing mark (`?open=verse:2:255`, `?verse=255`) are places on that
 * page, so they change the title, the description and the card, never the canonical.
 */
export async function suraMeta(n: number, query: QuranQuery): Promise<PageMeta | null> {
  const t = query.t ?? "english";
  const reading = await getReading(n, t);
  if (!reading) return null;
  const { chapter } = reading;
  const path = suraHref(plainState, n);
  const trail = [QURAN, [`Sura ${n}`, path]] as const;
  const base = { path, breadcrumbs: trail, ...langOf(t) };

  const top = query.open?.at(-1);
  const verse = top?.kind === "verse" && top.chapter === n ? top.verse : query.verse;
  const found = verse ? reading.verses.find((v) => v.verse === verse) : undefined;
  if (found) {
    const key = `${n}:${found.verse}`;
    return {
      ...base,
      kind: "scripture-verse",
      title: `Verse ${key}`,
      description: describe(keyedFrom(reading.verses, found.verse), 155),
      image: { kind: "verse", c: n, v: found.verse, ...(t === "english" ? {} : { t }) },
      imageAlt: `Verse ${key}: ${describe(found.plain, 120)}`,
    };
  }

  if (top?.kind === "root") {
    const root = top.root;
    return {
      ...base,
      kind: "page",
      title: `The root ${root}`,
      description: `Every word in the Quran built on the Arabic root ${root}, verse by verse, with what each form means.`,
    };
  }

  const opening = keyed(reading.verses.filter((v) => v.verse > 0));
  const named = `${chapter.title} (${chapter.transliterated})`;
  return {
    ...base,
    kind: "scripture-chapter",
    title: `Sura ${n}: ${named}`,
    description: describe(opening, 155),
    image: { kind: "chapter", n, ...(t === "english" ? {} : { t }) },
    imageAlt: `Sura ${n}, ${named}`,
  };
}

/** An appendix, described by its opening. */
export async function appendixMeta(n: number): Promise<PageMeta | null> {
  const appendix = (await getAppendices()).find((a) => a.number === n);
  if (!appendix) return null;
  const path = appendixHref(plainState, n);
  return {
    kind: "document",
    // The number goes when the name alone fills a result's line.
    title: fits(`Appendix ${n}: ${appendix.title}`) ?? appendix.title,
    description: lead(`Appendix ${n} of ${DOCUMENTS.book}.`, appendix.preview || appendix.title),
    path,
    image: { kind: "document", appendix: n },
    breadcrumbs: [QURAN, [`Appendix ${n}`, path]],
  };
}

/** The introduction, described by its first paragraphs. */
export async function introductionMeta(): Promise<PageMeta | null> {
  const document = await getDocument("introduction");
  if (!document) return null;
  const path = introductionHref(plainState);
  const opening = blocksText(document.blocks.filter((b) => b.kind === "paragraph").slice(0, 3));
  return {
    kind: "document",
    title: "Introduction",
    description: lead(`The introduction to ${DOCUMENTS.book}.`, opening),
    path,
    image: { kind: "document", appendix: null },
    breadcrumbs: [QURAN, ["Introduction", path]],
  };
}
