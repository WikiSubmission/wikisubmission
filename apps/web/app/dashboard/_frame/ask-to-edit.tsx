"use client";

import { Button, FieldDialog, Pill, Select, TextArea } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { EDIT_REQUEST } from "../../../content/access";
import type { Area } from "../../../lib/communities/areas";
import { accessTitle, type Concern, type ScopeChoice } from "../../../lib/dashboard/contributions";
import { askToEdit } from "./contribution-actions";
import { useGateDepth } from "./edit-access";
import { TrailAside } from "./tool-panel";

/**
 * The way to edit what someone may only read, at the trailing end of the page's trail
 * where an editor finds the tool's Add: Request to edit, which opens a small card for an optional note (and,
 * where the part is a list of many areas or languages, the one asked for); once asked, a quiet
 * Requested until a developer decides. The trail's eye says the page is read only.
 */
export function AskToEdit({
  concern,
  scope,
  scopes,
  covering: named,
  part,
  asked,
  areas,
}: {
  concern: Concern;
  /** The area or the language this part is, where it is one; else chosen in the card. */
  scope: string | undefined;
  /** The choices where the scope is chosen in the card; empty for a concern granted whole. */
  scopes: ScopeChoice[];
  /** What the scope is called where the areas and languages cannot name it (one community). */
  covering?: string | undefined;
  /** What this part is, for the trail's eye: one record or scope ("Tucson"); none for a list. */
  part?: string | undefined;
  /** An open request for what this part covers. */
  asked: boolean;
  /** The areas of the world, which name a community's scope. */
  areas: readonly Area[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState(scope ?? scopes[0]?.id ?? "");
  const [note, setNote] = useState("");
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const covering = named ?? accessTitle(concern, scope ?? "", areas);
  const depth = useGateDepth();
  return (
    <TrailAside gate={{ depth, readOnly: true, concern, part, asks: true }}>
      {asked ? (
        <Pill>{EDIT_REQUEST.sent}</Pill>
      ) : (
        <Button variant="primary" onClick={() => setOpen(true)}>
          {EDIT_REQUEST.action}
        </Button>
      )}
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title={EDIT_REQUEST.action}
        note={scope === undefined && scopes.length ? CONCERN_NOTE : covering}
        busy={pending}
        error={why}
        saveLabel={EDIT_REQUEST.save}
        onSave={() =>
          start(async () => {
            const failed = await askToEdit(concern, scope ?? chosen, note).catch(
              () => EDIT_REQUEST.failed,
            );
            setWhy(failed);
            if (!failed) {
              setOpen(false);
              router.refresh();
            }
          })
        }
      >
        {scope === undefined && scopes.length ? (
          <Select
            aria-label="What to edit"
            value={chosen}
            onChange={(e) => setChosen(e.target.value)}
          >
            {scopes.map((s) => (
              <option key={s.id} value={s.id}>
                {accessTitle(concern, s.id, areas)}
              </option>
            ))}
          </Select>
        ) : null}
        <TextArea
          data-autofocus
          aria-label={EDIT_REQUEST.placeholder}
          placeholder={EDIT_REQUEST.placeholder}
          rows={3}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </FieldDialog>
    </TrailAside>
  );
}

/**
 * A part's access in the trail where no Request to edit stands: it shows nothing, but tells the eye
 * the concern and the part, and outranks a gate around it.
 */
export function GateMark({
  concern,
  part,
  readOnly,
}: {
  concern: Concern;
  part?: string | undefined;
  readOnly: boolean;
}) {
  const depth = useGateDepth();
  return <TrailAside gate={{ depth, readOnly, concern, part }}>{null}</TrailAside>;
}

const CONCERN_NOTE = "Choose the area or the language.";
