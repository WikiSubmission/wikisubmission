// The Overlays chapter of the brand page.
import { VStack } from "@ws/ui";
import { DockDemo, FieldDialogDemo, PageSheetDemo, PromptDemo, Sheet } from "../demos";
import { Chapter, Specimen, Specimens } from "./parts";

export function OverlaysChapter() {
  return (
    <Chapter
      id="overlays"
      lede="Sheets open in the center of the screen. A single field fits in a smaller card. The dock stays at the bottom."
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
