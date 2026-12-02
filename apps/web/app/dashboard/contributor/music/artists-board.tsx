import "server-only";

import { Avatar } from "@ws/ui";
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
            <span className="flex min-w-0 items-center gap-xs">
              <Avatar
                name={a.name}
                src={a.image_path ? musicUrl(backend, a.image_path) : null}
                size="small"
              />
              <span className="truncate">{a.name}</span>
            </span>
          ),
          tracks: String(a.tracks),
        },
      }))}
    />
  );
}
