"use client";

import {
  AddGlyph,
  EditGlyph,
  FieldDialog,
  GlyphButton,
  HStack,
  Input,
  Pill,
  Text,
  TextArea,
  VStack,
} from "@ws/ui";
import { useId, useState, useTransition } from "react";
import { tried } from "../../../../../lib/dashboard/refusals";
import { saveDay } from "../actions";
import type { QuranDay } from "../reads";

/**
 * One day's words: the theme over its verse and the reminder, Edited when a developer replaced
 * what the worker wrote, or Not written. A day that has not gone out opens all three in one dialog
 * for a developer, to replace the day or write one the worker did not.
 */
export function DayFact({ day, name }: { day: QuranDay; name: string }) {
  const shown = {
    theme: day.written?.theme ?? "",
    verse: day.written?.verse ?? "",
    heading: day.written?.heading ?? "",
    reminder: day.written?.reminder ?? "",
  };
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(shown);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = useId();
  const changed = (["theme", "verse", "heading", "reminder"] as const).some(
    (k) => draft[k].trim() !== shown[k],
  );
  const field = (which: keyof typeof shown, label: string, area = false) => (
    <VStack spacing="xs">
      <Text as="label" htmlFor={`${id}-${which}`} font="label">
        {label}
      </Text>
      {area ? (
        <TextArea
          id={`${id}-${which}`}
          value={draft[which]}
          maxLength={320}
          disabled={pending}
          onChange={(e) => setDraft({ ...draft, [which]: e.target.value })}
        />
      ) : (
        <Input
          id={`${id}-${which}`}
          data-autofocus={which === "theme" ? true : undefined}
          value={draft[which]}
          maxLength={which === "theme" ? 40 : which === "heading" ? 50 : 7}
          placeholder={which === "verse" ? "2:153" : undefined}
          disabled={pending}
          onChange={(e) => setDraft({ ...draft, [which]: e.target.value })}
        />
      )}
    </VStack>
  );
  return (
    <>
      {day.written ? (
        <span className="flex min-w-0 flex-col gap-xs">
          <HStack spacing="sm">
            <span className="min-w-0 truncate">{day.written.theme}</span>
            <Text as="span" font="caption" className="shrink-0 whitespace-nowrap">
              {day.written.verse}
            </Text>
            {day.written.edited ? (
              <Pill size="small" tone="accent">
                Edited
              </Pill>
            ) : null}
          </HStack>
          <Text as="span" font="caption">
            {day.written.text}
          </Text>
          <Text as="span" font="caption">
            {day.written.heading
              ? `${day.written.heading}: ${day.written.reminder}`
              : day.written.reminder}
          </Text>
        </span>
      ) : (
        <Text as="span" color="secondary">
          Not written
        </Text>
      )}
      {day.open ? (
        <>
          <GlyphButton
            aria-label={day.written ? `Change ${name}` : `Write ${name}`}
            className="records-edit ms-auto"
            onClick={() => {
              setDraft(shown);
              setWhy(null);
              setOpen(true);
            }}
          >
            {day.written ? <EditGlyph /> : <AddGlyph />}
          </GlyphButton>
          <FieldDialog
            open={open}
            onClose={() => setOpen(false)}
            title={name}
            note="The verse needs a note, which is its overview. Every device takes the change within a minute."
            onSave={() =>
              start(async () => {
                const failed = await tried(
                  saveDay(day.date, draft.theme, draft.verse, draft.heading, draft.reminder),
                );
                setWhy(failed);
                if (!failed) setOpen(false);
              })
            }
            canSave={changed}
            busy={pending}
            error={why}
          >
            <VStack spacing="md">
              {field("theme", "Theme")}
              {field("verse", "Verse")}
              {field("heading", "Reminder's title")}
              {field("reminder", "Reminder", true)}
            </VStack>
          </FieldDialog>
        </>
      ) : null}
    </>
  );
}
