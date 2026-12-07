import "server-only";

import { Avatar, HStack } from "@ws/ui";
import { supabaseEnv } from "../../../../lib/auth/env";
import { musicUrl } from "../../../../lib/music";
import { AddRecord } from "../../_frame/add-record";
import { addArtist } from "./actions";
import { artistSheet } from "./links";
import { OrderedBoard } from "./ordered-board";
import { artistLines } from "./reads";

/**
 * The artists in the order listeners meet them, each with their picture and how many tracks are
 * theirs, dragged into place by the grip.
 */
export async function ArtistsBoard() {
  const list = await artistLines();
  const backend = supabaseEnv().url;
  const add = <AddRecord label="Add an artist" field="Name" add={addArtist} />;
  return (
    <OrderedBoard
      kind="artists"
      label="Artists"
      columns={[
        { key: "name", header: "Artist", name: true },
        { key: "tracks", header: "Tracks", kind: "mono", alignment: "trailing" },
      ]}
      toolbar={list.length ? <div>{add}</div> : undefined}
      empty="No artists yet."
      emptyAction={add}
      rows={list.map((a) => ({
        id: a.id,
        href: artistSheet(a.id),
        name: a.name,
        cells: {
          name: (
            <HStack as="span" spacing="xs" className="min-w-0">
              <Avatar
                name={a.name}
                src={a.image_path ? musicUrl(backend, a.image_path) : null}
                size="small"
              />
              <span className="min-w-0 truncate">{a.name}</span>
            </HStack>
          ),
          tracks: String(a.tracks),
        },
      }))}
    />
  );
}
