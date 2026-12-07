import { HStack } from "@ws/ui";
import type { ReactNode } from "react";

/**
 * A row's name with its compact marks beside it, so a column can drop on a phone and the mark
 * stays: the name wraps, each mark keeps its size, and the marks wrap beneath the name where the
 * cell is narrow.
 */
export function MarkedName({ name, children }: { name: ReactNode; children?: ReactNode }) {
  return (
    <HStack spacing="xs" wrap className="min-w-0">
      <span className="min-w-0 text-pretty">{name}</span>
      {children}
    </HStack>
  );
}
