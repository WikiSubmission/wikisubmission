"use client";

import { Artwork, Text } from "@ws/ui";
import { useRouter } from "next/navigation";
import { Flow, FlowBody, FlowRow, FlowRows } from "../../_frame/flow";
import { addNamed } from "./actions";
import { artistPage, genrePage } from "./links";
import type { ArtistLine, GenreLine } from "./reads";

const KINDS = {
  artist: { page: artistPage, label: "The new artist's name", ask: "Add an artist by name" },
  genre: { page: genrePage, label: "The new genre's name", ask: "Add a genre by name" },
} as const;

const counted = (tracks: number) =>
  tracks ? `${tracks} ${tracks === 1 ? "track" : "tracks"}` : "No tracks";

/**
 * Every artist or every genre, in the order listeners browse them, each opening on its own page,
 * where it is renamed, moved and removed. The Line adds one by its name and opens it.
 */
export function Named(
  props: { kind: "artist"; all: ArtistLine[] } | { kind: "genre"; all: GenreLine[] },
) {
  const router = useRouter();
  const { page, label, ask } = KINDS[props.kind];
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
            {props.all.map((one) => (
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
              />
            ))}
          </FlowRows>
        ) : (
          <Text color="secondary">None yet.</Text>
        )}
      </FlowBody>
    </Flow>
  );
}
