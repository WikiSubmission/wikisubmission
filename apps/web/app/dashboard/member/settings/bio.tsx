"use client";

import {
  AddGlyph,
  CardLink,
  EditGlyph,
  FieldDialog,
  HStack,
  Spacer,
  Text,
  TextArea,
  VStack,
} from "@ws/ui";
import { useState, useTransition } from "react";
import { tried } from "../../../../lib/dashboard/refusals";
import { setMember } from "../../_frame/member-actions";
import { BIO_MAX } from "../../_frame/member-fields";

/**
 * Your few words, as the Team page shows them on your card: a card of their own that reads them
 * as a paragraph, or says what they are for while there are none, the whole card the way to
 * change them, washed on hover with the edit glyph at its corner. The editor is a dialog with room
 * to write: the field grows as it fills, with a count of what is left.
 */
export function Bio({ id, value }: { id: string; value: string }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const left = BIO_MAX - draft.length;
  const begin = () => {
    setDraft(value);
    setWhy(null);
    setOpen(true);
  };
  const commit = () =>
    start(async () => {
      const failed = await tried(setMember(id, "bio", draft.trim()));
      setWhy(failed);
      if (!failed) setOpen(false);
    });
  return (
    <>
      <CardLink as="button" type="button" onClick={begin} className="hover-wash w-full text-start">
        <VStack spacing="xs">
          <HStack>
            <Text font="label">About you</Text>
            <Spacer />
            {value ? (
              <EditGlyph color="tertiary" aria-hidden />
            ) : (
              <AddGlyph color="tertiary" aria-hidden />
            )}
          </HStack>
          {value ? (
            <Text className="whitespace-pre-line">{value}</Text>
          ) : (
            <Text color="tertiary">A few words about you.</Text>
          )}
        </VStack>
      </CardLink>
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title="About you"
        onSave={commit}
        canSave={draft.trim() !== value && left >= 0}
        busy={pending}
        error={why}
      >
        <VStack spacing="sm">
          <TextArea
            aria-label="About you"
            data-autofocus
            rows={6}
            value={draft}
            maxLength={BIO_MAX}
            placeholder="A sentence or two: what you do here, where you are, how you came to your faith."
            disabled={pending}
            onChange={(e) => setDraft(e.target.value)}
            className="field-sizing-content min-h-figure-card"
          />
          <HStack>
            <Spacer />
            <Text font="caption" color={left < 50 ? "danger" : "tertiary"} className="tabular-nums">
              {left} left
            </Text>
          </HStack>
        </VStack>
      </FieldDialog>
    </>
  );
}
