"use client";

import { Artwork, Button, Card, EmptyState, HStack, Text, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { tried } from "../../../../../lib/dashboard/refusals";
import { count } from "../../../../../lib/format";
import {
  byLanguage,
  languageLabel,
  RECITATION_LANGUAGES,
} from "../../../../../lib/quran/recitations";
import { Flow, FlowBody, FlowPart, FlowRow, FlowRows, useFlow } from "../../../_frame/flow";
import { SectionAdd } from "../../../_frame/section-add";
import { addRecitation } from "../actions";
import { recitationHref } from "../links";
import type { Recitation } from "../reads";

type Line = Recitation & { src: string | null };

/**
 * The Quran recited: the language of a new recitation is asked first, then whose it is, and its
 * page is where the files are added. Beneath, the reciters of each language in the order readers
 * are offered them.
 */
export function RecitationsHome(props: { list: Line[]; verses: number }) {
  return (
    <Flow>
      <Home {...props} />
    </Flow>
  );
}

const rank = (language: string) => {
  const i = RECITATION_LANGUAGES.findIndex((l) => l.id === language);
  return i === -1 ? RECITATION_LANGUAGES.length : i;
};

/** Where a recitation stands, in a few words. */
function standing(r: Line, verses: number) {
  const held = r.held >= verses ? "All verses" : `${count(r.held)} of ${count(verses)} verses`;
  const heard = r.published
    ? r.held >= verses
      ? "live"
      : "live as it is recorded"
    : r.held >= verses
      ? "ready to go live"
      : "not live";
  return [r.held ? held : "No verses yet", r.held ? heard : "", r.inStudio ? "in Studio" : ""]
    .filter(Boolean)
    .join(", ");
}

function Home({ list, verses }: { list: Line[]; verses: number }) {
  const { editable, ask } = useFlow();
  const router = useRouter();
  const begin = (language: string) =>
    ask({
      key: `new-${language}`,
      text: "New recitation",
      ask: { prompt: `Who recites it in ${languageLabel(language)}?` },
      save: async (name) => {
        const made = await tried(addRecitation(name, language));
        if (typeof made === "string") return made;
        if ("error" in made) return made.error;
        router.push(made.href);
        return null;
      },
    });
  const groups = byLanguage([...list].sort((a, b) => rank(a.language) - rank(b.language)));
  return (
    <FlowBody>
      {editable ? (
        <Card className="rounded-sheet p-md">
          <VStack spacing="md">
            <Text as="h2" font="heading">
              Which language is the new recitation in?
            </Text>
            <HStack role="group" aria-label="Language" spacing="xs" wrap>
              {RECITATION_LANGUAGES.map((l) => (
                <Button key={l.id} onClick={() => begin(l.id)}>
                  {l.label}
                </Button>
              ))}
            </HStack>
          </VStack>
        </Card>
      ) : null}
      {groups.map(([language, voices]) => (
        <FlowPart
          key={language}
          title={languageLabel(language)}
          add={
            editable ? (
              <SectionAdd
                label={`Add a recitation in ${languageLabel(language)}`}
                onClick={() => begin(language)}
              />
            ) : null
          }
        >
          <FlowRows>
            {voices.map((r) => (
              <FlowRow
                key={r.id}
                href={recitationHref(r.id)}
                picture={<Artwork seed={r.id} glyph={!r.src} />}
                title={r.name}
                note={standing(r, verses)}
                recording={r.src ? { id: r.id, src: r.src } : null}
              />
            ))}
          </FlowRows>
        </FlowPart>
      ))}
      {groups.length ? null : <EmptyState>No recitations yet.</EmptyState>}
    </FlowBody>
  );
}
