import { permanentRedirect, redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { oldVerseAddress } from "../../../../lib/old-site/quran-query";

/**
 * The old reader's verse as two segments (`/quran/2/255`), kept apart in `lib/old-site/`. A route
 * handler rather than a line in the redirect table, which cannot ask whether the sura has the
 * verse, and rather than a page, whose redirect would come after the sura's loading state had
 * already answered 200. The rest of the query is carried over, as the table's redirects do.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ chapter: string; verse: string }> },
) {
  const { chapter, verse } = await params;
  const to = oldVerseAddress(chapter, verse);
  // No sura and verse in it: the first segment's own address answers, with the reader's search
  // or its not-found page, where a handler's 404 would be a bare one.
  if (!to) redirect(`/quran/${encodeURIComponent(chapter)}`);
  const url = new URL(to, request.nextUrl.origin);
  const own = new Set(url.searchParams.keys());
  for (const [k, v] of request.nextUrl.searchParams) if (!own.has(k)) url.searchParams.append(k, v);
  permanentRedirect(`${url.pathname}${url.search}`);
}
