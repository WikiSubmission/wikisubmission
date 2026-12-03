import { NextResponse } from "next/server";
import { addDays, isDay, latestDay, utcDay } from "../../../lib/daily/days";
import { dayVerseOn, getChapters, getVerses } from "../../../lib/quran";

/** How long a day's card may be kept: as long as the suggestions it is read from. */
const DAY_CARD_KEPT = 5 * 60;

/**
 * Verses for the Quran front's day card (`day-verse.tsx`), in the default translation.
 *
 * `?chapter=16&verse=60`, for a reader who draws another verse in the card's place, answers the
 * verse's text and its sura's name. The words are the book's and never change, so a browser or
 * the edge may keep the answer a day. A key that names no verse is 404.
 *
 * `?day=YYYY-MM-DD` answers the card for that day's verse, caption and all, for a reader whose
 * calendar is on another day than the one the page was rendered on. Only a day some calendar is
 * on now (yesterday to tomorrow in UTC) is read, so the days kept stay few; any other is 404.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const day = url.searchParams.get("day");
  if (day !== null) {
    const now = utcDay();
    if (!isDay(day) || day < addDays(now, -1) || day > latestDay()) {
      return NextResponse.json({ error: "no such day" }, { status: 404 });
    }
    const card = await dayVerseOn(day);
    if (!card)
      return NextResponse.json({ error: "the day's verse is unavailable" }, { status: 503 });
    return NextResponse.json(card, {
      headers: { "cache-control": `public, max-age=${DAY_CARD_KEPT}, s-maxage=${DAY_CARD_KEPT}` },
    });
  }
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
