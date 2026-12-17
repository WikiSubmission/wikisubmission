"use client";

import {
  GlyphButton,
  HStack,
  Segmented,
  SegmentedItem,
  Sheet,
  TableGlyph,
  Text,
  VStack,
} from "@ws/ui";
import { type ReactNode, useState } from "react";

export function ChartFrame({
  title,
  heading,
  table,
  controls,
  footer,
  footnote,
  children,
}: {
  title: string;
  heading?: ReactNode;
  table?: ReactNode;
  controls?: ReactNode;
  footer?: ReactNode;
  footnote?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const label = `View table for ${title}`;
  const tableAction = table ? (
    <>
      <GlyphButton
        variant="glass"
        aria-label={label}
        title={label}
        aria-haspopup="dialog"
        className="ms-auto shrink-0"
        onClick={() => setOpen(true)}
      >
        <TableGlyph aria-hidden />
      </GlyphButton>
      <Sheet open={open} title={title} dismiss="lower" onClose={() => setOpen(false)}>
        {open ? <VStack spacing="md">{table}</VStack> : null}
      </Sheet>
    </>
  ) : null;
  return (
    <VStack spacing="sm" className="h-full">
      <HStack spacing="sm" wrap>
        <Text as="h3" font="label" className="me-auto">
          {heading ?? title}
        </Text>
        {controls || (!footer && tableAction) ? (
          <div className="pointer-events-auto ms-auto flex min-w-0 max-w-full items-center gap-sm">
            {controls}
            {!footer ? tableAction : null}
          </div>
        ) : null}
      </HStack>
      {children}
      {footer ? (
        <HStack spacing="sm" className="pointer-events-auto mt-auto">
          {footer}
          {tableAction}
        </HStack>
      ) : null}
      {footnote ? (
        <Text
          font="caption"
          weight="light"
          color="secondary"
          className="flex items-baseline gap-xs text-pretty"
        >
          <span aria-hidden>±</span>
          <span>{footnote}</span>
        </Text>
      ) : null}
    </VStack>
  );
}

export function ChartRange<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T | undefined;
  onChange: (value: T) => void;
}) {
  return (
    <Segmented aria-label={`${label} time range`}>
      {options.map((option) => (
        <SegmentedItem
          as="button"
          key={option.value}
          selected={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </SegmentedItem>
      ))}
    </Segmented>
  );
}
