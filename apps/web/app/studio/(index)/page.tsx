import { STUDIO_LINE, site } from "@ws/site";
import { Band, Bands, EmptyState, Shell } from "@ws/ui";
import { NOTHING_PUBLISHED } from "../../../content/errors";
import { JsonLd } from "../../../lib/meta/json-ld";
import { pageMeta } from "../../../lib/meta/page-meta";
import { shelfHref, shelves } from "../../../lib/studio";
import { studioFront } from "../../../lib/studio/catalog";
import { StudioFiles } from "../studio-files";
import { StudioRoll } from "../studio-roll";
import { StudioSection } from "../studio-section";
import { StudioKinds } from "./studio-kinds";
import { openingOf, StudioOpening, StudioShapes } from "./studio-opening";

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

/** The newest the opening is drawn from, how many roll by without one, and each shelf's first: whole rows. */
const NEWEST = 60;
const ROLL = 10;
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

/** Studio: its name among the works, a collage of them, a card for each shelf, then all of them, a section each. */
export default async function StudioPage() {
  const { newest, shelves: held } = await studioFront(NEWEST, FIRST);
  const { pieces, shapes } = openingOf(newest);
  // Too few to open with roll by instead.
  const rolled = pieces.length ? [] : newest.slice(0, ROLL).map((i) => i.file);
  // The cards, after what the opening leaves to show.
  const before = shapes.length || rolled.length ? 2 : 1;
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
            {before > 1 ? (
              <Band index={0}>
                {shapes.length ? (
                  <StudioShapes items={shapes} />
                ) : (
                  <StudioRoll files={rolled} label="Newest" />
                )}
              </Band>
            ) : null}
            {held.length ? (
              <Band index={before - 1}>
                <StudioKinds shelves={held.map((h) => h.shelf)} />
              </Band>
            ) : null}
            {held.map(({ shelf, items }, i) => (
              <Band key={shelf} index={i + before}>
                <StudioSection
                  id={`studio-${shelf}`}
                  title={shelves[shelf]}
                  href={shelfHref(shelf)}
                >
                  <StudioFiles items={items} shelf={shelf} />
                </StudioSection>
              </Band>
            ))}
          </Bands>
        </Shell>
      </div>
    </main>
  );
}
