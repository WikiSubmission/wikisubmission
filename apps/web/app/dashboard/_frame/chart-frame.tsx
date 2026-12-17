"use client";

import { GlyphButton, HStack, Sheet, TableGlyph, Text, VStack } from "@ws/ui";
import { type ReactNode, useState } from "react";

export function ChartFrame({
  title,
  heading,
  table,
  controls,
  footer,
  children,
}: {
  title: string;
  heading?: ReactNode;
  table?: ReactNode;
  controls?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const label = `View table for ${title}`;
  return (
    <VStack spacing="sm" className="h-full">
      <HStack spacing="sm" wrap>
        <Text as="h3" font="label" className="me-auto">
          {heading ?? title}
        </Text>
        {controls ? <div className="pointer-events-auto">{controls}</div> : null}
      </HStack>
      {children}
      {footer || table ? (
        <HStack spacing="sm" className="pointer-events-auto mt-auto">
          {footer}
          {table ? (
            <>
              <GlyphButton
                variant="glass"
                aria-label={label}
                title={label}
                aria-haspopup="dialog"
                className="ms-auto"
                onClick={() => setOpen(true)}
              >
                <TableGlyph aria-hidden />
              </GlyphButton>
              <Sheet open={open} title={title} dismiss="lower" onClose={() => setOpen(false)}>
                {open ? <VStack spacing="md">{table}</VStack> : null}
              </Sheet>
            </>
          ) : null}
        </HStack>
      ) : null}
    </VStack>
  );
}
