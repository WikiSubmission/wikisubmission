import { isTranslation, TRANSLATIONS } from "@ws/quran";
import { NextResponse } from "next/server";
import { getChapters, getVerses } from "../../../lib/quran";

/**
 * A sura's verses as the recitation's player shows them (`recitation-sheet.tsx`):
 * `?chapter=2&t=english` answers the sura's name and each verse's text in the reader's
 * translation, with `arabic=1` each verse's Arabic beside it, and with `also=persian` each verse in
 * a second translation, the one a reciter recites in. The player asks with the Quran's content
 * version (`v`, which this ignores), so a browser or the edge may keep the answer a day and a
 * correction is a new address. A number that names no sura is 404.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const chapter = Number(url.searchParams.get("chapter"));
  const t = url.searchParams.get("t") ?? "";
  const arabic = url.searchParams.get("arabic") === "1";
  const a = url.searchParams.get("also") ?? "";
  const chapters = await getChapters();
  const sura = Number.isInteger(chapter) ? chapters.find((c) => c.number === chapter) : undefined;
  if (!sura) return NextResponse.json({ error: "no such sura" }, { status: 404 });
  const translation = isTranslation(t) ? t : undefined;
  const also = isTranslation(a) && a !== translation ? a : undefined;
  const [verses, second] = await Promise.all([
    getVerses(chapter, 1, sura.verses, translation),
    also ? getVerses(chapter, 1, sura.verses, also) : Promise.resolve([]),
  ]);
  const secondText = new Map(second.map((v) => [v.verse, v.plain]));
  return NextResponse.json(
    {
      chapter,
      title: sura.title,
      dir: translation ? TRANSLATIONS[translation].dir : "ltr",
      // The translation's language, so a screen reader reads each line in it, not the page's.
      lang: TRANSLATIONS[translation ?? "english"].lang,
      ...(also ? { alsoDir: TRANSLATIONS[also].dir, alsoLang: TRANSLATIONS[also].lang } : {}),
      verses: verses.map((v) => ({
        verse: v.verse,
        text: v.plain,
        ...(arabic ? { arabic: v.arabic } : {}),
        ...(also ? { also: secondText.get(v.verse) ?? "" } : {}),
      })),
    },
    { headers: { "cache-control": "public, max-age=86400, s-maxage=86400" } },
  );
}
