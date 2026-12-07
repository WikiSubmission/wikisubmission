"use client";

import { Button, FieldDialog, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { SuggestField } from "../../../../../../components/suggest-field";
import { Labeled } from "../../../../_frame/compose";
import { useEditAccess } from "../../../../_frame/edit-access";
import { addMeetup, type WhereDraft } from "../../actions/meetups";
import { CHOOSE_WHERE, type WhenDraft, whenPatch } from "../../fields";
import {
  matching,
  TagsField,
  TimeFields,
  WhenFields,
  WhereField,
  whereReady,
} from "./gathering-fields";

const FRIDAY = "5";
const FRESH_WHEN: WhenDraft = {
  repeat: "weekly",
  weekday: FRIDAY,
  on_date: "",
  nth: "1",
  from_date: "",
};
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Adds a gathering to the community, as the pill that adds a location stands: in the cutout
 * while there are none and beneath the table after. The dialog asks what makes one: its name, as
 * the community calls it (the names other gatherings use offered as it is typed); when, a date or
 * a repeat with what it needs, and its times; where, one of the community's locations or a new
 * address Google resolves; and its tags. Add makes it and opens its page, where the long notes
 * are set. Only for whoever may edit the community.
 */
export function AddMeetup({
  community,
  locations,
  names,
  tags: known,
}: {
  community: string;
  locations: ReadonlyArray<{ id: string; name: string }>;
  /** The names gatherings already use, most used first. */
  names: readonly string[];
  /** The tags gatherings already use, most used first. */
  tags: readonly string[];
}) {
  const router = useRouter();
  const editable = useEditAccess();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [when, setWhen] = useState<WhenDraft>(FRESH_WHEN);
  const [clock, setClock] = useState({ starts: "13:00", ends: "" });
  const [where, setWhere] = useState<WhereDraft>({ value: "", shown: "" });
  const [tags, setTags] = useState<string[]>([]);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = useId();
  if (!editable) return null;
  const begin = () => {
    setName("");
    setWhen(FRESH_WHEN);
    setClock({ starts: "13:00", ends: "" });
    const [only] = locations;
    setWhere(
      locations.length === 1 && only
        ? { value: only.id, shown: only.name }
        : { value: "", shown: "" },
    );
    setTags([]);
    setWhy(null);
    setOpen(true);
  };
  const ready =
    Boolean(name.trim()) &&
    !("error" in whenPatch(when)) &&
    HHMM.test(clock.starts) &&
    (!clock.ends || HHMM.test(clock.ends));
  return (
    <>
      <Button onClick={begin}>Add a gathering</Button>
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Add a gathering"
        busy={pending}
        error={why}
        saveLabel="Add"
        canSave={ready}
        onSave={() =>
          start(async () => {
            // Words typed in Where and left are refused here, the reason in the dialog.
            if (!whereReady(where, locations)) return setWhy(CHOOSE_WHERE);
            const made = await addMeetup(community, {
              name,
              when,
              starts_at: clock.starts,
              ends_at: clock.ends,
              where,
              tags,
            }).catch(() => ({ error: "Not added. Try again." }));
            if ("error" in made) return setWhy(made.error);
            setOpen(false);
            router.push(made.href);
          })
        }
      >
        <VStack spacing="md">
          <Labeled id={`${id}-name`} label="Name">
            <SuggestField
              label="Name"
              value={name}
              shown={name}
              placeholder="Friday prayer, Study circle"
              disabled={pending}
              suggest={async (q) => matching(names, q).map((n) => ({ value: n, label: n }))}
              onChange={(next) => setName(next.shown)}
            />
          </Labeled>
          <WhenFields value={when} onChange={setWhen} disabled={pending} />
          <TimeFields
            starts={clock.starts}
            ends={clock.ends}
            onChange={setClock}
            disabled={pending}
          />
          <WhereField value={where} onChange={setWhere} locations={locations} disabled={pending} />
          <TagsField tags={tags} onChange={setTags} known={known} disabled={pending} />
        </VStack>
      </FieldDialog>
    </>
  );
}
