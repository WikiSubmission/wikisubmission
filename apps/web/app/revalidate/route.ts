import { timingSafeEqual } from "node:crypto";
import { refreshCaches } from "../../lib/cache";

/** A comparison that takes the same time however early the two differ. */
const sameSecret = (given: string, expected: string) => {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

/**
 * Marks every cached content read stale at once (the Quran, the Library's shelves, transparency's
 * Drive listings, communities, notices), for `pnpm db prod:revalidate` after a content edit or a
 * migration, so the change shows within two requests rather than after the cache's window: the
 * next request is still served the kept copy while a fresh one is made. Guarded by a shared
 * secret; a missing secret disables it. Every answer is JSON, and only a refresh says
 * `"revalidated": true`.
 */
export async function POST(req: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret)
    return Response.json({ revalidated: false, error: "not configured" }, { status: 503 });
  if (!sameSecret(req.headers.get("authorization") ?? "", `Bearer ${secret}`))
    return Response.json({ revalidated: false, error: "forbidden" }, { status: 403 });
  refreshCaches();
  return Response.json({ revalidated: true });
}
