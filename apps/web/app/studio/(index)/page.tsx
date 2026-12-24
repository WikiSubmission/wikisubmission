import { STUDIO_LINE, site } from "@ws/site";
import { Band, Bands, EmptyState, Shell, VStack } from "@ws/ui";
import { StudioShapes } from "../../../components/studio/studio-shapes";
import { NOTHING_PUBLISHED } from "../../../content/errors";
import { JsonLd } from "../../../lib/meta/json-ld";
import { pageMeta } from "../../../lib/meta/page-meta";
import { BROWSE_ID, RECENT, recentHref, shelfHref, shelves } from "../../../lib/studio";
import { studioFront } from "../../../lib/studio/catalog";
import { StudioCollections, StudioFiles, StudioRow } from "../studio-files";
import { StudioSection } from "../studio-section";
import { ArriveAt } from "./arrive-at";
import { StudioKinds } from "./studio-kinds";
import { openingOf, StudioOpening, samplesOf } from "./studio-opening";
import { StudioTerms } from "./studio-terms";

export const dynamic = "force-dynamic";

const meta = {
  kind: "page",
  title: "Studio",
  shareTitle: "WikiSubmission Studio",
  description:
    "Curated creative works from the Submission community: videos, graphics, sounds and more.",
  path: site.studio,
  image: { kind: "page", p: "studio" },
} as const;
export const metadata = pageMeta(meta);

/** The newest the opening is drawn from, how many of them the row of Recent holds, and each shelf's first collections and files: whole rows. */
const NEWEST = 60;
const RECENTLY = 24;
const COLLECTIONS = 8;
const FIRST = {
  footage: 6,
  photo: 8,
  graphic: 8,
  music: 5,
  sound: 5,
  template: 4,
  community: 8,
  archives: 4,
} as const;

/** Studio: its name among the works, a collage of them, a card for each shelf, the newest, then every shelf, a section each with its collections, and the terms. */
export default async function StudioPage() {
  const { newest, there, shelves: held } = await studioFront(NEWEST, COLLECTIONS, FIRST);
  // With one shelf the newest are what it opens with.
  const recent = there.length > 1 ? newest.slice(0, RECENTLY) : [];
  const { pieces, shapes } = openingOf(newest);
  const cards = shapes.length ? 1 : 0;
  const first = cards + (recent.length ? 2 : 1);
  return (
    <main id="content" className="under-bars flex-1">
      <JsonLd page={meta} />
      <StudioOpening
        title="Studio"
        lede={STUDIO_LINE}
        samples={samplesOf(newest)}
        browse={there.length > 0}
        pieces={pieces}
      />
      <div className="pt-section-md pb-section-md">
        <Shell>
          <Bands>
            {newest.length ? null : (
              <Band index={0}>
                <EmptyState>{NOTHING_PUBLISHED}</EmptyState>
              </Band>
            )}
            {shapes.length ? (
              <Band index={0}>
                <StudioShapes files={shapes} />
              </Band>
            ) : null}
            {there.length ? (
              <Band index={cards} id={BROWSE_ID} className="scroll-mt-hit">
                <ArriveAt id={BROWSE_ID} />
                <StudioKinds shelves={there} />
              </Band>
            ) : null}
            {recent.length ? (
              <Band index={cards + 1}>
                <StudioSection id="studio-recent" title={RECENT} href={recentHref()}>
                  <StudioRow label={RECENT} files={recent} />
                </StudioSection>
              </Band>
            ) : null}
            {held.map(({ shelf, collections, files }, i) => (
              <Band key={shelf} index={i + first}>
                <StudioSection
                  id={`studio-${shelf}`}
                  title={shelves[shelf]}
                  href={shelfHref(shelf)}
                >
                  <VStack spacing="md">
                    {collections.length ? <StudioCollections albums={collections} /> : null}
                    {files.length ? <StudioFiles files={files} shelf={shelf} /> : null}
                  </VStack>
                </StudioSection>
              </Band>
            ))}
            <Band index={first + held.length}>
              <StudioTerms />
            </Band>
          </Bands>
        </Shell>
      </div>
    </main>
  );
}
