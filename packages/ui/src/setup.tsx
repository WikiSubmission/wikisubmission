"use client";

import type { ReactNode } from "react";
import { Chip } from "./chip.tsx";
import { GrowingText } from "./growing-text.tsx";
import { EditGlyph } from "./icons.tsx";
import { Segmented, SegmentedItem } from "./segmented.tsx";

/**
 * What a thing will be made with, seen and settled before it is made: a few named rows, each a
 * choice whose standing answer shows or words typed where they stand. It stands in a Line at a
 * section's head, or in a card where a made thing is made again. Five rows or so: what a person
 * would want to have been asked, never every option there is.
 */
export function Setup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="setup">
      <legend className="sr-only">{label}</legend>
      {children}
    </fieldset>
  );
}

/** One row, its name beside what answers it. */
export function SetupRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="setup-row">
      <span aria-hidden className="text-subhead text-ink-3">
        {label}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/**
 * A row answered by one of a few, all of them in sight. Answers that are `names`, longer than a word
 * or as many as a person has made, are chips that wrap.
 */
export function SetupChoice<T extends string | number>({
  label,
  value,
  options,
  onChange,
  names = false,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
  names?: boolean;
}) {
  if (names)
    return (
      <SetupRow label={label}>
        <SetupNames label={label}>
          {options.map((o) => (
            <Chip key={o.value} selected={o.value === value} onClick={() => onChange(o.value)}>
              {o.label}
            </Chip>
          ))}
        </SetupNames>
      </SetupRow>
    );
  return (
    <SetupRow label={label}>
      <Segmented aria-label={label}>
        {options.map((o) => (
          <SegmentedItem
            key={o.value}
            as="button"
            selected={o.value === value}
            // Five short choices stand whole beside their label on the narrowest phone.
            className="max-md:min-w-0"
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </SegmentedItem>
        ))}
      </Segmented>
    </SetupRow>
  );
}

/** Chips that answer a row, each a name, wrapping as they need. */
export function SetupNames({ label, children }: { label: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset takes a legend, and the row names it
    <div role="group" aria-label={label} className="flex flex-wrap gap-xs">
      {children}
    </div>
  );
}

/** A row answered in words, typed where they stand; `lines` lets Enter begin another, a handful in sight. */
export function SetupText({
  label,
  value,
  onChange,
  placeholder,
  lines = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** What happens while it is left empty: "Named for you". */
  placeholder: string;
  lines?: boolean;
}) {
  return (
    <SetupRow label={label}>
      <GrowingText
        aria-label={label}
        dir="auto"
        value={value}
        onChange={(v) => onChange(lines ? v : v.replace(/\n/gu, " "))}
        placeholder={placeholder}
        rows={lines ? "few" : "all"}
        mark={<EditGlyph className="edit-mark" />}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || lines || e.nativeEvent.isComposing) return;
          e.preventDefault();
          e.currentTarget.form?.requestSubmit();
        }}
        className="in-place-text text-body text-ink-1"
      />
    </SetupRow>
  );
}
