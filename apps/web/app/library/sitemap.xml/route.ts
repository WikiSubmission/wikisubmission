import { publicLibrary } from "../../../lib/library";
import { urlSet } from "../../../lib/meta/sitemaps";

/**
 * The Library's pages: the index, each section and series that holds a published public work, and
 * each such work. Read as anon a thousand rows at a time, the most one read returns.
 */
export const dynamic = "force-dynamic";

const PAGE = 1000;

type Entry = {
  slug: string;
  shelf_slug: string;
  section_slug: string;
  shelf_id: string;
  section_id: string;
};

async function works(): Promise<Entry[]> {
  const db = publicLibrary();
  const all: Entry[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("library_catalog")
      .select("slug, shelf_slug, section_slug, shelf_id, section_id")
      .eq("status", "published")
      .eq("access", "public")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    for (const r of data ?? [])
      if (r.slug && r.shelf_slug && r.section_slug && r.shelf_id && r.section_id)
        all.push(r as Entry);
    if ((data?.length ?? 0) < PAGE) return all;
  }
}

export async function GET() {
  const list = await works().catch(() => []);
  return urlSet([
    "/library",
    ...new Set(list.map((w) => `/library/${w.section_slug}`)),
    ...new Set(
      list.flatMap((w) =>
        w.shelf_id === w.section_id ? [] : [`/library/${w.section_slug}/${w.shelf_slug}`],
      ),
    ),
    ...list.map((w) => `/library/work/${w.slug}`),
  ]);
}
