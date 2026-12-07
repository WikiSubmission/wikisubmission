"use client";

import { Switch } from "@ws/ui";
import { useEffect, useState, useTransition } from "react";
import { Failure } from "../../../components/failure";
import { tried } from "../../../lib/dashboard/refusals";
import { useEditAccess } from "./edit-access";

/**
 * A switch that saves the moment it turns, holding the new state while the save is on its way.
 * A save that fails goes back and says why in a toast, rather than reverting in silence; the row
 * never grows, and turning the switch again is the way to try again. `save` answers with what
 * went wrong, or null once it saved. A new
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
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    if (!pending) setShown(value);
  }, [value, pending]);
  const attempt = (next: boolean) => {
    setShown(next);
    setWhy(null);
    start(async () => {
      const failed = await tried(save(next));
      if (failed) {
        setShown(!next);
        setWhy(failed);
      }
    });
  };
  return (
    <span className="ms-auto inline-flex">
      <Switch
        destructive={destructive}
        aria-label={label}
        title={label}
        checked={shown}
        disabled={!editable || pending}
        onChange={attempt}
      />
      <Failure why={why} />
    </span>
  );
}
