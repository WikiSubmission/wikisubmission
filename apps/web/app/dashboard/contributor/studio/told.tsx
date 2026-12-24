"use client";

import { Chip, HStack, PlusGlyph, Setup, SetupNames, SetupRow, Text, Unfold, VStack } from "@ws/ui";
import { useState } from "react";
import { FlowProse, type FlowWord, useFlow } from "../../_frame/flow";
import { describeAlbum, setInvite } from "./actions";
import type { Invitee, Told } from "./filing";

/** An address as it is typed, with what is left out of one put back. */
const addressOf = (typed: string) => {
  const v = typed.trim();
  return !v || /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
};

/**
 * What a collection may also say on its page: what it is, who took part, and where to read or see
 * more. None of it is asked for, so what is not given is only offered by name. `known` are the
 * people named before, each added with one press. `invitees`, where the collection is by
 * invitation, are those who may be invited to add to it.
 */
export function ToldOf({
  id,
  told,
  known,
  invitees,
}: {
  id: string;
  told: Told;
  known: readonly string[];
  invitees: readonly Invitee[] | null;
}) {
  const { open, press, close, run } = useFlow();
  const [inviting, setInviting] = useState(false);
  const save = (patch: Partial<Told>) => describeAlbum(id, patch);
  const { about, contributors, link } = told;
  // One name saved at a time, so a second press never writes over the first.
  const [adding, setAdding] = useState(false);
  const named = (name: string) => contributors.some((c) => c.toLowerCase() === name.toLowerCase());
  const add = async (typed: string) => {
    const names = typed
      .split(",")
      .map((n) => n.trim())
      .filter(Boolean);
    const more = names.filter(
      (n, i) => !named(n) && names.findIndex((m) => m.toLowerCase() === n.toLowerCase()) === i,
    );
    if (!more.length) return null;
    setAdding(true);
    try {
      return await save({ contributors: [...contributors, ...more] });
    } finally {
      setAdding(false);
    }
  };
  const person: FlowWord = {
    key: "contributors",
    text: "Collaborator",
    ask: { prompt: "Who took part? Separate several with commas" },
    save: add,
  };
  const offered = known.filter((n) => !named(n)).slice(0, 12);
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
        <SetupRow label="Collaborators">
          <VStack spacing="sm">
            <SetupNames label="Collaborators">
              {contributors.map((c) => (
                <Chip
                  key={c}
                  onDismiss={() =>
                    void run(
                      save({ contributors: contributors.filter((x) => x !== c) }),
                      `${c} is removed`,
                      () => save({ contributors }),
                    )
                  }
                  dismissLabel={`Remove ${c}`}
                >
                  {c}
                </Chip>
              ))}
              {offer(person)}
            </SetupNames>
            <Unfold spacing="sm" open={open === person.key && offered.length > 0}>
              <HStack role="group" aria-label="Named before" spacing="xs" wrap>
                {offered.map((n) => (
                  <Chip
                    key={n}
                    size="small"
                    disabled={adding}
                    onClick={() => void run(add(n), `${n} is added`)}
                  >
                    {n}
                  </Chip>
                ))}
              </HStack>
            </Unfold>
          </VStack>
        </SetupRow>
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
      </Setup>
    </VStack>
  );
}
