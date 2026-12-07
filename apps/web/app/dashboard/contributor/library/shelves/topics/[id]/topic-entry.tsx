"use client";

import type { Row } from "@ws/db";
import { Button, EmptyState, Fact, Facts, FieldDialog, TextArea } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { plural } from "../../../../../../../lib/format";
import { EditableFact } from "../../../../../_frame/editable-fact";
import { SegmentedFact } from "../../../../../_frame/segmented-fact";
import { saveTopicEntry, setTopicEntryState } from "../../../actions/topics";

const STATES = [
  { value: "proposed", label: "Proposed" },
  { value: "approved", label: "Approved" },
  { value: "retired", label: "Retired" },
] as const;

/**
 * A topic's entry on its sheet: the words, which an admin changes in the field dialog (a change
 * returns it to proposed, to be read again), its state as one segmented choice an admin sets,
 * and who wrote it, SubmissionAI from how many positions or an editor. A topic with none yet is
 * the empty cutout, with the way to write one by hand for an admin; `pnpm db ai:write entries`
 * writes the rest as proposed.
 */
export function TopicEntry({
  topic,
  entry,
  admin,
}: {
  topic: string;
  entry: Row<"ai_topic_entries"> | null;
  admin: boolean;
}) {
  const router = useRouter();
  const save = async (next: string) => {
    const why = await saveTopicEntry(topic, next);
    if (!why) router.refresh();
    return why;
  };
  if (!entry)
    return (
      <EmptyState action={admin ? <WriteEntry save={save} /> : undefined}>No entry yet.</EmptyState>
    );
  return (
    <Facts label="Entry">
      <EditableFact
        label="Entry"
        value={entry.entry}
        editable={admin}
        field={{ kind: "paragraph", maxLength: 8000 }}
        save={save}
      />
      <SegmentedFact
        label="State"
        value={entry.state}
        options={STATES}
        editable={admin}
        save={async (next) => {
          const why = await setTopicEntryState(topic, entry.revision, next);
          if (!why) router.refresh();
          return why;
        }}
      />
      <Fact name="Written by">
        {entry.model === "editor"
          ? "An editor"
          : `SubmissionAI, from ${plural(entry.positions, "position", "positions")}`}
      </Fact>
    </Facts>
  );
}

/** The first entry for a topic, written by hand in the paragraph dialog. */
function WriteEntry({ save }: { save: (next: string) => Promise<string | null> }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <Button
        onClick={() => {
          setDraft("");
          setWhy(null);
          setOpen(true);
        }}
      >
        Write an entry
      </Button>
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Entry"
        canSave={draft.trim().length > 0}
        busy={pending}
        error={why}
        onSave={() =>
          start(async () => {
            const refused = await save(draft.trim()).catch(
              () => "Not saved. Your entry is still here.",
            );
            setWhy(refused);
            if (!refused) setOpen(false);
          })
        }
      >
        <TextArea
          aria-label="Entry"
          data-autofocus
          rows={8}
          maxLength={8000}
          value={draft}
          disabled={pending}
          onChange={(e) => setDraft(e.target.value)}
        />
      </FieldDialog>
    </>
  );
}
