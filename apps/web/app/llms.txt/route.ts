import { CHAPTER_COUNT } from "@ws/quran";
import { isLive, site, siteGroups } from "@ws/site";
import { DOCUMENTS } from "../../content/quran";
import { getAppendices } from "../../lib/quran";
import {
  appendixHref,
  BASE,
  chaptersHref,
  introductionHref,
  plainState,
} from "../../lib/reader/href";

/**
 * A plain map of the site for language models (llmstxt.org): what WikiSubmission is, the live
 * sections from the site map, and the Quran's documents. Built with the site, and the appendices
 * come from the database, so a build that cannot read them fails rather than publishing the map
 * without them; a failed refresh later keeps the last good copy.
 */
export const dynamic = "force-static";

export async function GET() {
  const at = (path: string) => (path.startsWith("/") ? `${site.url}${path}` : path);
  const appendices = await getAppendices();
  const groups = siteGroups
    .map((g) => ({ ...g, links: g.links.filter(isLive) }))
    .filter((g) => g.links.length);
  const lines = [
    `# ${site.name}`,
    "",
    `> ${site.summary}`,
    "",
    site.mission,
    "",
    ...groups.flatMap((g) => [
      `## ${g.label}`,
      "",
      ...g.links.map(
        (l) => `- [${l.label}](${at(l.href)})${l.description ? `: ${l.description}` : ""}`,
      ),
      "",
    ]),
    `## ${DOCUMENTS.book}`,
    "",
    `- [Chapters](${at(chaptersHref(plainState))}): all ${CHAPTER_COUNT} suras, each at ${BASE}/{number}.`,
    `- [${DOCUMENTS.introduction}](${at(introductionHref(plainState))})`,
    ...appendices.map(
      (a) => `- [Appendix ${a.number}: ${a.title}](${at(appendixHref(plainState, a.number))})`,
    ),
    "",
    // The code is named only once the repository is public.
    ...(site.repositoryPublic
      ? ["## Source", "", `- [GitHub](${site.repository}): the code, under the AGPL.`, ""]
      : []),
  ];
  return new Response(lines.join("\n"), {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
