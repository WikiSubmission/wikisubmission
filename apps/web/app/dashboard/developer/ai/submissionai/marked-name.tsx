import { HStack } from "@ws/ui";
import type { ReactNode } from "react";

/**
 * A row's name with its compact marks beside it, so a column can drop on a phone and the mark
 * stays: the name cuts short, each mark keeps its size, and the marks wrap beneath the name where
 * the cell is narrow.
 */
export function MarkedName({ name, children }: { name: ReactNode; children?: ReactNode }) {
  return (
    <span className="flex min-w-0 flex-col items-start py-xs">
      <HStack spacing="xs" className="min-w-0 max-w-full flex-wrap">
        <span className="min-w-0 truncate">{name}</span>
        {children}
      </HStack>
    </span>
  );
}
