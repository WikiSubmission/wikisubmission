"use client";

import { RELIGIONS, religionLabel } from "@ws/db";
import {
  Button,
  EditGlyph,
  EmptyState,
  Fact,
  Facts,
  FieldDialog,
  GlyphButton,
  Option,
  OptionList,
} from "@ws/ui";
import { type ReactNode, useState, useTransition } from "react";
import { setReligion } from "../../../../lib/auth/actions";
import { tried } from "../../../../lib/dashboard/refusals";
import { removeReligion } from "./actions";

/**
 * Your religion, in your own word. Until it is given, the empty cutout: Not given yet,
 * and the button that opens the choice. Once given, a fact with its edit glyph, and after it the
 * rows a religion opens (a Submitter's physical community). The choice is a dialog of the
 * religions; choosing one and saving gives it. Leaving Submitter says it takes you out of your community, since a community is a
 * Submitter's. Remove, at the leading end of the dialog's foot, asks first, then takes the religion
 * back and the community with it; kept, it returns to the choice.
 */
export function Religion({
  value,
  community,
  children,
}: {
  /** The religion given, by its key, or null. */
  value: string | null;
  /** The community you belong to, by name, which leaving Submitter leaves. */
  community: string | null;
  /** The rows after Religion: a Submitter's physical community. */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState(value ?? "");
  const [why, setWhy] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [pending, start] = useTransition();
  const begin = () => {
    setChoice(value ?? "");
    setWhy(null);
    setOpen(true);
  };
  const commit = () =>
    start(async () => {
      const failed = await tried(setReligion(choice));
      setWhy(failed);
      if (!failed) setOpen(false);
    });
  const remove = () =>
    start(async () => {
      const failed = await removeReligion().catch(() => "Not removed.");
      setWhy(failed);
      if (!failed) setRemoving(false);
    });
  const dialog = (
    <FieldDialog
      open={open}
      onClose={() => setOpen(false)}
      title="Your religion"
      note={
        community && choice && choice !== "submitter"
          ? `Leaving Submitter takes you out of ${community}.`
          : undefined
      }
      onSave={commit}
      canSave={Boolean(choice)}
      busy={pending}
      error={why}
      onRemove={
        value
          ? () => {
              setOpen(false);
              setWhy(null);
              setRemoving(true);
            }
          : undefined
      }
    >
      <OptionList aria-label="Religions">
        {RELIGIONS.map((r) => (
          <Option
            key={r.key}
            title={r.label}
            selected={choice === r.key}
            disabled={pending}
            onClick={() => setChoice(r.key)}
          />
        ))}
      </OptionList>
    </FieldDialog>
  );
  const confirm = (
    <FieldDialog
      open={removing}
      // Kept, the religion goes back to its editor, as a kept picture does.
      onClose={() => {
        setRemoving(false);
        setWhy(null);
        setOpen(true);
      }}
      title="Remove religion"
      note={
        community
          ? `Your religion is cleared, and you leave ${community}.`
          : "Your religion is cleared."
      }
      onSave={remove}
      destructive
      busy={pending}
      error={why}
      saveLabel="Remove"
    />
  );
  if (!value)
    return (
      <>
        <EmptyState action={<Button onClick={begin}>Choose your religion</Button>}>
          Not given yet
        </EmptyState>
        {dialog}
      </>
    );
  return (
    <>
      <Facts label="Religion">
        <Fact name="Religion">
          <span className="min-w-0 truncate">{religionLabel(value)}</span>
          <GlyphButton aria-label="Edit religion" className="records-edit ms-auto" onClick={begin}>
            <EditGlyph />
          </GlyphButton>
        </Fact>
        {children}
      </Facts>
      {dialog}
      {confirm}
    </>
  );
}
