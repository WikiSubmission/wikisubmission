import { NextResponse } from "next/server";
import { getChapters, getVerses } from "../../../lib/quran";

/**
 * One verse's words in the default translation, for the Quran front's day card when a reader
 * draws another verse in its place (`day-verse.tsx`): `?chapter=16&verse=60` answers the verse's
 * text and its sura's name. The words are the book's and never change, so a browser or the edge
 * may keep the answer a day. A key that names no verse is 404.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const chapter = Number(url.searchParams.get("chapter"));
  const verse = Number(url.searchParams.get("verse"));
  if (!Number.isInteger(chapter) || !Number.isInteger(verse) || chapter < 1 || verse < 1) {
    return NextResponse.json({ error: "no such verse" }, { status: 404 });
  }
  const [chapters, verses] = await Promise.all([getChapters(), getVerses(chapter, verse, verse)]);
  const sura = chapters.find((c) => c.number === chapter);
  const found = verses[0];
  if (!sura || !found || verse > sura.verses) {
    return NextResponse.json({ error: "no such verse" }, { status: 404 });
  }
  return NextResponse.json(
    { chapter, verse, text: found.plain, title: sura.title },
    { headers: { "cache-control": "public, max-age=86400, s-maxage=86400" } },
  );
}
