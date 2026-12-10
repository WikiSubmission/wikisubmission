"use client";

import {
  Chip,
  ClearButton,
  EditGlyph,
  FieldDialog,
  GlyphButton,
  Grid,
  HStack,
  Input,
  Option,
  OptionList,
  Segmented,
  SegmentedItem,
  Select,
  Text,
  UI_COPY,
  VStack,
} from "@ws/ui";
import { type ReactNode, useId, useState, useTransition } from "react";
import { SuggestField } from "../../../../../../components/suggest-field";
import {
  NTHS,
  REPEATS,
  SUN_OFFSET_MAX,
  SUNS,
  WEEKDAYS,
} from "../../../../../../lib/communities/time";
import { tried } from "../../../../../../lib/dashboard/refusals";
import type { Suggested } from "../../../../../../lib/suggested";
import { Labeled } from "../../../../_frame/compose";
import { useEditAccess } from "../../../../_frame/edit-access";
import { suggestAddresses } from "../../actions/locations";
import type { WhereDraft } from "../../actions/meetups";
import { isChosenAddress, TAG_MAX, type TimeDraft, tagKept, type WhenDraft } from "../../fields";

/** The matches in a list in hand for what is typed, the ones that start with it first. */
export function matching(words: readonly string[], typed: string, without: readonly string[] = []) {
  const q = typed.trim().toLowerCase();
  const taken = new Set(without.map((w) => w.toLowerCase()));
  const open = words.filter((w) => !taken.has(w.toLowerCase()));
  if (!q) return [];
  const starts = open.filter((w) => w.toLowerCase().startsWith(q));
  const within = open.filter((w) => !w.toLowerCase().startsWith(q) && w.toLowerCase().includes(q));
  return [...starts, ...within].filter((w) => w.toLowerCase() !== q).slice(0, 6);
}

const DAYS = WEEKDAYS.map((day, i) => (
  <option key={day} value={String(i)}>
    {day}
  </option>
));

/**
 * When a gathering falls: how it repeats, as a segmented choice (Once, Daily, Weekly, Biweekly,
 * Monthly), then what that repeat needs: the date; nothing for every day; the day of
 * the week; the first date, which gives the day; or which of the month's weekdays (First to
 * Fourth, or Last) and the day.
 */
export function WhenFields({
  value: w,
  onChange,
  disabled = false,
}: {
  value: WhenDraft;
  onChange: (next: WhenDraft) => void;
  disabled?: boolean;
}) {
  const set = (patch: Partial<WhenDraft>) => onChange({ ...w, ...patch });
  const id = useId();
  return (
    <VStack spacing="sm">
      <Segmented aria-label="Repeats" disabled={disabled} className="self-start">
        {REPEATS.map((r) => (
          <SegmentedItem
            key={r.value}
            as="button"
            selected={w.repeat === r.value}
            onClick={() => set({ repeat: r.value })}
          >
            {r.label}
          </SegmentedItem>
        ))}
      </Segmented>
      {w.repeat === "daily" ? null : w.repeat === "once" ? (
        <Labeled id={`${id}-date`} label="Date">
          <Input
            id={`${id}-date`}
            type="date"
            value={w.on_date}
            disabled={disabled}
            onChange={(e) => set({ on_date: e.target.value })}
          />
        </Labeled>
      ) : w.repeat === "fortnightly" ? (
        <Labeled id={`${id}-first`} label="First date">
          <Input
            id={`${id}-first`}
            type="date"
            value={w.from_date}
            disabled={disabled}
            onChange={(e) => set({ from_date: e.target.value })}
          />
        </Labeled>
      ) : w.repeat === "monthly" ? (
        <HStack spacing="xs" wrap>
          <Select
            aria-label="Which"
            value={w.nth}
            disabled={disabled}
            onChange={(e) => set({ nth: e.target.value })}
          >
            {NTHS.map((n) => (
              <option key={n.value} value={String(n.value)}>
                {n.label}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Day"
            value={w.weekday}
            disabled={disabled}
            onChange={(e) => set({ weekday: e.target.value })}
          >
            {DAYS}
          </Select>
          <Text as="span" color="secondary" className="self-center">
            of the month
          </Text>
        </HStack>
      ) : (
        <Select
          aria-label="Day"
          value={w.weekday}
          disabled={disabled}
          onChange={(e) => set({ weekday: e.target.value })}
          className="self-start"
        >
          {DAYS}
        </Select>
      )}
    </VStack>
  );
}

/**
 * A gathering's time: whether it starts on the clock or by the sun, as a segmented choice (Clock,
 * Sunrise, Sunset), then what that needs. On the clock, the start and the optional end side by
 * side, the end with a clear back to none. By the sun, how many minutes before or after the
 * event at the community's place, which each day's time is worked out from.
 */
export function TimeFields({
  value: t,
  onChange,
  disabled = false,
}: {
  value: TimeDraft;
  onChange: (next: TimeDraft) => void;
  disabled?: boolean;
}) {
  const set = (patch: Partial<TimeDraft>) => onChange({ ...t, ...patch });
  const id = useId();
  const sun = SUNS.find((x) => x.value === t.by);
  return (
    <VStack spacing="sm">
      <Segmented aria-label="Starts" disabled={disabled} className="self-start">
        <SegmentedItem as="button" selected={!sun} onClick={() => set({ by: "clock" })}>
          Clock
        </SegmentedItem>
        {SUNS.map((x) => (
          <SegmentedItem
            key={x.value}
            as="button"
            selected={t.by === x.value}
            onClick={() => set({ by: x.value })}
          >
            {x.label}
          </SegmentedItem>
        ))}
      </Segmented>
      {sun ? (
        <HStack spacing="xs" alignment="bottom" wrap>
          <Labeled id={`${id}-minutes`} label="Minutes">
            <Input
              id={`${id}-minutes`}
              type="number"
              inputMode="numeric"
              min={0}
              max={SUN_OFFSET_MAX}
              step={5}
              required
              value={t.minutes}
              disabled={disabled}
              onChange={(e) => set({ minutes: e.target.value })}
            />
          </Labeled>
          <Select
            aria-label="Before or after"
            value={t.side}
            disabled={disabled}
            onChange={(e) => set({ side: e.target.value })}
          >
            <option value="before">before</option>
            <option value="after">after</option>
          </Select>
          {/* Level with the fields it completes: "60 minutes before sunrise". */}
          <div className="flex h-hit items-center">
            <Text as="span" color="secondary">
              {sun.label.toLowerCase()}
            </Text>
          </div>
        </HStack>
      ) : (
        // Two equal columns, start and end, as a form sets a range: a time field's own width
        // (Safari's is wide) never pushes one over the other.
        <Grid cols={2} base={2} spacing="sm" alignment="bottom">
          <Labeled id={`${id}-starts`} label="Starts">
            <Input
              id={`${id}-starts`}
              type="time"
              required
              value={t.starts}
              disabled={disabled}
              onChange={(e) => set({ starts: e.target.value })}
            />
          </Labeled>
          {/* A time field cannot be emptied once set (Safari's Reset puts back what it opened on),
              so the end has its own clear beside it, back to no end. */}
          <HStack spacing="xs" alignment="bottom" className="min-w-0">
            <div className="min-w-0 flex-1">
              <Labeled id={`${id}-ends`} label="Ends">
                <Input
                  id={`${id}-ends`}
                  type="time"
                  value={t.ends}
                  disabled={disabled}
                  onChange={(e) => set({ ends: e.target.value })}
                />
              </Labeled>
            </div>
            {/* Level with the field it clears, beside the name above it. */}
            <div className="flex h-hit items-center">
              <ClearButton
                shown={Boolean(t.ends) && !disabled}
                aria-label="No end"
                onClick={() => set({ ends: "" })}
              />
            </div>
          </HStack>
        </Grid>
      )}
    </VStack>
  );
}

/**
 * Whether a Where field can be saved: empty (no place), one of the community's locations, or an
 * address Google suggested, never words typed and left.
 */
export const whereReady = (w: WhereDraft, locations: ReadonlyArray<{ id: string }>) =>
  !w.shown.trim() || locations.some((l) => l.id === w.value) || isChosenAddress(w.value);

/**
 * Where a gathering is: a field typed into, offering the community's locations that match (or
 * every one of them while it is empty) and, past them, the addresses Google resolves from what is
 * typed. A location chosen is linked by its id; an address chosen makes a new location for the
 * community on save, resolved to its coordinates. Words typed and left are refused on save, the
 * reason in the dialog. Empty, the gathering has no place.
 */
export function WhereField({
  value,
  onChange,
  locations,
  disabled = false,
}: {
  value: WhereDraft;
  onChange: (next: WhereDraft) => void;
  locations: ReadonlyArray<{ id: string; name: string }>;
  disabled?: boolean;
}) {
  const own = (q: string): Suggested[] =>
    locations
      .filter((l) => l.name.toLowerCase().includes(q.trim().toLowerCase()))
      .slice(0, 5)
      .map((l) => ({ value: l.id, label: l.name }));
  return (
    <VStack spacing="xs">
      <SuggestField
        label="Where"
        value={value.value}
        shown={value.shown}
        placeholder="A location, or a new address"
        disabled={disabled}
        suggest={async (q) => {
          const mine = own(q);
          const more = await suggestAddresses(q).catch(() => []);
          return [...mine, ...more].slice(0, 8);
        }}
        onChange={onChange}
      />
      {/* While nothing is typed, the community's own places are a press away. */}
      {!value.shown.trim() && locations.length ? (
        <OptionList aria-label="The community's locations">
          {locations.map((l) => (
            <Option
              key={l.id}
              title={l.name}
              disabled={disabled}
              onClick={() => onChange({ value: l.id, shown: l.name })}
            />
          ))}
        </OptionList>
      ) : null}
    </VStack>
  );
}

/**
 * A gathering's tags as chips, each with its cross, and a field that adds one on Enter or a
 * comma, offering the tags other gatherings use as it is typed. At most eight.
 */
export function TagsField({
  tags,
  onChange,
  known,
  disabled = false,
}: {
  tags: readonly string[];
  onChange: (next: string[]) => void;
  /** The tags gatherings already use, most used first. */
  known: readonly string[];
  disabled?: boolean;
}) {
  const [typed, setTyped] = useState("");
  const full = tags.length >= TAG_MAX;
  const add = (raw: string) => {
    const tag = tagKept(raw).slice(0, 30);
    setTyped("");
    if (!tag || full || tags.some((t) => t.toLowerCase() === tag.toLowerCase())) return;
    onChange([...tags, tag]);
  };
  const found = matching(known, typed, tags);
  return (
    <VStack spacing="xs">
      {tags.length ? (
        <HStack spacing="xs" wrap>
          {tags.map((t) => (
            <Chip
              key={t}
              disabled={disabled}
              dismissLabel={`Remove ${t}`}
              onDismiss={() => onChange(tags.filter((x) => x !== t))}
            >
              {t}
            </Chip>
          ))}
        </HStack>
      ) : null}
      {full ? null : (
        <Input
          aria-label="Add a tag"
          placeholder="Add a tag"
          value={typed}
          maxLength={30}
          disabled={disabled}
          autoComplete="off"
          onChange={(e) => {
            const next = e.target.value;
            if (next.includes(",")) add(next.replace(/,/g, ""));
            else setTyped(next);
          }}
          onKeyDown={(e) => {
            // Enter adds what is typed rather than saving the dialog; with nothing typed it saves.
            if (e.key === "Enter" && typed.trim()) {
              e.preventDefault();
              add(typed);
            }
          }}
        />
      )}
      {found.length && !full ? (
        <HStack spacing="xs" wrap aria-label="Tags in use">
          {found.map((t) => (
            <Chip key={t} size="small" disabled={disabled} onClick={() => add(t)}>
              {t}
            </Chip>
          ))}
        </HStack>
      ) : null}
    </VStack>
  );
}

/**
 * A fact edited in a dialog of more than one field (when a gathering falls, where, its tags): its
 * value as any fact's, the pencil at the row's trailing end opening the dialog, as an editable
 * fact's does. `begin` sets the fields to what is saved; `save` answers with what went wrong, or
 * null, and the dialog closes on a save.
 */
export function DialogFact({
  label,
  shown,
  begin,
  save,
  canSave,
  children,
}: {
  label: string;
  /** The value as the row reads it; empty reads `None` in the secondary ink. */
  shown: string;
  begin: () => void;
  save: () => Promise<string | null>;
  canSave: boolean;
  children: (busy: boolean) => ReactNode;
}) {
  const editable = useEditAccess();
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      {shown ? (
        <span className="min-w-0 text-pretty break-words">{shown}</span>
      ) : (
        <Text as="span" font="subhead" color="secondary" className="min-w-0">
          None
        </Text>
      )}
      {editable ? (
        <>
          <GlyphButton
            aria-label={`${UI_COPY.edit} ${label.toLowerCase()}`}
            className="records-edit ms-auto"
            onClick={() => {
              begin();
              setWhy(null);
              setOpen(true);
            }}
          >
            <EditGlyph />
          </GlyphButton>
          <FieldDialog
            open={open}
            onClose={() => setOpen(false)}
            title={label}
            onSave={() =>
              start(async () => {
                const failed = await tried(save());
                setWhy(failed);
                if (!failed) setOpen(false);
              })
            }
            canSave={canSave}
            busy={pending}
            error={why}
          >
            {children(pending)}
          </FieldDialog>
        </>
      ) : null}
    </>
  );
}
