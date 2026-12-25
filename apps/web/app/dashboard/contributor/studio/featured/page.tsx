import { pageMeta } from "../../../../../lib/meta/page-meta";
import { FEATURED } from "../../../../../lib/studio";
import { requireTool } from "../../../_frame/access";
import { featuredPage, filtersOf } from "../links";
import { studioFeaturable, studioFeatured } from "../reads";
import { FeaturedPage } from "./featured";

export const metadata = pageMeta({
  kind: "page",
  title: FEATURED,
  description:
    "What leads the front of Studio: the files and collections featured there, in order.",
  path: featuredPage(),
  index: false,
});

export default async function StudioFeaturedPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { q } = filtersOf(await searchParams);
  await requireTool("studio", featuredPage(q));
  const featured = await studioFeatured();
  return <FeaturedPage featured={featured} more={await studioFeaturable(q, featured)} q={q} />;
}
