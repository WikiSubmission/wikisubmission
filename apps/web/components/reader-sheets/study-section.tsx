import { Button, Disclosure, Text, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import { TRY_AGAIN } from "../../content/errors";

/**
 * One part of a study sheet, a verse's or a root's: its name as a group heading in sentence case,
 * in the first ink, then what it holds. The sheets are a run of these, so a new part is one more
 * section. With `fold` it is set as a community page's sections are: apart under a hairline, its
 * title folding what it holds under the accent chevron (`Disclosure`), starting `open` or `folded`.
 */
export function StudySection(
  props:
    | { title: string; fold: "open" | "folded"; children: ReactNode }
    | { title: ReactNode; fold?: undefined; children: ReactNode },
) {
  if (props.fold)
    return (
      <section>
        <Disclosure
          heading="h3"
          defaultOpen={props.fold === "open"}
          className="border-t border-hairline-1 pt-xl"
          summary={props.title}
        >
          <VStack className="pt-md">{props.children}</VStack>
        </Disclosure>
      </section>
    );
  return (
    <VStack as="section">
      <Text color="primary" as="h3" font="label">
        {props.title}
      </Text>
      {props.children}
    </VStack>
  );
}

/**
 * A sheet whose read failed: one line naming what, and Try again, which reads afresh since a
 * failed read is never kept. Something that is not there says so in its own words instead.
 */
export function StudyFailed({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <VStack alignment="leading">
      <Text>This {what} could not be loaded just now.</Text>
      <Button onClick={onRetry}>{TRY_AGAIN}</Button>
    </VStack>
  );
}
