"use client";

import { Button, FieldDialog, Input, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { SuggestField } from "../../../../../../components/suggest-field";
import { Labeled } from "../../../../_frame/compose";
import { useEditAccess } from "../../../../_frame/edit-access";
import { SectionAdd } from "../../../../_frame/section-add";
import { addMeetup, type WhereDraft } from "../../actions/meetups";
import {
  CHOOSE_WHERE,
  FRESH_TIME,
  type TimeDraft,
  timePatch,
  type WhenDraft,
  websiteKept,
  whenPatch,
} from "../../fields";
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
/** A link to join as the database holds one, for the dialog's own word before the save's. */
const LINK = /^https:\/\/[^\s"<>]+$/;

/**
 * Adds a gathering to the community, as the pill that adds a location stands: in the cutout
 * while there are none and beneath the table after. The dialog asks what makes one: its name, as
 * the community calls it (the names other gatherings use offered as it is typed); when, a date or
 * a repeat with what it needs; its time, on the clock or by the sun; where, one of the
 * community's locations or a new address Google resolves; the link to join where it meets
 * online; and its tags. Add makes it and opens its page, where the long notes are set. Only for
 * whoever may edit the community.
 */
export function AddMeetup({
  community,
  locations,
  names,
  tags: known,
  glyph = false,
}: {
  community: string;
  locations: ReadonlyArray<{ id: string; name: string }>;
  /** The names gatherings already use, most used first. */
  names: readonly string[];
  /** The tags gatherings already use, most used first. */
  tags: readonly string[];
  /** The plus at the end of a section's heading, in place of the pill. */
  glyph?: boolean;
}) {
  const router = useRouter();
  const editable = useEditAccess();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [when, setWhen] = useState<WhenDraft>(FRESH_WHEN);
  const [time, setTime] = useState<TimeDraft>(FRESH_TIME);
  const [link, setLink] = useState("");
  const [where, setWhere] = useState<WhereDraft>({ value: "", shown: "" });
  const [tags, setTags] = useState<string[]>([]);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = useId();
  if (!editable) return null;
  const begin = () => {
    setName("");
    setWhen(FRESH_WHEN);
    setTime(FRESH_TIME);
    setLink("");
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
  const url = websiteKept(link);
  const ready =
    Boolean(name.trim()) &&
    !("error" in whenPatch(when)) &&
    !("error" in timePatch(time)) &&
    (!url || LINK.test(url));
  return (
    <>
      {glyph ? (
        <SectionAdd label="Add a gathering" onClick={begin} />
      ) : (
        <Button onClick={begin}>Add a gathering</Button>
      )}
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
              time,
              url,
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
          <TimeFields value={time} onChange={setTime} disabled={pending} />
          <WhereField value={where} onChange={setWhere} locations={locations} disabled={pending} />
          <Labeled id={`${id}-link`} label="Link">
            <Input
              id={`${id}-link`}
              type="url"
              inputMode="url"
              autoComplete="off"
              maxLength={300}
              placeholder="https://, where it meets online"
              value={link}
              disabled={pending}
              onChange={(e) => setLink(e.target.value)}
            />
          </Labeled>
          <TagsField tags={tags} onChange={setTags} known={known} disabled={pending} />
        </VStack>
      </FieldDialog>
    </>
  );
}
