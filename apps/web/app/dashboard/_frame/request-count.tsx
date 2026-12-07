import { Text } from "@ws/ui";

/**
 * How many requests wait, after the Requests section's name in the sidebar and the phone's
 * section menu: the count alone in the danger ink, never with a dot beside it.
 */
export function RequestCount({ count }: { count: number | undefined }) {
  if (!count) return null;
  return (
    <Text as="span" font="caption" color="danger" className="ms-xs tabular-nums">
      {count}
      <span className="sr-only"> open requests</span>
    </Text>
  );
}
