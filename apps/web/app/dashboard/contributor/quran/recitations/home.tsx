"use client";

import {
  Artwork,
  Button,
  Card,
  CheckGlyph,
  EmptyState,
  HStack,
  PhotoGlyph,
  Pill,
  Text,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { Failure } from "../../../../../components/failure";
import { tried } from "../../../../../lib/dashboard/refusals";
import { count } from "../../../../../lib/format";
import {
  byLanguage,
  languageLabel,
  RECITATION_LANGUAGES,
  shortName,
} from "../../../../../lib/quran/recitations";
import { useDragOrder } from "../../../_frame/drag-order";
import {
  Flow,
  FlowBody,
  FlowPart,
  FlowRow,
  type FlowRowProps,
  FlowRows,
  useFlow,
} from "../../../_frame/flow";
import { type MoreItem, MoreMenu } from "../../../_frame/more-menu";
import { SectionAdd } from "../../../_frame/section-add";
import { addRecitation, orderRecitations, setDefaultRecitation } from "../actions";
import { recitationHref } from "../links";
import type { Recitation } from "../reads";
import { useStudioPlace } from "./studio-place";

type Line = Recitation & { src: string | null; picture: string | null };

/**
 * The Quran recited: the language of a new recitation is asked first, then whose it is, and its
 * page is where the files are added. Beneath, the languages in the order readers are offered them,
 * moved by the arrows at each heading, and the reciters of each, dragged into theirs.
 */
export function RecitationsHome(props: { list: Line[]; verses: number; studio: boolean }) {
  return (
    <Flow>
      <Home {...props} />
    </Flow>
  );
}

/** How much of it is here. */
const heldOf = (r: Line, verses: number) =>
  r.held >= verses
    ? "All verses"
    : r.held
      ? `${count(r.held)} of ${count(verses)} verses`
      : "No verses yet";

function Home({ list, verses, studio }: { list: Line[]; verses: number; studio: boolean }) {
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
            studio={studio}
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
  studio,
  save,
}: {
  voices: Line[];
  verses: number;
  studio: boolean;
  save: (ids: string[]) => Promise<string | null>;
}) {
  const order = useDragOrder(voices, {
    shape: voices
      .map(
        (r) =>
          `${r.id}:${r.name}:${r.held}:${r.published}:${r.is_default}:${r.studio?.keeps ?? ""}:${r.picture}`,
      )
      .join("|"),
    name: (r) => r.name,
    save,
  });
  return (
    <VStack spacing="sm">
      <FlowRows>
        {order.ordered.map((r) => (
          <Voice
            key={r.id}
            line={r}
            verses={verses}
            studio={studio}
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

/** One reciter: where it stands as pills, and a menu that makes it the default or puts it in Studio. */
function Voice({
  line: r,
  verses,
  studio,
  ...row
}: {
  line: Line;
  verses: number;
  /** Whether the viewer may add to Studio. */
  studio: boolean;
} & Pick<FlowRowProps, "grip" | "place" | "drag">) {
  const { editable, run, say } = useFlow();
  const called = shortName(r);
  const place = useStudioPlace({ id: r.id, name: r.name, called, held: r.held, studio: r.studio });
  const items: MoreItem[] = [
    ...(r.is_default
      ? []
      : [
          {
            title: "Make default",
            subtitle: "Readers hear it until they choose another",
            onSelect: () =>
              r.held
                ? void run(setDefaultRecitation(r.id), `${called} is the default`)
                : say("Add its verses first."),
          },
        ]),
    ...(!r.studio && studio
      ? [
          {
            title: "Add to Studio",
            subtitle: "Others can use its suras",
            onSelect: () => place.put(true),
          },
        ]
      : []),
    ...(r.studio?.keeps
      ? [{ title: "Remove from Studio", destructive: true, onSelect: () => place.put(false) }]
      : []),
  ];
  return (
    <FlowRow
      {...row}
      href={recitationHref(r.id)}
      picture={<Artwork src={r.picture} seed={r.id} glyph={!r.src} />}
      title={r.name}
      note={heldOf(r, verses)}
      recording={r.src ? { id: r.id, src: r.src } : null}
      marks={
        <>
          {r.published ? <Pill tone="success">Live</Pill> : <Pill tone="outline">Unlisted</Pill>}
          {r.is_default ? (
            <Pill>
              <CheckGlyph aria-hidden className="size-icon-sm" />
              Default
            </Pill>
          ) : null}
          {r.studio ? (
            <Pill>
              <PhotoGlyph aria-hidden className="size-icon-sm" />
              In Studio
            </Pill>
          ) : null}
        </>
      }
      actions={
        editable && items.length ? (
          <>
            <MoreMenu label={`More for ${r.name}`} items={items} />
            {place.dialogs}
          </>
        ) : null
      }
    />
  );
}
