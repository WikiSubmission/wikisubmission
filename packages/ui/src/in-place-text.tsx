"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "./cn.ts";
import { GrowingText } from "./growing-text.tsx";
import { EditGlyph } from "./icons.tsx";
import { COLOR, FONT, type Font } from "./text.tsx";

export interface InPlaceTextProps {
  /** What it is, read aloud as the field's name: "Title". */
  label: string;
  value: string;
  /** Saves what was typed and answers what went wrong, or null; without it the text is only read. */
  onSave?: ((value: string) => Promise<string | null>) | undefined;
  font: Font;
  /** Lines of its own, as words or notes have: Enter starts one, and with Command or Control saves. Otherwise Enter saves. */
  multiline?: boolean;
  /** Shown to someone who may write it while it is empty. A name is never empty: it goes back. */
  placeholder?: string;
  /** One of many on a sheet that is all to be changed: the pencil stands, the wash waits for the pointer. */
  among?: boolean;
  /** Quieter than what it stands beneath. */
  color?: "primary" | "secondary";
  className?: string;
}

/**
 * A name or a run of words changed where it stands, with no field and no Save: a wash and a pencil
 * after its last word say it can be, and a press starts typing. It saves as it is left (or on Enter, with Command or Control where it has lines) and Escape puts it back. Its
 * owner says why a save was refused. A name then goes back to what stood before. Lines stay as
 * typed, so nothing long is lost to a save that fails: they are tried again as the field is next
 * left, and Escape, or a change to what is stored, puts the stored words back.
 */
export function InPlaceText({
  label,
  value,
  onSave,
  font,
  multiline = false,
  placeholder,
  among = false,
  color = "primary",
  className,
}: InPlaceTextProps) {
  const [draft, setDraft] = useState(value);
  const editing = useRef(false);
  const leaving = useRef(false);
  // A name saved elsewhere (one the service wrote, a colleague's change) arrives while it is not
  // being typed in.
  useEffect(() => {
    if (!editing.current) setDraft(value);
  }, [value]);
  if (!onSave)
    return value ? (
      <span
        dir="auto"
        className={cn("block whitespace-pre-wrap", FONT[font], COLOR[color], className)}
      >
        {value}
      </span>
    ) : null;
  const save = async () => {
    editing.current = false;
    const next = draft.trim();
    if (leaving.current || next === value || (!next && !multiline)) {
      leaving.current = false;
      return setDraft(value);
    }
    setDraft(next);
    const refused = await onSave(next);
    if (refused && !multiline) setDraft(value);
  };
  return (
    <GrowingText
      aria-label={label}
      dir="auto"
      mark={<EditGlyph className="edit-mark" />}
      value={draft}
      onChange={(v) => setDraft(multiline ? v : v.replace(/\n/g, " "))}
      placeholder={placeholder}
      onFocus={() => {
        editing.current = true;
      }}
      onBlur={() => void save()}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          // It puts the words back and leaves the sheet they may stand in open.
          e.preventDefault();
          leaving.current = true;
          e.currentTarget.blur();
        }
        if (
          e.key === "Enter" &&
          (!multiline || e.metaKey || e.ctrlKey) &&
          !e.nativeEvent.isComposing
        ) {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      className={cn(
        "in-place-text",
        among && "in-place-among",
        FONT[font],
        COLOR[color],
        className,
      )}
    />
  );
}
