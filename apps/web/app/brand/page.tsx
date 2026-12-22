import { site } from "@ws/site";
import { ChipLink, HStack, PageHeader, Section, Shell } from "@ws/ui";
import { Mark } from "../../components/mark";
import { requireViewer } from "../../lib/auth/server";
import { pageMeta } from "../../lib/meta/page-meta";
import { ColorChapter } from "./_chapters/color";
import { ControlsChapter } from "./_chapters/controls";
import { FiguresChapter } from "./_chapters/figures";
import { FlowChapter } from "./_chapters/flow";
import { FoundationsChapter } from "./_chapters/foundations";
import { GrammarChapter } from "./_chapters/grammar";
import { LayoutChapter } from "./_chapters/layout";
import { LinksChapter } from "./_chapters/links";
import { OverlaysChapter } from "./_chapters/overlays";
import { CHAPTERS, t } from "./_chapters/parts";
import { PeopleChapter } from "./_chapters/people";
import { PresentedChapter } from "./_chapters/presented";
import { RecordsChapter } from "./_chapters/records";
import { SpaceChapter } from "./_chapters/space";
import { SurfacesChapter } from "./_chapters/surfaces";
import { TypeChapter } from "./_chapters/type";

export const metadata = pageMeta({
  kind: "page",
  title: "Brand",
  description:
    "The WikiSubmission design system: the grammar, colors, type, and every primitive, rendered from the manifest.",
  path: "/brand",
  index: false,
});

/**
 * Everything visual, rendered from the manifest and the primitives that ship, each beside the line
 * that calls it. If it is not here, it is not part of the brand. The team's gallery, open to
 * developers.
 */
export default async function Brand() {
  await requireViewer("developer");
  return (
    <main id="content" className="flex-1 pb-section-md">
      <div className="py-section-sm md:pt-section-md">
        <Shell>
          <PageHeader title={site.name} lede={t.identity.line} aside={<Mark size={64} />} />
        </Shell>
      </div>

      <Section padding="sm">
        <HStack as="nav" aria-label="Chapters" spacing="xs" wrap>
          {CHAPTERS.map((c) => (
            <ChipLink key={c.id} href={`#${c.id}`} size="small">
              {c.title}
            </ChipLink>
          ))}
        </HStack>
      </Section>
      <FoundationsChapter />
      <GrammarChapter />
      <ColorChapter />
      <TypeChapter />
      <SpaceChapter />
      <ControlsChapter />
      <LinksChapter />
      <SurfacesChapter />
      <RecordsChapter />
      <FlowChapter />
      <PresentedChapter />
      <OverlaysChapter />
      <LayoutChapter />
      <PeopleChapter />
      <FiguresChapter />
    </main>
  );
}
