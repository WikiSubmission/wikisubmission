"use client";

import {
  fillFields,
  TEMPLATE_FIELDS,
  TEMPLATE_PARTS,
  type TemplateField,
  type TemplatePart,
} from "@ws/db/contract";
import {
  Button,
  EditGlyph,
  FieldDialog,
  GlyphButton,
  HStack,
  Input,
  Pill,
  Text,
  UI_COPY,
  VStack,
} from "@ws/ui";
import { useId, useRef, useState, useTransition } from "react";
import { tried } from "../../../../../lib/dashboard/refusals";
import { saveTemplate } from "../actions";

/** Each field filled with its example, for the preview. */
const EXAMPLES = Object.fromEntries(
  Object.entries(TEMPLATE_FIELDS).map(([field, f]) => [field, f.example]),
);

/**
 * One stream's notification as it goes out: the title over the body, close as a notification
 * sets them, Edited when an admin's own is in force. For an admin, the edit glyph opens its parts
 * in one dialog: Title, Body and, for a countdown, If due (the body once it is due); a button for
 * each field the stream may name, which puts it where the cursor was, what each is filled with,
 * and the notification as it would read, filled with examples, and once due. Remove returns every
 * part to the defaults the code ships, after asking in a second dialog, since the admin's own
 * words are lost.
 */
export function TemplateFact({
  stream,
  name,
  title,
  body,
  due,
  defaults,
  fields,
  editable,
}: {
  stream: string;
  /** The stream's name, for the dialog. */
  name: string;
  /** The admin's own, or null for the default. */
  title: string | null;
  body: string | null;
  due: string | null;
  /** The code's own; a stream that counts to nothing has no If due. */
  defaults: { title: string; body: string; due: string | null };
  fields: readonly TemplateField[];
  editable: boolean;
}) {
  const counts = defaults.due !== null;
  const parts: TemplatePart[] = counts ? ["title", "body", "due"] : ["title", "body"];
  const base = { title: defaults.title, body: defaults.body, due: defaults.due ?? "" };
  const shown = {
    title: title ?? base.title,
    body: body ?? base.body,
    due: due ?? base.due,
  };
  const edited = Boolean(title || body || due);
  const [open, setOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [draft, setDraft] = useState(shown);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = useId();
  // Where the cursor last was, in which part, so a field's button puts it there.
  const cursor = useRef<{ part: TemplatePart; start: number | null; end: number | null }>({
    part: "body",
    start: null,
    end: null,
  });
  const save = (next: typeof shown) =>
    start(async () => {
      // A part that reads as its default is kept as the default, not as an admin's copy of it.
      const own = (part: TemplatePart) => (next[part].trim() === base[part] ? "" : next[part]);
      const failed = await tried(saveTemplate(stream, own("title"), own("body"), own("due")));
      setWhy(failed);
      // A refused reset says why in the edit dialog beneath, which stays open.
      setResetting(false);
      if (!failed) setOpen(false);
    });
  const insert = (field: TemplateField) => {
    const { part } = cursor.current;
    const text = draft[part];
    const at = cursor.current.start ?? text.length;
    const end = cursor.current.end ?? at;
    const token = `{${field}}`;
    const next = at + token.length;
    cursor.current = { part, start: next, end: next };
    setDraft({ ...draft, [part]: text.slice(0, at) + token + text.slice(end) });
    requestAnimationFrame(() => {
      const input = document.getElementById(`${id}-${part}`) as HTMLInputElement | null;
      input?.focus();
      input?.setSelectionRange(next, next);
    });
  };
  const changed = parts.some((p) => draft[p].trim() !== shown[p]);
  const part = (which: TemplatePart) => (
    <VStack key={which} spacing="xs">
      <Text as="label" htmlFor={`${id}-${which}`} font="label">
        {TEMPLATE_PARTS[which].name}
      </Text>
      <Input
        id={`${id}-${which}`}
        data-autofocus={which === "title" ? true : undefined}
        value={draft[which]}
        maxLength={TEMPLATE_PARTS[which].most}
        placeholder={base[which]}
        disabled={pending}
        onSelect={(e) => {
          cursor.current = {
            part: which,
            start: e.currentTarget.selectionStart,
            end: e.currentTarget.selectionEnd,
          };
        }}
        onChange={(e) => setDraft({ ...draft, [which]: e.target.value })}
      />
    </VStack>
  );
  return (
    <>
      <span className="flex min-w-0 flex-col">
        <HStack spacing="sm" wrap>
          <span className="min-w-0 break-words">{shown.title}</span>
          {edited ? <Pill size="small">Edited</Pill> : null}
        </HStack>
        <Text as="span" font="caption" className="break-words">
          {shown.body}
        </Text>
      </span>
      {editable ? (
        <>
          <GlyphButton
            aria-label={`${UI_COPY.edit} ${name.toLowerCase()}`}
            className="records-edit ms-auto"
            onClick={() => {
              setDraft(shown);
              setWhy(null);
              setOpen(true);
            }}
          >
            <EditGlyph />
          </GlyphButton>
          <FieldDialog
            open={open}
            onClose={() => setOpen(false)}
            title={name}
            onSave={() => save(draft)}
            canSave={changed}
            busy={pending}
            error={why}
            onRemove={edited ? () => setResetting(true) : undefined}
          >
            <VStack spacing="md">
              {parts.map(part)}
              <VStack spacing="xs">
                <HStack spacing="xs" wrap>
                  {fields.map((field) => (
                    <Button
                      key={field}
                      size="small"
                      disabled={pending}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => insert(field)}
                    >
                      {`{${field}}`}
                    </Button>
                  ))}
                </HStack>
                <VStack spacing="xs">
                  {fields.map((field) => (
                    <Text key={field} font="caption">
                      <Text as="span" font="caption" color="primary">{`{${field}}`}</Text>{" "}
                      {TEMPLATE_FIELDS[field].means}, as {TEMPLATE_FIELDS[field].example}.
                    </Text>
                  ))}
                </VStack>
              </VStack>
              <VStack spacing="xs" aria-live="polite">
                <Text font="label">Preview</Text>
                <span className="flex min-w-0 flex-col">
                  <Text as="span" font="subhead">
                    {fillFields(draft.title || base.title, EXAMPLES)}
                  </Text>
                  <Text as="span" font="caption">
                    {fillFields(draft.body || base.body, EXAMPLES)}
                  </Text>
                </span>
                {counts ? (
                  <span className="flex min-w-0 flex-col">
                    <Text as="span" font="subhead">
                      {fillFields(draft.title || base.title, EXAMPLES)}
                    </Text>
                    <Text as="span" font="caption">
                      {fillFields(draft.due || base.due, EXAMPLES)}
                    </Text>
                  </span>
                ) : null}
              </VStack>
            </VStack>
          </FieldDialog>
          <FieldDialog
            open={resetting}
            onClose={() => setResetting(false)}
            title="Use the default"
            note={`${name} goes back to the words the code ships, and the edited ones are lost.`}
            onSave={() => save(base)}
            destructive
            busy={pending}
            saveLabel="Use default"
          />
        </>
      ) : null}
    </>
  );
}
