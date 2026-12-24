"use client";

import { Artwork, Button, Card, cn, EmptyState, HStack, Text, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { Failure } from "../../../../../components/failure";
import { tried } from "../../../../../lib/dashboard/refusals";
import { count } from "../../../../../lib/format";
import {
  byLanguage,
  languageLabel,
  languageMark,
  RECITATION_LANGUAGES,
} from "../../../../../lib/quran/recitations";
import { useDragOrder } from "../../../_frame/drag-order";
import { Flow, FlowBody, FlowPart, FlowRow, FlowRows, useFlow } from "../../../_frame/flow";
import { SectionAdd } from "../../../_frame/section-add";
import { addRecitation, orderRecitations } from "../actions";
import { Letters } from "../letters";
import { recitationHref } from "../links";
import type { Recitation } from "../reads";

type Line = Recitation & { src: string | null; picture: string | null };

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
  return [
    r.is_default ? "The default" : "",
    r.held ? held : "No verses yet",
    r.held ? heard : "",
    r.inStudio ? "in Studio" : "",
  ]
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
  const groups = byLanguage(list);
  const orderOf = (next: readonly (readonly Line[])[]) =>
    orderRecitations(next.flatMap((voices) => voices.map((r) => r.id)));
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
          <Voices
            voices={voices}
            verses={verses}
            save={(ids) =>
              orderOf(
                groups.map(([l, held]) =>
                  l === language ? ids.flatMap((id) => held.find((r) => r.id === id) ?? []) : held,
                ),
              )
            }
          />
        </FlowPart>
      ))}
      {editable && groups.length > 1 ? (
        <Languages
          groups={groups}
          save={(ids) =>
            orderOf(ids.flatMap((id) => groups.filter(([l]) => l === id).map(([, held]) => held)))
          }
        />
      ) : null}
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
  const sorts = voices.length > 1;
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
            grip={sorts ? order.grip(r) : null}
            {...(sorts ? { place: order.target(r.id) } : {})}
            drag={order.dragging === r.id ? "held" : order.landing(r.id) ? "landing" : undefined}
          />
        ))}
      </FlowRows>
      {order.why ? <Failure why={order.why} /> : null}
    </VStack>
  );
}

/** The languages themselves, dragged into the order readers see them. */
function Languages({
  groups,
  save,
}: {
  groups: readonly [string, Line[]][];
  save: (ids: string[]) => Promise<string | null>;
}) {
  const rows = groups.map(([id, held]) => ({ id, held: held.length }));
  const order = useDragOrder(rows, {
    shape: rows.map((r) => `${r.id}:${r.held}`).join("|"),
    name: (r) => languageLabel(r.id),
    save,
  });
  return (
    <FlowPart title="Order of languages">
      <FlowRows>
        {order.ordered.map((r) => (
          <li
            key={r.id}
            {...order.target(r.id)}
            className={cn(
              "flex min-h-hit items-center gap-sm rounded-control pe-sm",
              order.dragging === r.id && "opacity-disabled",
              order.landing(r.id) && "bg-fill",
            )}
          >
            {order.grip(r)}
            <Letters>{languageMark(r.id)}</Letters>
            <Text font="label">{languageLabel(r.id)}</Text>
          </li>
        ))}
      </FlowRows>
      {order.why ? <Failure why={order.why} /> : null}
    </FlowPart>
  );
}
