"use client";

import { Artwork, Button, Card, EmptyState, HStack, Text, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { Failure } from "../../../../../components/failure";
import { tried } from "../../../../../lib/dashboard/refusals";
import { count } from "../../../../../lib/format";
import {
  byLanguage,
  languageLabel,
  RECITATION_LANGUAGES,
} from "../../../../../lib/quran/recitations";
import { useDragOrder } from "../../../_frame/drag-order";
import { Flow, FlowBody, FlowPart, FlowRow, FlowRows, useFlow } from "../../../_frame/flow";
import { SectionAdd } from "../../../_frame/section-add";
import { addRecitation, orderRecitations } from "../actions";
import { recitationHref } from "../links";
import type { Recitation } from "../reads";

type Line = Recitation & { src: string | null; picture: string | null };

/**
 * The Quran recited: the language of a new recitation is asked first, then whose it is, and its
 * page is where the files are added. Beneath, the languages in the order readers are offered them,
 * moved by the arrows at each heading, and the reciters of each, dragged into theirs.
 */
export function RecitationsHome(props: { list: Line[]; verses: number }) {
  return (
    <Flow>
      <Home {...props} />
    </Flow>
  );
}

/** Where a recitation stands, in a few words. */
function standing(r: Line, verses: number) {
  const held = r.held >= verses ? "all verses" : `${count(r.held)} of ${count(verses)} verses`;
  const heard = r.published
    ? r.held >= verses
      ? "live"
      : "live as it is recorded"
    : r.held >= verses
      ? "ready to go live"
      : "not live";
  const said = [
    r.is_default ? "the default" : "",
    r.held ? held : "no verses yet",
    r.held ? heard : "",
    r.inStudio ? "in Studio" : "",
  ]
    .filter(Boolean)
    .join(", ");
  return `${said[0]?.toUpperCase()}${said.slice(1)}`;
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
  const groups = byLanguage(list);
  const orderOf = (next: readonly (readonly Line[])[]) =>
    orderRecitations(next.flatMap((voices) => voices.map((r) => r.id)));
  const languages = useDragOrder(
    groups.map(([id]) => ({ id })),
    {
      shape: groups.map(([id]) => id).join("|"),
      name: (l) => languageLabel(l.id),
      save: (ids) => orderOf(ids.map((id) => groups.find(([l]) => l === id)?.[1] ?? [])),
    },
  );
  // As they stand on the page, which an arrow has moved before its order is saved.
  const shown = languages.ordered.flatMap(({ id }) => groups.filter(([l]) => l === id));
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
      {languages.why ? <Failure why={languages.why} /> : null}
      {shown.map(([language, voices]) => (
        <FlowPart
          key={language}
          title={languageLabel(language)}
          add={
            editable ? (
              <>
                {languages.arrows({ id: language })}
                <SectionAdd
                  label={`Add a recitation in ${languageLabel(language)}`}
                  onClick={() => begin(language)}
                />
              </>
            ) : null
          }
        >
          <Voices
            voices={voices}
            verses={verses}
            save={(ids) =>
              orderOf(
                shown.map(([l, held]) =>
                  l === language ? ids.flatMap((id) => held.find((r) => r.id === id) ?? []) : held,
                ),
              )
            }
          />
        </FlowPart>
      ))}
      {groups.length ? null : <EmptyState>No recitations yet.</EmptyState>}
    </FlowBody>
  );
}

/** A language's reciters, dragged into the order readers see them. */
function Voices({
  voices,
  verses,
  save,
}: {
  voices: Line[];
  verses: number;
  save: (ids: string[]) => Promise<string | null>;
}) {
  const order = useDragOrder(voices, {
    shape: voices
      .map((r) => `${r.id}:${r.name}:${r.held}:${r.published}:${r.is_default}`)
      .join("|"),
    name: (r) => r.name,
    save,
  });
  return (
    <VStack spacing="sm">
      <FlowRows>
        {order.ordered.map((r) => (
          <FlowRow
            key={r.id}
            href={recitationHref(r.id)}
            picture={<Artwork src={r.picture} seed={r.id} glyph={!r.src} />}
            title={r.name}
            note={standing(r, verses)}
            recording={r.src ? { id: r.id, src: r.src } : null}
            grip={order.grip(r)}
            place={order.target(r.id)}
            drag={order.dragging === r.id ? "held" : order.landing(r.id) ? "landing" : undefined}
          />
        ))}
      </FlowRows>
      {order.why ? <Failure why={order.why} /> : null}
    </VStack>
  );
}
