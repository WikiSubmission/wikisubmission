import { STUDIO_LINE, site } from "@ws/site";
import { Band, Bands, EmptyState, Shell } from "@ws/ui";
import { NOTHING_PUBLISHED } from "../../../content/errors";
import { JsonLd } from "../../../lib/meta/json-ld";
import { pageMeta } from "../../../lib/meta/page-meta";
import { RECENT, recentHref, shelfHref, shelves } from "../../../lib/studio";
import { studioFront } from "../../../lib/studio/catalog";
import { StudioFiles } from "../studio-files";
import { StudioSection } from "../studio-section";
import { StudioKinds } from "./studio-kinds";
import { openingOf, StudioOpening, StudioShapes } from "./studio-opening";
import { StudioTerms } from "./studio-terms";

export const dynamic = "force-dynamic";

const meta = {
  kind: "page",
  title: "Studio",
  description:
    "Footage, photos, graphics, music and sounds from the Submission community, to see, hear and save for your own projects.",
  path: site.studio,
  image: { kind: "page", p: "studio" },
} as const;
export const metadata = pageMeta(meta);

/** The newest the opening is drawn from, how many of them are Recent, and each shelf's first: whole rows. */
const NEWEST = 60;
const RECENTLY = 8;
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

/** Studio: its name among the works, a collage of them, a card for each shelf, the newest, then all of them, a section each, and the terms. */
export default async function StudioPage() {
  const { newest, shelves: held } = await studioFront(NEWEST, FIRST);
  const { pieces, shapes } = openingOf(newest);
  // With one shelf the newest are what it opens with.
  const recent = held.length > 1 ? newest.slice(0, RECENTLY) : [];
  const cards = shapes.length ? 1 : 0;
  const first = cards + (recent.length ? 2 : 1);
  return (
    <main id="content" className="flex-1">
      <JsonLd page={meta} />
      <StudioOpening title="Studio" lede={STUDIO_LINE} pieces={pieces} />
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
                <StudioShapes items={shapes} />
              </Band>
            ) : null}
            {held.length ? (
              <Band index={cards}>
                <StudioKinds shelves={held.map((h) => h.shelf)} />
              </Band>
            ) : null}
            {recent.length ? (
              <Band index={cards + 1}>
                <StudioSection id="studio-recent" title={RECENT} href={recentHref()}>
                  <StudioFiles items={recent} shelf={null} />
                </StudioSection>
              </Band>
            ) : null}
            {held.map(({ shelf, items }, i) => (
              <Band key={shelf} index={i + first}>
                <StudioSection
                  id={`studio-${shelf}`}
                  title={shelves[shelf]}
                  href={shelfHref(shelf)}
                >
                  <StudioFiles items={items} shelf={shelf} />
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
