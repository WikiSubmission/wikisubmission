"use client";

import { Chip, HStack, PlusGlyph, Setup, SetupNames, SetupRow, VStack } from "@ws/ui";
import { FlowProse, type FlowWord, useFlow } from "../../_frame/flow";
import { describeAlbum } from "./actions";
import type { Told } from "./filing";

/** An address as it is typed, with what is left out of one put back. */
const addressOf = (typed: string) => {
  const v = typed.trim();
  return !v || /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
};

/**
 * What a collection may also say on its page: what it is, who took part, and where to read or see
 * more. None of it is asked for, so what is not given is only offered by name.
 */
export function ToldOf({ id, told }: { id: string; told: Told }) {
  const { open, press, run } = useFlow();
  const save = (patch: Partial<Told>) => describeAlbum(id, patch);
  const { about, contributors, link } = told;
  const person: FlowWord = {
    key: "contributors",
    text: "Contributor",
    ask: { prompt: "Who took part in it?" },
    save: (v) => save({ contributors: [...contributors.filter((c) => c !== v.trim()), v] }),
  };
  const address: FlowWord = {
    key: "link",
    text: "Link",
    ask: { prompt: "Where can someone read or see more?", value: link },
    save: (v) => save({ link: addressOf(v) }),
  };
  return (
    <VStack spacing="md" className="min-w-0">
      <FlowProse
        label="About the collection"
        value={about}
        save={(v) => save({ about: v })}
        placeholder="What it is, for its public page"
      />
      {contributors.length || link ? (
        <Setup label="Said of the collection">
          {contributors.length ? (
            <SetupRow label="Contributors">
              <SetupNames label="Contributors">
                {contributors.map((c) => (
                  <Chip
                    key={c}
                    onDismiss={() =>
                      void run(
                        save({ contributors: contributors.filter((x) => x !== c) }),
                        `${c} is removed`,
                      )
                    }
                    dismissLabel={`Remove ${c}`}
                  >
                    {c}
                  </Chip>
                ))}
              </SetupNames>
            </SetupRow>
          ) : null}
          {link ? (
            <SetupRow label="Link">
              <Chip
                className="max-w-full"
                onClick={() => press(address)}
                onDismiss={() => void run(save({ link: "" }), "Link is removed")}
                dismissLabel="Remove the link"
              >
                <span className="truncate">{link.replace(/^https:\/\//, "")}</span>
              </Chip>
            </SetupRow>
          ) : null}
        </Setup>
      ) : null}
      <HStack role="group" aria-label="Add" spacing="xs" wrap>
        {[person, ...(link ? [] : [address])].map((word) => (
          <Chip
            key={word.key}
            icon={<PlusGlyph />}
            selected={open === word.key}
            onClick={() => press(word)}
          >
            {word.text}
          </Chip>
        ))}
      </HStack>
    </VStack>
  );
}
