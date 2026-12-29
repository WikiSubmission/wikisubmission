// The Overlays chapter of the brand page.
import { VStack } from "@ws/ui";
import { DockDemo, FieldDialogDemo, PageSheetDemo, PromptDemo, Sheet } from "../demos";
import { Chapter, Specimen, Specimens } from "./parts";

export function OverlaysChapter() {
  return (
    <Chapter
      id="overlays"
      lede="A sheet rises from the bottom edge; one value changes in a centered card; a page opens over a page; the dock is the one bar at the foot."
    >
      <VStack spacing="xl">
        <Specimens>
          <Specimen name="Sheet">
            <Sheet />
          </Specimen>
          <Specimen name="FieldDialog">
            <FieldDialogDemo />
          </Specimen>
          <Specimen name="PageSheet">
            <PageSheetDemo />
          </Specimen>
        </Specimens>
        <Specimen name="Dock">
          <div className="flex flex-col justify-end pt-lg" id="dock">
            <DockDemo />
          </div>
        </Specimen>
        <Specimen name="PromptSamples">
          <PromptDemo />
        </Specimen>
      </VStack>
    </Chapter>
  );
}
