"use client";

import { MAX_AI_PROMPT } from "@ws/db/contract";
import {
  Button,
  Disclosure,
  FieldDialog,
  HStack,
  Pill,
  Text,
  TextArea,
  useToast,
  VStack,
} from "@ws/ui";
import { type ReactNode, useEffect, useState, useTransition } from "react";
import { Failure } from "../../../../../components/failure";
import { tried } from "../../../../../lib/dashboard/refusals";
import { saveAiPrompt } from "./prompt-actions";

/**
 * One prompt's text, saved on its own, as a row of the page's DisclosureGroup. Its edits go to
 * content_changes like any content. A prompt with no row yet, or an empty one, shows the default
 * the code ships; one with no row reads only, since there is nothing here to save it to. A save
 * that is refused says why in a toast, such as a prompt over the length kept or one someone else
 * saved since this page read it. Use default asks first, since it throws away the edited words.
 * Only an admin edits; anyone else reads it.
 */
export function PromptEditor({
  id,
  title,
  note,
  fallback,
  body,
  changed,
  stamp,
  editable,
}: {
  id: string;
  title: string;
  note: string;
  /** The default the code ships, in force while the row is missing or empty. */
  fallback: string;
  /** The row's words, or null with no row. */
  body: string | null;
  /** When the row last changed, or null with no row. */
  changed: ReactNode;
  /** The row's updated_at as read, which a save sends back so a newer save is not overwritten. */
  stamp: string | null;
  /** Whether the viewer may save it, as the tool's `changes` says. */
  editable: boolean;
}) {
  const inForce = body?.trim() || fallback;
  const [text, setText] = useState(inForce);
  // A save refreshes the page with the words now in force; the row stays open and takes them.
  useEffect(() => setText(inForce), [inForce]);
  const [why, setWhy] = useState("");
  const [asking, setAsking] = useState(false);
  const [saving, start] = useTransition();
  const { toast, show } = useToast();
  const edited = text.trim() !== inForce.trim();
  const custom = Boolean(body?.trim());
  // A prompt with no row has nowhere to save; it reads as the default.
  const savable = editable && stamp !== null;
  const save = (words: string, done: string) =>
    start(async () => {
      setWhy("");
      const refused = await tried(saveAiPrompt(id, words, stamp));
      setAsking(false);
      if (refused) setWhy(refused);
      else show(done);
    });
  return (
    <Disclosure
      summary={
        <VStack spacing="xs">
          <HStack spacing="sm">
            <Text as="h3" id={`prompt-${id}`} font="label">
              {title}
            </Text>
            {custom ? <Pill size="small">Edited</Pill> : null}
          </HStack>
          <Text font="caption">{note}</Text>
        </VStack>
      }
    >
      <VStack as="section" aria-labelledby={`prompt-${id}`} spacing="sm">
        <TextArea
          aria-label={title}
          rows={id === "system" ? 18 : 6}
          maxLength={MAX_AI_PROMPT}
          readOnly={!savable}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {savable ? (
          <HStack wrap>
            <Button
              variant="primary"
              disabled={!edited || saving}
              onClick={() => save(text, "Saved")}
            >
              Save
            </Button>
            <Button disabled={!edited || saving} onClick={() => setText(inForce)}>
              Cancel
            </Button>
            {custom ? (
              <Button disabled={saving} onClick={() => setAsking(true)}>
                Use default
              </Button>
            ) : null}
          </HStack>
        ) : null}
        {custom ? <Text font="caption">Changed {changed}.</Text> : null}
        <FieldDialog
          open={asking}
          onClose={() => setAsking(false)}
          title="Use default"
          note="The edited words are replaced by the default the code ships."
          destructive
          busy={saving}
          saveLabel="Use default"
          onSave={() => save("", "Default in use")}
        />
        <Failure why={why} />
        {toast}
      </VStack>
    </Disclosure>
  );
}
