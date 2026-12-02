"use client";

import { BrandGlyph } from "@ws/ui";
import { useState } from "react";
import { communityOptions, namedChoice } from "../../../../../../lib/communities/choices";
import type { CommunityChoice as Choice } from "../../../../../../lib/dashboard/communities";
import { EditableFact } from "../../../../_frame/editable-fact";
import { LiveSwitch } from "../../../../_frame/live-switch";
import { RecordFacts } from "../../../../_frame/record-facts";
import { SegmentedFact } from "../../../../_frame/segmented-fact";
import { setDisclaimer } from "../../actions/community";
import { setOnline, setOnlineTags } from "../../actions/online";
import { ACCESS, ONLINE_FIELDS, type Online, PLATFORMS } from "../../fields";
import { DialogFact, TagsField } from "../../physical/[id]/gathering-fields";

/**
 * The group's facts: the platform's choices each with its mark, the access a segmented choice in
 * the row, its tags in their dialog as a gathering's (`known`, the tags other groups use, offered
 * as they are typed), then Public and Disclaimer as switches. Disclaimer is an admin's to turn
 * (`vouches`), since off says WikiSubmission runs or stands behind the group.
 */
export function OnlineFacts({
  online,
  vouches,
  known,
}: {
  online: Online;
  vouches: boolean;
  known: readonly string[];
}) {
  const [tags, setTags] = useState<string[]>(online.tags);
  const fields = ONLINE_FIELDS.map((f) =>
    f.key === "platform"
      ? {
          ...f,
          edit: {
            field: {
              kind: "choice" as const,
              options: PLATFORMS.map((p) => ({
                value: p.value,
                label: p.label,
                leading: <BrandGlyph brand={p.value} size="text" />,
              })),
            },
          },
        }
      : f,
  );
  return (
    <RecordFacts
      label="Group"
      fields={[
        ...fields,
        { key: "published", label: "Public", value: (o) => (o.published ? "Yes" : "No") },
        { key: "disclaimer", label: "Disclaimer", value: (o) => (o.disclaimer ? "On" : "Off") },
      ]}
      record={online}
      editable
      save={(key, next) => setOnline(online.id, key, next)}
      custom={{
        published: (
          <LiveSwitch
            label="Public"
            value={online.published}
            editable
            save={(next) => setOnline(online.id, "published", String(next))}
          />
        ),
        disclaimer: (
          <LiveSwitch
            label="Disclaimer"
            value={online.disclaimer}
            editable={vouches}
            save={(next) => setDisclaimer("online", online.id, next)}
          />
        ),
        tags: (
          <DialogFact
            label="Tags"
            shown={online.tags.join(", ")}
            begin={() => setTags(online.tags)}
            canSave={tags.join("\n") !== online.tags.join("\n")}
            save={() => setOnlineTags(online.id, tags)}
          >
            {(busy) => <TagsField tags={tags} onChange={setTags} known={known} disabled={busy} />}
          </DialogFact>
        ),
        access: (
          <SegmentedFact
            label="Access"
            value={online.access}
            options={ACCESS}
            editable
            save={(next) => setOnline(online.id, "access", next)}
          />
        ),
      }}
    />
  );
}

/** The community a group belongs to, if any, chosen from the places as every chooser lists them. */
export function CommunityChoice({
  online,
  choices,
}: {
  online: Online;
  choices: ReadonlyArray<Choice>;
}) {
  const value = online.community_id ?? "";
  return (
    <EditableFact
      label="Community"
      value={value}
      shown={namedChoice(choices, value)}
      editable
      field={{ kind: "choice", options: communityOptions(choices) }}
      save={(next) => setOnline(online.id, "community_id", next)}
    />
  );
}
