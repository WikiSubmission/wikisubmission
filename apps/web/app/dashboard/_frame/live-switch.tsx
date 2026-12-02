"use client";

import { Switch, Text, TextButton, VStack } from "@ws/ui";
import { useEffect, useState, useTransition } from "react";
import { TRY_AGAIN } from "../../../content/errors";
import { tried } from "../../../lib/dashboard/refusals";
import { useEditAccess } from "./edit-access";

/**
 * A switch that saves the moment it turns, holding the new state while the save is on its way.
 * A save that fails goes back and says why beneath the switch, with the way to try again, rather
 * than reverting in silence. The message wraps at a section figure's width, so a long one never
 * takes the row from the setting's name, which beside a line kept whole shrank to a letter a line
 * on a phone. `save` answers with what went wrong, or null once it saved. A new
 * `value` from the server (a refresh, or the same switch turned elsewhere) moves it once no save
 * is on its way.
 */
export function LiveSwitch({
  label,
  value,
  editable: editableHere,
  save,
  destructive = false,
}: {
  label: string;
  value: boolean;
  editable: boolean;
  save: (next: boolean) => Promise<string | null>;
  /** On stops something (a pause): the switch takes the danger fill while on. */
  destructive?: boolean;
}) {
  // Read only where the viewer holds no grant for this part (`EditGate`).
  const access = useEditAccess();
  const editable = editableHere && access;
  const [shown, setShown] = useState(value);
  const [failed, setFailed] = useState<{ next: boolean; why: string } | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    if (!pending) setShown(value);
  }, [value, pending]);
  const attempt = (next: boolean) => {
    setShown(next);
    setFailed(null);
    start(async () => {
      const why = await tried(save(next));
      if (why) {
        setShown(!next);
        setFailed({ next, why });
      }
    });
  };
  return (
    <VStack alignment="trailing" spacing="xs" className="ms-auto">
      <Switch
        destructive={destructive}
        aria-label={label}
        title={label}
        checked={shown}
        disabled={!editable || pending}
        onChange={attempt}
      />
      {failed ? (
        <Text
          as="span"
          font="caption"
          color="danger"
          aria-live="polite"
          className="w-figure-section text-pretty text-end whitespace-normal"
        >
          {failed.why}{" "}
          <TextButton font="caption" disabled={pending} onClick={() => attempt(failed.next)}>
            {TRY_AGAIN}
          </TextButton>
        </Text>
      ) : null}
    </VStack>
  );
}
