"use client";

import { HStack, Segmented, SegmentedItem } from "@ws/ui";
import { useEffect, useState, useTransition } from "react";
import { Failure } from "../../../components/failure";
import { tried } from "../../../lib/dashboard/refusals";
import { useEditAccess } from "./edit-access";

/**
 * A fact that is one of a few views of itself, chosen in the row as the system's segmented
 * control, standing where the row's value stands: it applies at once and holds while the save is
 * on its way, and goes back saying why
 * if the save fails. For a choice of two or three; a longer one is the dialog's list.
 */
export function SegmentedFact({
  label,
  value,
  options,
  editable: editableHere,
  save,
}: {
  label: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  editable: boolean;
  save: (next: string) => Promise<string | null>;
}) {
  // Read only where the viewer holds no grant for this part (`EditGate`).
  const access = useEditAccess();
  const editable = editableHere && access;
  const [shown, setShown] = useState(value);
  const [why, setWhy] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => {
    if (!pending) setShown(value);
  }, [value, pending]);
  const choose = (next: string) => {
    if (next === shown || !editable || pending) return;
    const prior = shown;
    setShown(next);
    setWhy("");
    start(async () => {
      const refused = await tried(save(next));
      if (refused) {
        setShown(prior);
        setWhy(refused);
      }
    });
  };
  return (
    <HStack spacing="xs" className="ms-auto">
      {/* Mounted while empty, so a refusal is announced when its text arrives. */}
      <Failure why={why} />
      <Segmented aria-label={label} disabled={!editable || pending}>
        {options.map((o) => (
          <SegmentedItem
            key={o.value}
            as="button"
            selected={shown === o.value}
            onClick={() => choose(o.value)}
          >
            {o.label}
          </SegmentedItem>
        ))}
      </Segmented>
    </HStack>
  );
}
