"use client";

import { HStack, Sheet, Text, TextButton, VStack } from "@ws/ui";
import { type ReactNode, useState } from "react";

export function ChartHeader({
  title,
  table,
  children,
}: {
  title: string;
  table?: ReactNode;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <HStack spacing="sm" wrap>
      <Text as="h3" font="label" className="me-auto">
        {title}
      </Text>
      {table ? (
        <>
          <TextButton
            font="label-sm"
            aria-label={`View table for ${title}`}
            onClick={() => setOpen(true)}
          >
            View table
          </TextButton>
          <Sheet open={open} title={title} dismiss="lower" onClose={() => setOpen(false)}>
            {open ? <VStack spacing="md">{table}</VStack> : null}
          </Sheet>
        </>
      ) : null}
      {children}
    </HStack>
  );
}
