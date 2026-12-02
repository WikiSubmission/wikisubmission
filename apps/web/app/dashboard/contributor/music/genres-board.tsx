import "server-only";

import { AddRecord } from "../../_frame/add-record";
import { addGenre } from "./actions";
import { genreSheet } from "./links";
import { OrderedBoard } from "./ordered-board";
import { genreLines } from "./reads";

/**
 * The genres in the order the bar above the music lists them, each with how many tracks it holds,
 * dragged into place by the grip. A genre with no published track stays out of the bar.
 */
export async function GenresBoard() {
  const list = await genreLines();
  const add = <AddRecord label="Add a genre" field="Name" add={addGenre} />;
  return (
    <OrderedBoard
      kind="genres"
      label="Genres"
      columns={[
        { key: "name", header: "Genre", name: true },
        { key: "tracks", header: "Tracks", kind: "mono", alignment: "trailing" },
      ]}
      toolbar={list.length ? <div>{add}</div> : undefined}
      empty="No genres yet."
      emptyAction={add}
      rows={list.map((g) => ({
        id: g.id,
        href: genreSheet(g.id),
        name: g.name,
        cells: { name: g.name, tracks: String(g.tracks) },
      }))}
    />
  );
}
