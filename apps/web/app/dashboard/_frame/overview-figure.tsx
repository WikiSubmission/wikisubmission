import { HStack, Metric, Text } from "@ws/ui";
import type { ReactNode } from "react";

/** The same title and leading figure above a chart or a breakdown on either overview. */
export function OverviewFigure({
  icon,
  title,
  value,
  note,
}: {
  icon: ReactNode;
  title: string;
  value: string;
  note: string;
}) {
  return (
    <>
      <HStack spacing="sm">
        {icon}
        <Text as="span" font="label">
          {title}
        </Text>
      </HStack>
      <Metric value={value} note={note} />
    </>
  );
}
