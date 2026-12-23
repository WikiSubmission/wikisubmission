"use client";

import type { KeyboardEvent, ReactNode, Ref } from "react";
import { cn } from "./cn.ts";

export interface GrowingTextProps {
  value: string;
  onChange: (value: string) => void;
  "aria-label": string;
  "data-find"?: boolean | undefined;
  placeholder?: string | undefined;
  /** `all` grows with every line; `few` stops at a handful and scrolls, for a bar over the page. */
  rows?: "all" | "few";
  onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  dir?: "auto" | undefined;
  /** Stands after the last word, in the copy that sets the size, so it follows what is typed. */
  mark?: ReactNode;
  /** It is never narrower than its hint, however little is typed (`.setup-text`). */
  "data-hint"?: string | undefined;
  className?: string;
  ref?: Ref<HTMLTextAreaElement> | undefined;
}

/**
 * Text typed where it will stand: a field with no box of its own, in the role it is given, as tall
 * as what is typed. The copy beneath sets the height, so it grows alike in every browser. Its
 * owner draws the focus, since what is edited here is already the thing (`InPlaceText`, `Line`).
 */
export function GrowingText({
  value,
  onChange,
  rows = "all",
  mark,
  className,
  ref,
  "data-hint": hint,
  ...rest
}: GrowingTextProps) {
  return (
    <span
      data-hint={hint}
      data-filled={value ? "" : undefined}
      className={cn("growing-text", rows === "few" && "growing-text-few", className)}
    >
      <span aria-hidden>
        {`${value || rest.placeholder || ""} `}
        {mark}
      </span>
      <textarea
        ref={ref}
        rows={1}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...rest}
      />
    </span>
  );
}
