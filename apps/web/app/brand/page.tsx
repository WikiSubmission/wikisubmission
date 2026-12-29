import { site } from "@ws/site";
import { Bands, Page, PageHeader } from "@ws/ui";
import { legalGroup, legalTrail } from "../../lib/legal";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";
import { ColorChapter } from "./_chapters/color";
import { ControlsChapter } from "./_chapters/controls";
import { FlowChapter } from "./_chapters/flow";
import { GrammarChapter } from "./_chapters/grammar";
import { LayoutChapter } from "./_chapters/layout";
import { LinksChapter } from "./_chapters/links";
import { MarkChapter } from "./_chapters/mark";
import { OverlaysChapter } from "./_chapters/overlays";
import { PeopleChapter } from "./_chapters/people";
import { PresentedChapter } from "./_chapters/presented";
import { RecordsChapter } from "./_chapters/records";
import { SpaceChapter } from "./_chapters/space";
import { SurfacesChapter } from "./_chapters/surfaces";
import { TypeChapter } from "./_chapters/type";

const TITLE = "Brand";

const meta: PageMeta = {
  kind: "page",
  title: TITLE,
  shareTitle: `The ${site.name} brand`,
  description: `${site.name}'s mark, colors, and type, and every part its site and apps are built from, drawn live from the open-source design system.`,
  path: site.brand,
  image: { kind: "page", p: "brand" },
  breadcrumbs: legalTrail(TITLE, site.brand),
};
export const metadata = pageMeta(meta);

/**
 * How we look, for anyone: the name, the mission and the mark, then everything visual, drawn from
 * the manifest and the primitives that ship. One of Nonprofit's pages. Each chapter is a stripe
 * under a title at full strength and one line; the specimens have the page's width, and the
 * rules document (`docs/Rules/primitives.md`) holds what each is called with and why.
 */
export default function Brand() {
  return (
    <Page
      header={
        <PageHeader
          title={TITLE}
          lede={legalGroup.links.find((link) => link.href === site.brand)?.description}
        />
      }
      backdrop="meridians"
    >
      <JsonLd page={meta} />
      <Bands>
        <MarkChapter />
        <ColorChapter />
        <TypeChapter />
        <SpaceChapter />
        <GrammarChapter />
        <ControlsChapter />
        <LinksChapter />
        <SurfacesChapter />
        <RecordsChapter />
        <FlowChapter />
        <PresentedChapter />
        <OverlaysChapter />
        <LayoutChapter />
        <PeopleChapter />
      </Bands>
    </Page>
  );
}
