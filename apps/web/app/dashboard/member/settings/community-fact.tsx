"use client";

import { communityOptions, namedChoice } from "../../../../lib/communities/choices";
import type { CommunityChoice } from "../../../../lib/dashboard/communities";
import { EditableFact } from "../../_frame/editable-fact";
import { setMember } from "../../_frame/member-actions";

/**
 * Your physical community, chosen from the places as every chooser lists them
 * (`communityOptions`): None first, then each under its region by state and city; None leaves
 * it. Whether you are verified is said beneath the section, so the name has the row to itself on
 * a phone.
 */
export function CommunityFact({
  id,
  value,
  choices,
}: {
  id: string;
  value: string;
  choices: ReadonlyArray<CommunityChoice>;
}) {
  return (
    <EditableFact
      label="Physical community"
      value={value}
      shown={namedChoice(choices, value)}
      editable
      field={{ kind: "choice", options: communityOptions(choices) }}
      save={(next) => setMember(id, "community_id", next)}
    />
  );
}
