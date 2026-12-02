import { CHAPTER_COUNT } from "@ws/quran";
import { site } from "@ws/site";
import type { MetadataRoute } from "next";
import { getAppendices } from "../../lib/quran";
import { getTopicsOrNone } from "../../lib/quran/topics";
import {
  appendicesHref,
  appendixHref,
  chaptersHref,
  dailyHref,
  indexHref,
  introductionHref,
  plainState,
  suraHref,
  topicHref,
  topicsHref,
} from "../../lib/reader/href";

/**
 * The Quran's pages, served at /quran/sitemap.xml: the front page, the chapters, the
 * introduction, the Daily reading, every sura, every appendix, and the Library's
 * topics. They carry no date: their text is edited in production, so no date the build knows says
 * when it last changed. The appendices come from the database, so a build that cannot read them
 * fails rather than publishing a map it guessed, as /llms.txt does; a failed refresh later keeps
 * the last good copy. The paths come from the reader's own builders, so a moved route moves its
 * entries too.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = [
    indexHref(plainState),
    chaptersHref(plainState),
    introductionHref(plainState),
    appendicesHref(plainState),
    dailyHref(plainState),
  ];
  for (let n = 1; n <= CHAPTER_COUNT; n++) pages.push(suraHref(plainState, n));
  for (const a of await getAppendices()) pages.push(appendixHref(plainState, a.number));
  pages.push(topicsHref(plainState));
  for (const t of await getTopicsOrNone()) pages.push(topicHref(plainState, t.slug));
  return pages.map((path) => ({ url: `${site.url}${path}` }));
}
