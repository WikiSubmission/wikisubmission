"use client";

import {
  ArrowOutGlyph,
  Button,
  ChevronGlyph,
  Menu,
  Option,
  OptionGroup,
  Pill,
  TrashGlyph,
} from "@ws/ui";
import { type ReactNode, useRef, useState } from "react";
import { RemoveDialog } from "../remove-record";
import { useFlow } from "./flow";

/** What Unlisted says in every section whose things have a page. */
export const UNLISTED_SAYS = "Off the lists. A link shared while it was live still opens it";

export interface StandingChoice {
  value: string;
  /** "Live", "Unlisted". */
  label: string;
  /** Who sees it so: "Listeners hear it". */
  says: string;
  /** Out in the open, as it should be. */
  live?: boolean;
}

/** Filled where a thing is live, a ring where it is not, beside the word that says so. */
export const StandingDot = ({ live = false }: { live?: boolean | undefined }): ReactNode => (
  <span aria-hidden className="standing-dot" data-live={live || undefined} />
);

/**
 * Where a thing stands, as one button that says it (Live in the success ink, anything else quiet)
 * and opens the places it can be put instead. Deleting it is last in the same menu, in the danger
 * ink, and asks first. Someone who may only read sees the state alone.
 */
export function FlowStanding({
  value,
  label,
  choices,
  choose,
  opens,
  remove,
  busy = false,
}: {
  /** Where it stands, or null where several things stand differently and `label` says how. */
  value: string | null;
  label?: string;
  choices: readonly StandingChoice[];
  choose: (value: string) => void;
  /** Where it can be seen as it stands now, a tab of its own: "Open in Studio". */
  opens?: { label: string; href: string } | undefined;
  remove?:
    | {
        /** "Delete track", the menu's words and the question's. */
        label: string;
        note: string;
        remove: () => Promise<string | null>;
        onRemoved: () => void;
      }
    | undefined;
  busy?: boolean;
}) {
  const { editable } = useFlow();
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const now = choices.find((c) => c.value === value);
  const said = now?.label ?? label ?? "";
  if (!editable) return said ? <Pill tone={now?.live ? "success" : "quiet"}>{said}</Pill> : null;
  return (
    <>
      <span ref={anchor} className="inline-flex">
        <Button
          size="large"
          positive={now?.live}
          disabled={busy}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <StandingDot live={now?.live} />
          {said}
          <ChevronGlyph direction="down" aria-hidden />
        </Button>
      </span>
      <Menu anchor={anchor} open={open} onClose={() => setOpen(false)} aria-label="Where it stands">
        <OptionGroup>
          {choices.map((c) => (
            <Option
              key={c.value}
              leading={<StandingDot live={c.live} />}
              title={c.label}
              subtitle={c.says}
              selected={c.value === value}
              onClick={() => {
                setOpen(false);
                if (c.value !== value) choose(c.value);
              }}
            />
          ))}
        </OptionGroup>
        {opens ? (
          <OptionGroup>
            <Option
              as="a"
              href={opens.href}
              target="_blank"
              rel="noreferrer"
              leading={<ArrowOutGlyph aria-hidden />}
              title={opens.label}
              onClick={() => setTimeout(() => setOpen(false))}
            />
          </OptionGroup>
        ) : null}
        {remove ? (
          <OptionGroup>
            <Option
              destructive
              leading={<TrashGlyph aria-hidden />}
              title={remove.label}
              onClick={() => {
                setOpen(false);
                setAsking(true);
              }}
            />
          </OptionGroup>
        ) : null}
      </Menu>
      {remove ? (
        <RemoveDialog
          open={asking}
          onClose={() => setAsking(false)}
          title={remove.label}
          note={remove.note}
          confirm="Delete"
          remove={remove.remove}
          onRemoved={() => {
            setAsking(false);
            remove.onRemoved();
          }}
        />
      ) : null}
    </>
  );
}

/** Whether a live thing leads its section's front, said and changed as where it stands is. */
export function FlowFeatured({
  featured,
  says,
  choose,
  busy = false,
}: {
  featured: boolean;
  /** Where it leads: "It leads Studio's front". */
  says: string;
  choose: (featured: boolean) => void;
  busy?: boolean;
}) {
  const { editable } = useFlow();
  // To someone who may only read, most things are not featured, and it goes unsaid.
  if (!editable && !featured) return null;
  return (
    <FlowStanding
      value={featured ? "featured" : "not"}
      busy={busy}
      choices={[
        { value: "featured", label: "Featured", says, live: true },
        { value: "not", label: "Not featured", says: "Found among the others" },
      ]}
      choose={(next) => choose(next === "featured")}
    />
  );
}
