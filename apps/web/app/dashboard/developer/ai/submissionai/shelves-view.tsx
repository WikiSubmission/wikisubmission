import "server-only";

import { VStack } from "@ws/ui";
import { Group } from "../../../_frame/tab-page";
import { LibraryFigures } from "../library-figures";
import { libraryShelvesAi } from "../reads";
import { ShelfList } from "./shelf-list";

/**
 * What SubmissionAI answers from. Its figures (`LibraryFigures`), as the section's front had them; then
 * the shelves as the Shelves board has them, each with what the library holds of it and, in
 * the row, whether it is in answers and how much it counts.
 */
export async function ShelvesView({ editable }: { editable: boolean }) {
  const shelves = await libraryShelvesAi();
  return (
    <VStack spacing="xl">
      <LibraryFigures />
      <Group
        id="shelves"
        title="Shelves"
        note="As the Library arranges them. In answers says whether a shelf's works answer; Weight how much they count, a series as its section does unless given its own."
      >
        <ShelfList shelves={shelves} editable={editable} />
      </Group>
    </VStack>
  );
}
