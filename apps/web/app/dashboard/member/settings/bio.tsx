"use client";

import { Fact, Facts } from "@ws/ui";
import { EditableFact } from "../../_frame/editable-fact";
import { setMember } from "../../_frame/member-actions";
import { BIO_MAX } from "../../_frame/member-fields";

/**
 * Your few words, as the Team page shows them on your card: a fact beneath your profile's, read
 * as a paragraph and changed in the field dialog as every other fact is, from the glyph at the
 * row's end. A member's sheet shows and edits the same words as Bio.
 */
export function Bio({ id, value }: { id: string; value: string }) {
  return (
    <Facts label="About you">
      <Fact name="About you" long>
        <EditableFact
          label="About you"
          value={value}
          shown={value || "Not given"}
          editable
          field={{ kind: "paragraph", maxLength: BIO_MAX, placeholder: "A sentence or two" }}
          save={(next) => setMember(id, "bio", next)}
        />
      </Fact>
    </Facts>
  );
}
