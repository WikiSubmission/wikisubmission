import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";
import { BASE, readerStateFrom } from "../../lib/reader/href";
import { quranQuery, type RawQuery } from "../../lib/reader/params";
import { QuranFrame } from "./_shell/frame";

const meta: PageMeta = {
  kind: "page",
  title: "Quran",
  description:
    "The Quran, the Final Testament, in the English translation by Dr. Rashad Khalifa, with search and SubmissionAI for questions on any verse.",
  path: BASE,
  image: { kind: "page", p: "quran" },
  breadcrumbs: [["Quran", BASE]],
};

export const metadata = pageMeta(meta);

/**
 * The front page's route. The page itself is the base the layout draws; this route only tells the
 * frame that nothing is open, so the sheet stays down and the dock offers search.
 */
export default async function QuranIndex({ searchParams }: { searchParams: Promise<RawQuery> }) {
  const state = readerStateFrom(quranQuery(await searchParams));
  return (
    <QuranFrame state={state} place={{ kind: "index" }}>
      <JsonLd page={meta} />
    </QuranFrame>
  );
}
