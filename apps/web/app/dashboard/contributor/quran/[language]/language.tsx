"use client";

import { Artwork, HStack, Text, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { tried } from "../../../../../lib/dashboard/refusals";
import { languageLabel } from "../../../../../lib/quran/recitations";
import {
  Flow,
  FlowBody,
  FlowName,
  FlowPart,
  FlowRow,
  FlowRows,
  FlowWords,
  useFlow,
} from "../../../_frame/flow";
import { SectionAdd } from "../../../_frame/section-add";
import { addRecitation } from "../actions";
import { recitationHref } from "../links";

/** A language's page: its name, where it stands and the way on, then everything kept of it. */
export function LanguageFrame({
  title,
  said,
  acts,
  children,
}: {
  title: string;
  said: string;
  acts: ReactNode;
  children: ReactNode;
}) {
  return (
    <Flow>
      <FlowBody>
        <VStack spacing="md">
          <FlowName label="Language" value={title} />
          <FlowWords parts={[said]} />
          <HStack spacing="sm" wrap className="empty:hidden">
            {acts}
          </HStack>
        </VStack>
        {children}
      </FlowBody>
    </Flow>
  );
}

/** One part of it, drawn on the server. */
export function LanguagePart(props: { title: string; add?: ReactNode; children: ReactNode }) {
  return <FlowPart {...props} />;
}

/** The recitations in it, and the way to add one where the viewer may. */
export function ReciterRows({
  language,
  reciters,
  mayAdd,
}: {
  language: string;
  reciters: readonly { id: string; name: string; published: boolean; in_progress: boolean }[];
  mayAdd: boolean;
}) {
  const { ask, editable } = useFlow();
  const router = useRouter();
  const label = languageLabel(language);
  // The Line that asks is this language's to write in, so one who may not adds from Recitations.
  const adds = mayAdd && editable;
  if (!reciters.length && !adds) return null;
  return (
    <FlowPart
      title="Recitations"
      add={
        adds ? (
          <SectionAdd
            label={`Add a recitation in ${label}`}
            onClick={() =>
              ask({
                key: "recitation",
                text: "New recitation",
                ask: { prompt: `Who recites it in ${label}?` },
                save: async (name) => {
                  const made = await tried(addRecitation(name, language));
                  if (typeof made === "string") return made;
                  if ("error" in made) return made.error;
                  router.push(made.href);
                  return null;
                },
              })
            }
          />
        ) : null
      }
    >
      {reciters.length ? (
        <FlowRows>
          {reciters.map((r) => (
            <FlowRow
              key={r.id}
              href={recitationHref(r.id)}
              picture={<Artwork seed={r.id} glyph />}
              title={r.name}
              note={r.published ? (r.in_progress ? "Live as it is recorded" : "Live") : "Not live"}
            />
          ))}
        </FlowRows>
      ) : (
        <Text color="secondary">None yet.</Text>
      )}
    </FlowPart>
  );
}
