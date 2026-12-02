// The Overlays chapter of the brand page.
import { Section, VStack } from "@ws/ui";
import { DockDemo, FieldDialogDemo, PageSheetDemo, PromptDemo, Sheet } from "../demos";
import { Chapter, Specimen, Specimens } from "./parts";

export function OverlaysChapter() {
  return (
    <Section id="overlays" aria-labelledby="overlays-title">
      <Chapter
        id="overlays"
        note="A sheet rises from the bottom edge; one value changes in a centered card; a page opens over a page; the dock is the one bar at the foot."
      />
      <VStack spacing="xl">
        <Specimens cols={3}>
          <Specimen
            name="Sheet"
            usage="<Sheet open onClose title note footer>"
            note="Heading and note in a band of their own, the content scrolling under it, the actions anchored at the foot. Choices inside are an OptionList."
          >
            <Sheet />
          </Specimen>
          <Specimen
            name="FieldDialog"
            usage="<FieldDialog open onClose title canSave onSave>"
            note="The field is the body. Save is the primary button, closed until the words differ; Enter saves. Without a field it is a question before an act that cannot be undone."
          >
            <FieldDialogDemo />
          </Specimen>
          <Specimen
            name="PageSheet"
            usage="<PageSheet open onClose label>"
            note="A whole page over another, to just beneath the navbar, a reading column wide on a desk. It lowers from its chevron, Escape, the scrim, or a pull."
          >
            <PageSheetDemo />
          </Specimen>
        </Specimens>
        <Specimen
          name="Dock"
          usage="<Dock label open onClose leading trailing panel><DockStatus>  <DockField>"
          note="Fixed at the foot of a reader page. Closed it says where you are; open it is the search field and the side glyphs fold away. Shown here in place."
        >
          <div className="flex flex-col justify-end pt-lg" id="dock">
            <DockDemo />
          </div>
        </Specimen>
        <Specimen
          name="PromptSamples"
          usage='<PromptSamples lead="Search" samples shortcut="K">'
          note="A prompt that suggests what to type, in the star's time and letters; the lead alone under reduced motion."
        >
          <PromptDemo />
        </Specimen>
      </VStack>
    </Section>
  );
}
