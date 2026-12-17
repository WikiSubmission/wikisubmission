import { SearchField, VStack } from "@ws/ui";
import type { ComponentProps } from "react";

/** Table searches fill a phone and stop at the same width on a desk. */
export function TableSearch(props: Omit<ComponentProps<typeof SearchField>, "size">) {
  return (
    <VStack width="sheet" className="w-full min-w-0">
      <SearchField {...props} />
    </VStack>
  );
}
