"use client";

import { ButtonLink, Card, HStack, Text, VStack } from "@ws/ui";
import { count } from "../../../../lib/format";
import { Flow, FlowBody, FlowPart, FlowRow, FlowRows } from "../../_frame/flow";
import { RequestEdit } from "../../_frame/request-edit";
import { Letters } from "./letters";
import type { Whole } from "./reads";

/** A language as the home lists it, made ready on the server. */
export interface LanguageLine extends Whole {
  id: string;
  href: string;
  mark: string;
  label: string;
  native: string;
  /** The viewer was granted it, and may ask for it, and has. */
  writes: boolean;
  canAsk: boolean;
  asked: boolean;
}

const KINDS = [
  ["verses", "verses"],
  ["subtitles", "subtitles"],
  ["footnotes", "footnotes"],
  ["titles", "sura titles"],
] as const;

/** What a language still lacks of each kind; nothing once it is whole. */
function standing(l: LanguageLine, whole: Whole) {
  const short = KINDS.filter(([key]) => l[key] < whole[key]);
  return short.map(([key, name]) => `${count(l[key])} of ${count(whole[key])} ${name}`).join(", ");
}

/** The languages, the viewer's own first, each said by what it still lacks. */
export function LanguagesHome({
  languages,
  whole,
  places,
}: {
  languages: LanguageLine[];
  whole: Whole;
  /** Where the viewer goes on in the languages they write. */
  places: { id: string; label: string; at: string; href: string }[];
}) {
  const done = (l: LanguageLine) => KINDS.every(([key]) => l[key] >= whole[key]);
  const parts = [
    { title: "Yours", held: languages.filter((l) => l.writes) },
    { title: "Being written", held: languages.filter((l) => !l.writes && !done(l)) },
    { title: "Complete", held: languages.filter((l) => !l.writes && done(l)) },
  ].filter((p) => p.held.length);
  return (
    <Flow>
      <FlowBody>
        {places.length ? (
          <Card className="rounded-sheet p-md">
            <VStack spacing="md">
              <Text as="h2" font="heading">
                Go on writing
              </Text>
              <HStack spacing="xs" wrap>
                {places.map((p, i) => (
                  <ButtonLink key={p.id} href={p.href} variant={i ? "bordered" : "primary"}>
                    {p.label}, {p.at}
                  </ButtonLink>
                ))}
              </HStack>
            </VStack>
          </Card>
        ) : null}
        {parts.map((p) => (
          <FlowPart key={p.title} title={parts.length > 1 ? p.title : "Languages"}>
            <FlowRows>
              {p.held.map((l) => (
                <FlowRow
                  key={l.id}
                  href={l.href}
                  picture={<Letters>{l.mark}</Letters>}
                  title={l.native === l.label ? l.label : `${l.label}, ${l.native}`}
                  note={standing(l, whole) || undefined}
                  actions={
                    l.canAsk ? (
                      <RequestEdit
                        concern="quran-translations"
                        scope={l.id}
                        what={`the ${l.label} translation`}
                        asked={l.asked}
                      />
                    ) : null
                  }
                />
              ))}
            </FlowRows>
          </FlowPart>
        ))}
      </FlowBody>
    </Flow>
  );
}
