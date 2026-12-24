"use client";

import { Avatar, Chip, MailGlyph, PlusGlyph, SetupNames, SetupRow, Text } from "@ws/ui";
import type { CollaborationKind, Collaborator } from "../../../lib/collaborators";
import {
  addCollaborators,
  removeCollaborator,
  restoreCollaborator,
} from "../../../lib/collaborators/actions";
import { type FlowWord, useFlow } from "./flow";

/**
 * Who collaborates on a thing, as a row of its setup inside a `Flow`, added by email. One whose
 * address has an account stands as that person; until then the address says it is pending. `named`
 * are those given by name alone, who can only be taken off, by `forget`.
 */
export function CollaboratorsRow({
  kind,
  id,
  held,
  named = [],
  forget,
}: {
  kind: CollaborationKind;
  id: string;
  held: readonly Collaborator[];
  named?: readonly string[];
  forget?: (name: string) => void;
}) {
  const { open, press, run } = useFlow();
  const word: FlowWord = {
    key: "collaborators",
    text: "Collaborator",
    ask: { prompt: "Their email? Separate several with commas" },
    save: (typed) => addCollaborators(kind, id, typed),
  };
  return (
    <SetupRow label="Collaborators">
      <SetupNames label="Collaborators">
        {named.map((name) => (
          <Chip
            key={name}
            {...(forget ? { onDismiss: () => forget(name) } : {})}
            dismissLabel={`Remove ${name}`}
          >
            {name}
          </Chip>
        ))}
        {held.map(({ id: one, member, email, name, avatar }) => {
          const called = name ?? email ?? "Collaborator";
          return (
            <Chip
              key={one}
              icon={name ? <Avatar name={name} src={avatar} size="small" /> : <MailGlyph />}
              onDismiss={() =>
                void run(removeCollaborator(kind, id, one), `${called} is removed`, () =>
                  member
                    ? restoreCollaborator(kind, id, member)
                    : addCollaborators(kind, id, email ?? ""),
                )
              }
              dismissLabel={`Remove ${called}`}
            >
              {name ?? (
                <>
                  <span className="block">{email}</span>
                  <Text as="span" font="caption" color="tertiary" className="block">
                    Pending registration
                  </Text>
                </>
              )}
            </Chip>
          );
        })}
        <Chip icon={<PlusGlyph />} selected={open === word.key} onClick={() => press(word)}>
          {word.text}
        </Chip>
      </SetupNames>
    </SetupRow>
  );
}
