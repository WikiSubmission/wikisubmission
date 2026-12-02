import { HStack, Shell, Text, VStack } from "@ws/ui";
import type { ReactNode } from "react";

/**
 * What the sheet shows when it has no page to show: a page that is not there, or one that failed.
 * Centered in the sheet at the column's gutter, a heading and one line, then the ways on. The bar
 * above keeps its own controls, so lowering the sheet is always one tap away.
 */
export function SheetState({
  title,
  line,
  actions,
  note,
}: {
  title: string;
  line: string;
  actions: ReactNode;
  /** A caption beneath, such as a reference to quote when reporting a failure. */
  note?: ReactNode;
}) {
  return (
    <Shell width="narrow" className="flex flex-1 items-center justify-center" data-sheet-fill="">
      <VStack alignment="center" className="py-lg text-center">
        <Text as="h1" font="heading">
          {title}
        </Text>
        <Text>{line}</Text>
        <HStack wrap className="justify-center pt-sm">
          {actions}
        </HStack>
        {note ? <Text font="caption">{note}</Text> : null}
      </VStack>
    </Shell>
  );
}
