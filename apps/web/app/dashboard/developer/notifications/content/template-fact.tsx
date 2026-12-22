"use client";

import {
  fillFields,
  TEMPLATE_FIELDS,
  TEMPLATE_PARTS,
  type Template,
  type TemplateField,
  type TemplatePart,
  templateParts,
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
 * in one dialog: Title and Body; for a countdown, If due (the body once it is due); for a prayer,
 * Title if due; for the noon prayer, the Friday greeting. A button for
 * each field the stream may name, which puts it where the cursor was, what each is filled with,
 * and the notification as it would read, filled with examples, once due and on a Friday. Remove returns every
 * part to the defaults the code ships, after asking in a second dialog, since the admin's own
 * words are lost.
 */
export function TemplateFact({
  stream,
  name,
  own,
  defaults,
  fields,
  editable,
}: {
  stream: string;
  /** The stream's name, for the dialog. */
  name: string;
  /** The admin's own parts, each null or missing for the default. */
  own: Partial<Record<TemplatePart, string | null>>;
  /** The code's own; a part it has no words for is not offered. */
  defaults: Template;
  fields: readonly TemplateField[];
  editable: boolean;
}) {
  const parts = templateParts(defaults);
  const words = (read: (part: TemplatePart) => string | null | undefined) =>
    Object.fromEntries(
      (Object.keys(TEMPLATE_PARTS) as TemplatePart[]).map((p) => [p, read(p) ?? ""]),
    ) as Record<TemplatePart, string>;
  const base = words((p) => defaults[p]);
  const shown = words((p) => own[p] ?? defaults[p]);
  const edited = parts.some((p) => own[p]);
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
      const changes = words((p) => (next[p].trim() === base[p] ? "" : next[p]));
      const failed = await tried(saveTemplate(stream, changes));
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
  // As it will read: ahead of the event, once due, and on a Friday, for the parts it has.
  const read = (p: TemplatePart) => draft[p] || base[p];
  const previews = [{ of: "ahead", title: read("title"), body: read("body") }];
  if (parts.includes("due")) {
    const title = parts.includes("due_title") ? read("due_title") : read("title");
    previews.push({ of: "due", title, body: read("due") });
  }
  if (parts.includes("friday_greeting")) {
    const title = `${read("friday_greeting")} ${read("title")}`;
    previews.push({ of: "friday", title, body: read("body") });
  }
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
                {previews.map((p) => (
                  <span key={p.of} className="flex min-w-0 flex-col">
                    <Text as="span" font="subhead">
                      {fillFields(p.title, EXAMPLES)}
                    </Text>
                    <Text as="span" font="caption">
                      {fillFields(p.body, EXAMPLES)}
                    </Text>
                  </span>
                ))}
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
