"use client";

import { MAX_AI_PROMPT } from "@ws/db/contract";
import { Button, Disclosure, HStack, Pill, Text, TextArea, VStack } from "@ws/ui";
import { type ReactNode, useState, useTransition } from "react";
import { tried } from "../../../../../lib/dashboard/refusals";
import { saveAiPrompt } from "./prompt-actions";

/**
 * One prompt's text, saved on its own. Its edits go to content_changes like any content. A
 * prompt with no row yet, or an empty one, shows the default the code ships and says so; a save
 * that is refused says why, such as a prompt over the length kept or one someone else saved
 * since this page read it. Use the default empties an edited prompt's row, which puts the code's
 * default back in force. Only an admin edits; anyone else reads it.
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
  const [state, setState] = useState<"" | "saved" | "failed">("");
  const [why, setWhy] = useState("");
  const [saving, start] = useTransition();
  const edited = text.trim() !== inForce.trim();
  const custom = Boolean(body?.trim());
  const standing = custom ? <>Changed {changed}.</> : "The default the code ships.";
  const save = (words: string) =>
    start(async () => {
      const refused = await tried(saveAiPrompt(id, words, stamp));
      setWhy(refused ?? "");
      setState(refused ? "failed" : "saved");
    });
  return (
    <Disclosure
      className="rounded-card border border-hairline-1 px-md"
      summaryClassName="py-sm"
      summary={
        <VStack spacing="xs">
          <HStack spacing="sm">
            <Text as="h3" id={`prompt-${id}`} font="label">
              {title}
            </Text>
            {custom ? (
              <Pill size="small" tone="accent">
                Edited
              </Pill>
            ) : (
              <Pill size="small">Default</Pill>
            )}
          </HStack>
          <Text font="caption">{note}</Text>
        </VStack>
      }
    >
      <VStack as="section" aria-labelledby={`prompt-${id}`} spacing="sm" className="pb-md">
        <TextArea
          aria-label={title}
          rows={id === "system" ? 18 : 6}
          maxLength={MAX_AI_PROMPT}
          readOnly={!editable}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setState("");
          }}
        />
        <HStack wrap>
          {editable && edited ? (
            <>
              <Button variant="primary" disabled={saving} onClick={() => save(text)}>
                {saving ? "Saving" : "Save"}
              </Button>
              <Button disabled={saving} onClick={() => setText(inForce)}>
                Undo
              </Button>
            </>
          ) : null}
          {editable && custom ? (
            <Button disabled={saving} onClick={() => save("")}>
              Use the default
            </Button>
          ) : null}
          <Text
            as="span"
            font="caption"
            color={state === "failed" ? "danger" : "tertiary"}
            aria-live="polite"
          >
            {state === "failed" ? why : state === "saved" ? "Saved" : standing}
          </Text>
        </HStack>
      </VStack>
    </Disclosure>
  );
}
