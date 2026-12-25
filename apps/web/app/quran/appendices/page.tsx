import { APPENDIX_COUNT } from "@ws/quran";
import { Lede, Shell, Text, VStack } from "@ws/ui";
import { JsonLd } from "../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../lib/meta/page-meta";
import { getAppendices } from "../../../lib/quran";
import {
  appendicesHref,
  appendixHref,
  BASE,
  DOCUMENTS,
  introductionHref,
  plainState,
  readerStateFrom,
} from "../../../lib/reader/href";
import { quranQuery, type RawQuery } from "../../../lib/reader/params";
import { QuranFrame } from "../_shell/frame";
import { AppendixGrid } from "./appendix-grid";

const meta: PageMeta = {
  kind: "page",
  title: DOCUMENTS.appendices,
  shareTitle: "The appendices of the Quran",
  description: `The introduction and the ${APPENDIX_COUNT} appendices of ${DOCUMENTS.book}, each by name, from the proof of the mathematical code to the end of the world.`,
  path: appendicesHref(plainState),
  image: { kind: "page", p: "appendices" },
  breadcrumbs: [
    ["Quran", BASE],
    [DOCUMENTS.appendices, appendicesHref(plainState)],
  ],
};

export const metadata = pageMeta(meta);

/**
 * Every appendix by number and name, the introduction first, each a row with a small square of
 * its painting as the suras are, found by number or title (`AppendixGrid`): the collection
 * the front page's Appendices heading leads to. Each opens its document in the sheet, as the
 * picker inside a document does.
 */
export default async function AppendicesPage({
  searchParams,
}: {
  searchParams: Promise<RawQuery>;
}) {
  const [appendices, query] = await Promise.all([getAppendices(), searchParams]);
  const state = readerStateFrom(quranQuery(query), { kind: "appendices" });
  return (
    <QuranFrame
      state={state}
      place={{
        kind: "document",
        title: DOCUMENTS.appendices,
        caption: `${appendices.length} appendices`,
      }}
    >
      <JsonLd page={meta} />
      <Shell width="narrow" className="pt-md">
        <VStack spacing="lg" className="pb-lg">
          <VStack spacing="xs">
            <Text as="h1" font="title">
              {DOCUMENTS.appendices}
            </Text>
            <Lede>
              The introduction, then the {appendices.length} appendices of the book, each by name.
            </Lede>
          </VStack>
          <AppendixGrid
            items={[
              { key: "introduction", href: introductionHref(state), title: DOCUMENTS.introduction },
              ...appendices.map((a) => ({
                key: `appendix-${a.number}`,
                href: appendixHref(state, a.number),
                title: a.title,
                number: a.number,
              })),
            ]}
          />
        </VStack>
      </Shell>
    </QuranFrame>
  );
}
