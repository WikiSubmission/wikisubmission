import { getChatOpenings } from "../../../lib/quran";

export const dynamic = "force-dynamic";

/**
 * The chat's openings for a sheet raised outside the reader, which has no layout of its own to
 * read them: the daily run's questions, else the standing set. Shared caches keep them a few
 * minutes; a new run shows within that.
 */
export async function GET(): Promise<Response> {
  return Response.json(
    { openings: await getChatOpenings() },
    { headers: { "Cache-Control": "public, max-age=0, s-maxage=300" } },
  );
}
