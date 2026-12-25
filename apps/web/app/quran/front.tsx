import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";
import { BASE, readerStateFrom } from "../../lib/reader/href";
import type { QuranQuery } from "../../lib/reader/params";
import { QuranFrame } from "./_shell/frame";

const meta: PageMeta = {
  kind: "page",
  title: "Quran",
  shareTitle: "Quran: The Final Testament",
  description:
    "The Quran, the Final Testament, in the English translation by Dr. Rashad Khalifa, with search and SubmissionAI for questions on any verse.",
  path: BASE,
  image: { kind: "page", p: "quran" },
  breadcrumbs: [["Quran", BASE]],
};

export const frontMetadata = pageMeta(meta);

/**
 * The front page's route, at its bare address, its kept forms (`~/[key]`) and its live one
 * (`~live`). The page itself is the base the layout draws; this route only tells the frame that
 * nothing is open, so the sheet stays down and the dock offers search.
 */
export function Front({ query }: { query: QuranQuery }) {
  return (
    <QuranFrame state={readerStateFrom(query)} place={{ kind: "index" }}>
      <JsonLd page={meta} />
    </QuranFrame>
  );
}
