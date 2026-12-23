"use client";

import { Artwork, Text } from "@ws/ui";
import { useRouter } from "next/navigation";
import { Failure } from "../../../../components/failure";
import { useDragOrder } from "../../_frame/drag-order";
import { Flow, FlowBody, FlowRow, FlowRows } from "../../_frame/flow";
import { addNamed, reorder } from "./actions";
import { artistPage, genrePage } from "./links";
import type { ArtistLine, GenreLine } from "./reads";

const KINDS = {
  artist: {
    page: artistPage,
    label: "The new artist's name",
    ask: "Add an artist by name",
    order: "artists",
  },
  genre: {
    page: genrePage,
    label: "The new genre's name",
    ask: "Add a genre by name",
    order: "genres",
  },
} as const;

const counted = (tracks: number) =>
  tracks ? `${tracks} ${tracks === 1 ? "track" : "tracks"}` : "No tracks";

/**
 * Every artist or every genre, in the order listeners browse them, dragged into another by its grip,
 * each opening on its own page, where it is renamed and removed. The Line adds one by its name and opens it.
 */
export function Named(
  props: { kind: "artist"; all: ArtistLine[] } | { kind: "genre"; all: GenreLine[] },
) {
  const router = useRouter();
  const { page, label, ask, order: kind } = KINDS[props.kind];
  const order = useDragOrder<ArtistLine | GenreLine>(props.all, {
    shape: props.all.map((one) => `${one.id}:${one.name}:${one.tracks}`).join("|"),
    name: (one) => one.name,
    save: (ids) => reorder(kind, ids),
  });
  const sorts = props.all.length > 1;
  return (
    <Flow
      line={{
        label,
        placeholder: ask,
        send: async (name) => {
          const made = await addNamed(props.kind, name);
          if ("error" in made) return made.error;
          router.push(page(made.id));
          return null;
        },
      }}
    >
      <FlowBody>
        {props.all.length ? (
          <FlowRows>
            {order.ordered.map((one) => (
              <FlowRow
                key={one.id}
                href={page(one.id)}
                picture={
                  "picture" in one ? (
                    <Artwork src={one.picture} seed={one.name} />
                  ) : (
                    <Artwork seed={one.id} />
                  )
                }
                title={one.name}
                note={counted(one.tracks)}
                grip={sorts ? order.grip(one) : null}
                {...(sorts ? { place: order.target(one.id) } : {})}
                drag={
                  order.dragging === one.id ? "held" : order.landing(one.id) ? "landing" : undefined
                }
              />
            ))}
          </FlowRows>
        ) : (
          <Text color="secondary">None yet.</Text>
        )}
        {order.why ? <Failure why={order.why} /> : null}
      </FlowBody>
    </Flow>
  );
}
