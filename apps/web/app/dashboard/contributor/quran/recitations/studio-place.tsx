"use client";

import { Chip, ChipGroup, FieldDialog, Text, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";
import { DEFAULT_TERMS, rights } from "../../../../../lib/studio";
import { useFlow } from "../../../_frame/flow";
import { RemoveDialog } from "../../../_frame/remove-record";
import { keepUp, offerToStudio, takeFromStudio } from "./[id]/studio-actions";

/**
 * Putting a recitation in Studio and taking it out, from its row or from its own page. Going in asks
 * whose voice it is and, for a person's, what allows its use; its credit, its terms and the AI label
 * start on what is usual and are changed in Studio. Coming out is asked first, since links to its
 * files stop working. Draw `dialogs` beside the control.
 */
export function useStudioPlace({
  id,
  name,
  called,
  held,
  studio,
}: {
  id: string;
  name: string;
  /** Their short name, as what is said of them uses. */
  called: string;
  /** How many of its verses are here: with none there is nothing to put there. */
  held: number;
  /** Its collection there, or null where it is not. */
  studio: { keeps: boolean } | null;
}): { put: (there: boolean) => void; dialogs: ReactNode } {
  const { say } = useFlow();
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [voice, setVoice] = useState("");
  const [allows, setAllows] = useState("");
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ai = voice === "generated";
  const put = (there: boolean) => {
    if (there === !!studio) return;
    if (there && !held) say("Add its verses first.");
    else if (there) {
      setWhy(null);
      setAsking(true);
    } else if (studio?.keeps) setRemoving(true);
    else say("Whoever keeps it in Studio can take it out.");
  };
  const add = () =>
    start(async () => {
      const refused = await offerToStudio(id, {
        origin: voice,
        credit: ai ? "WikiSubmission" : name,
        rights: ai ? "original" : allows,
        terms: DEFAULT_TERMS,
        label: false,
      }).catch(() => "Not saved. Try again.");
      setWhy(refused);
      if (refused) return;
      await keepUp(id, true).catch(() => {});
      setAsking(false);
      say(`${called} is in Studio. Each sura appears once its verses are joined`);
      router.refresh();
    });
  return {
    put,
    dialogs: (
      <>
        <FieldDialog
          open={asking}
          onClose={() => setAsking(false)}
          title={`Add ${called} to Studio`}
          note="Each sura with every verse becomes a file others can use."
          saveLabel="Add"
          canSave={ai || (voice !== "" && allows !== "")}
          busy={pending}
          error={why}
          onSave={add}
        >
          <VStack spacing="md">
            <VStack spacing="xs">
              <Text font="label">Whose voice is it?</Text>
              <ChipGroup label="Whose voice is it?">
                <Chip selected={voice === "captured"} onClick={() => setVoice("captured")}>
                  A person's
                </Chip>
                <Chip selected={ai} onClick={() => setVoice("generated")}>
                  An AI voice
                </Chip>
              </ChipGroup>
            </VStack>
            {voice === "captured" ? (
              <VStack spacing="xs">
                <Text font="label">What allows its use?</Text>
                <ChipGroup label="What allows its use?">
                  {Object.entries(rights).map(([value, label]) => (
                    <Chip key={value} selected={allows === value} onClick={() => setAllows(value)}>
                      {label}
                    </Chip>
                  ))}
                </ChipGroup>
              </VStack>
            ) : null}
          </VStack>
        </FieldDialog>
        <RemoveDialog
          open={removing}
          onClose={() => setRemoving(false)}
          title="Remove from Studio"
          note={`Its files in Studio are deleted and links to them stop working. ${called}'s recitation stays as it is here.`}
          remove={() => takeFromStudio(id)}
          onRemoved={() => {
            setRemoving(false);
            router.refresh();
          }}
        />
      </>
    ),
  };
}
