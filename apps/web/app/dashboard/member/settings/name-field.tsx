"use client";

import { NAME_MAX } from "../../../../lib/dashboard/profiles";
import { EditableFact } from "../../_frame/editable-fact";
import { setDisplayName } from "./actions";

/**
 * Your name as the other facts show theirs, changed in the field dialog. Empty clears the name,
 * and the site then calls you by your email's first part, which the placeholder shows.
 */
export function NameFact({ name, shown }: { name: string; shown: string }) {
  return (
    <EditableFact
      label="Name"
      value={name}
      shown={shown}
      editable
      field={{ kind: "text", maxLength: NAME_MAX, placeholder: shown }}
      save={setDisplayName}
    />
  );
}
