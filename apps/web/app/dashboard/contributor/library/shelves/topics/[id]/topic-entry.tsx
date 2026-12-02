"use client";

import type { Row } from "@ws/db";
import { EmptyState, Facts, Text, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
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
 * and what wrote it from how many positions. A topic with none yet offers to write one by hand;
 * `pnpm db ai:write entries` writes the rest as proposed.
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
    return admin ? (
      <VStack spacing="sm">
        <EmptyState>
          No entry yet. One is written from the approved positions, or by hand.
        </EmptyState>
        <Facts label="Entry">
          <EditableFact
            label="Entry"
            value=""
            shown="Not written"
            editable
            field={{ kind: "paragraph", maxLength: 8000 }}
            save={save}
          />
        </Facts>
      </VStack>
    ) : (
      <EmptyState>No entry yet.</EmptyState>
    );
  return (
    <VStack spacing="sm">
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
      </Facts>
      <Text font="caption" color="tertiary">
        {entry.model === "editor"
          ? "Written by an editor."
          : `Written by ${entry.model} from ${entry.positions} approved positions. Approve it once it reads true to them.`}
      </Text>
    </VStack>
  );
}
