"use client";

import { Button, InfoGlyph, Sheet, Text, TextButton, VStack } from "@ws/ui";
import { useState, useTransition } from "react";
import { Failure } from "../../components/failure";
import { MIDPOINT } from "../../content/practices";
import { Module } from "./prayer-times";

/**
 * The afternoon at the midpoint (`MIDPOINT_PREFERENCE`), as the app sets it out: a quiet card among
 * the prayer times' own naming the method in use, the standard one until the midpoint is chosen,
 * opening a sheet that says how it works, with the one action that turns
 * it on or back off. A few prefer it, so it is off until chosen.
 */
export function MidpointCard({ on, onOpen }: { on: boolean; onOpen: () => void }) {
  return (
    <Module name={MIDPOINT.card} onClick={onOpen}>
      {on ? MIDPOINT.on : MIDPOINT.off}
    </Module>
  );
}

/** Under the city while the midpoint is in use: a quiet line, and its glyph opens the sheet. */
export function MidpointLine({ onOpen }: { onOpen: () => void }) {
  return (
    <Text font="caption" className="flex items-center gap-xs">
      {MIDPOINT.using}
      <TextButton font="caption" aria-label={MIDPOINT.title} onClick={onOpen}>
        <InfoGlyph aria-hidden />
      </TextButton>
    </Text>
  );
}

export function MidpointSheet({
  open,
  onClose,
  on,
  onChange,
}: {
  open: boolean;
  onClose: () => void;
  on: boolean;
  /** Keeps the choice; a message when it could not. */
  onChange: (on: boolean) => Promise<string | null>;
}) {
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const turn = () =>
    start(async () => {
      const failed = await onChange(!on);
      setWhy(failed);
      if (!failed) onClose();
    });
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={MIDPOINT.title}
      footer={
        <VStack spacing="xs">
          <Button variant={on ? "bordered" : "primary"} disabled={pending} onClick={turn}>
            {on ? MIDPOINT.turnOff : MIDPOINT.turnOn}
          </Button>
          {why ? <Failure why={why} /> : null}
        </VStack>
      }
    >
      <VStack spacing="md">
        <Text>{MIDPOINT.how}</Text>
        <Text font="caption">{MIDPOINT.difference}</Text>
      </VStack>
    </Sheet>
  );
}
