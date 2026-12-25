"use client";

import { Chip, HStack, PlusGlyph, Setup, SetupNames, SetupRow, Text, Unfold, VStack } from "@ws/ui";
import { useState } from "react";
import type { Collaborator } from "../../../../lib/collaborators";
import { CollaboratorsRow } from "../../_frame/collaborators";
import { FlowProse, type FlowWord, useFlow } from "../../_frame/flow";
import { describeAlbum, saveAlbum, setInvite } from "./actions";
import type { Invitee, Told } from "./filing";

/** An address as it is typed, with what is left out of one put back. */
const addressOf = (typed: string) => {
  const v = typed.trim();
  return !v || /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
};

/**
 * What a collection may also say on its page: what it is, who took part, and where to read or see
 * more. None of it is asked for, so what is not given is only offered by name. `invitees`, where the
 * collection is by invitation, are those who may be invited to add to it.
 */
export function ToldOf({
  id,
  told,
  ai,
  collaborators,
  invitees,
}: {
  id: string;
  told: Told;
  /** Whether it carries the AI label. */
  ai: boolean;
  collaborators: readonly Collaborator[];
  invitees: readonly Invitee[] | null;
}) {
  const { open, press, close, run } = useFlow();
  const [inviting, setInviting] = useState(false);
  const save = (patch: Partial<Told>) => describeAlbum(id, patch);
  const label = (on: boolean) =>
    void run(
      saveAlbum(id, { ai_label: on }),
      on ? "The AI label is on" : "The AI label is off",
      () => saveAlbum(id, { ai_label: !on }),
    );
  const { about, contributors, link } = told;
  const address: FlowWord = {
    key: "link",
    text: "Link",
    ask: { prompt: "Where can someone read or see more?", value: link },
    save: (v) => save({ link: addressOf(v) }),
  };
  const offer = (word: FlowWord) => (
    <Chip icon={<PlusGlyph />} selected={open === word.key} onClick={() => press(word)}>
      {word.text}
    </Chip>
  );
  return (
    <VStack spacing="md" className="min-w-0">
      <FlowProse
        label="About the collection"
        value={about}
        save={(v) => save({ about: v })}
        placeholder="What it is, for its public page"
      />

      <Setup label="Said of the collection">
        {invitees ? (
          <SetupRow label="Invited">
            <VStack spacing="sm">
              <SetupNames label="Invited">
                {invitees
                  .filter((p) => p.invited)
                  .map((p) => (
                    <Chip
                      key={p.member}
                      onDismiss={() =>
                        void run(
                          setInvite(id, p.member, false),
                          `${p.name} is no longer invited`,
                          () => setInvite(id, p.member, true),
                        )
                      }
                      dismissLabel={`Remove ${p.name}`}
                    >
                      {p.name}
                    </Chip>
                  ))}
                {invitees.some((p) => !p.invited) ? (
                  <Chip
                    icon={<PlusGlyph />}
                    selected={inviting}
                    onClick={() => {
                      close();
                      setInviting(!inviting);
                    }}
                  >
                    Invite
                  </Chip>
                ) : null}
              </SetupNames>
              {invitees.length ? null : (
                <Text color="secondary">No other contributor has Studio editing yet.</Text>
              )}
              <Unfold spacing="sm" open={inviting && invitees.some((p) => !p.invited)}>
                <HStack role="group" aria-label="Contributors to invite" spacing="xs" wrap>
                  {invitees
                    .filter((p) => !p.invited)
                    .map((p) => (
                      <Chip
                        key={p.member}
                        size="small"
                        onClick={() =>
                          void run(setInvite(id, p.member, true), `${p.name} is invited`)
                        }
                      >
                        {p.name}
                      </Chip>
                    ))}
                </HStack>
              </Unfold>
            </VStack>
          </SetupRow>
        ) : null}
        <CollaboratorsRow
          kind="studio_album"
          id={id}
          held={collaborators}
          named={contributors}
          forget={(name) =>
            void run(
              save({ contributors: contributors.filter((x) => x !== name) }),
              `${name} is removed`,
              () => save({ contributors }),
            )
          }
        />
        <SetupRow label="Link">
          <SetupNames label="Link">
            {link ? (
              <Chip
                onClick={() => press(address)}
                onDismiss={() => void run(save({ link: "" }), "Link is removed")}
                dismissLabel="Remove the link"
              >
                {link.replace(/^https:\/\//, "")}
              </Chip>
            ) : (
              offer(address)
            )}
          </SetupNames>
        </SetupRow>
        <SetupRow label="AI label">
          <SetupNames label="AI label">
            {ai ? (
              <Chip onDismiss={() => label(false)} dismissLabel="Remove the AI label">
                Uses AI
              </Chip>
            ) : (
              <Chip icon={<PlusGlyph />} onClick={() => label(true)}>
                AI label
              </Chip>
            )}
          </SetupNames>
        </SetupRow>
      </Setup>
    </VStack>
  );
}
