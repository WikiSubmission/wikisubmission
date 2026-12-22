"use client";

import { SearchField, VStack } from "@ws/ui";
import type { ComponentProps } from "react";

/** Escape clears a search first, leaving its sheet or picker open. */
export function DashboardSearch({ onKeyDown, size, ...props }: ComponentProps<typeof SearchField>) {
  const field = (
    <SearchField
      {...props}
      size={size ?? "regular"}
      autoComplete="off"
      aria-keyshortcuts="/"
      enterKeyHint="search"
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Escape" && props.value) {
          event.preventDefault();
          event.stopPropagation();
          props.onChange("");
          return;
        }
        onKeyDown?.(event);
      }}
    />
  );
  return size === "small" ? (
    field
  ) : (
    <VStack width="sheet" className="w-full min-w-0 shrink-0">
      {field}
    </VStack>
  );
}
