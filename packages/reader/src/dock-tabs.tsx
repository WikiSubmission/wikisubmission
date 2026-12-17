"use client";

import {
  Button,
  CloseGlyph,
  cn,
  focusRing,
  LiquidGlass,
  Option,
  OptionList,
  PlusGlyph,
  Sheet,
  SheetButton,
  TabsGlyph,
  UI_COPY,
} from "@ws/ui";
import { type ComponentProps, type ReactNode, useState } from "react";

interface DockTabsButtonProps extends Omit<ComponentProps<"button">, "children"> {
  /** How many pages are kept, drawn beside the glyph. */
  count: number;
  /** The tray is up. */
  expanded: boolean;
}

/**
 * The way to the kept pages, beside the capsule: two squares and how many there are, in a capsule of
 * the dock's glass as tall as the capsule. It opens the tray and closes it again.
 */
export function DockTabsButton({ count, expanded, className, ...rest }: DockTabsButtonProps) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={expanded}
      aria-label={UI_COPY.tabsOpen(count)}
      className={cn(
        "choice bar-float text-subhead inline-flex h-hit-lg min-w-hit-lg shrink-0 items-center justify-center gap-xs rounded-pill px-md tabular-nums [&>svg]:size-icon-md",
        expanded ? "glass-prominent" : "text-ink-1",
        focusRing,
        className,
      )}
      {...rest}
    >
      <LiquidGlass floating chosen={expanded} />
      <TabsGlyph />
      {count}
    </button>
  );
}

/** Keep the actions in reach while a long list of pages scrolls. */
export function DockTabs({
  count,
  onClear,
  onNew,
  onClose,
  children,
}: {
  count: number;
  onClear: () => void;
  onNew: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const [confirm, setConfirm] = useState(false);
  return (
    <Sheet
      open
      anchor="center"
      title={UI_COPY.tabCount(count)}
      onClose={onClose}
      actions={
        <Button onClick={onNew}>
          <PlusGlyph />
          {UI_COPY.newTab}
        </Button>
      }
      footer={
        count < 2 ? null : confirm ? (
          <>
            <Button destructive onClick={onClear}>
              Close all tabs
            </Button>
            <Button onClick={() => setConfirm(false)}>{UI_COPY.cancel}</Button>
          </>
        ) : (
          <Button destructive onClick={() => setConfirm(true)}>
            {UI_COPY.clearAll}
          </Button>
        )
      }
    >
      <OptionList>{children}</OptionList>
    </Sheet>
  );
}

interface DockTabProps {
  glyph: ReactNode;
  title: ReactNode;
  caption?: ReactNode;
  /** The page in the sheet now: marked with a check, where the reader already is. */
  selected?: boolean;
  onOpen: () => void;
  onDismiss: () => void;
  /** What the page is called to assistive technology, for the two buttons' names. */
  label: string;
}

export function DockTab({
  glyph,
  title,
  caption,
  selected,
  onOpen,
  onDismiss,
  label,
}: DockTabProps) {
  return (
    <div className="relative flex items-center">
      <Option
        className="min-w-0 pe-hit-lg"
        leading={glyph}
        title={title}
        subtitle={caption}
        selected={Boolean(selected)}
        aria-label={label}
        onClick={onOpen}
      />
      <SheetButton
        className="absolute end-sm"
        aria-label={UI_COPY.closeOne(label)}
        onClick={onDismiss}
      >
        <CloseGlyph />
      </SheetButton>
    </div>
  );
}
