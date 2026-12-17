import { site } from "@ws/site";
import type { MetadataRoute } from "next";
import { getTopicsOrNone } from "../../lib/quran/topics";
import { plainState, topicHref, topicsHref } from "../../lib/reader/href";

/** The topics' pages, served at /topics/sitemap.xml: the directory, then each topic. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const topics = await getTopicsOrNone();
  return [topicsHref(plainState), ...topics.map((t) => topicHref(plainState, t.slug))].map(
    (path) => ({ url: `${site.url}${path}` }),
  );
}
