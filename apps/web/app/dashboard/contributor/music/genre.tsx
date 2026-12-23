"use client";

import { Artwork } from "@ws/ui";
import { genreHref } from "../../../../lib/music";
import { Flow, FlowBody, FlowHead, FlowName } from "../../_frame/flow";
import { PublicPage } from "../../_frame/public-page";
import { RemoveRecord } from "../../_frame/remove-record";
import { removeGenre, setGenre } from "./actions";
import { placeWord } from "./artist";
import { genresHome } from "./links";
import type { GenreLine, TrackLine } from "./reads";
import { TrackRows } from "./rows";

/** One genre, as listeners browse them: its place among the others and its tracks. */
export function GenrePage({
  genre,
  order,
  tracks,
}: {
  genre: GenreLine;
  /** Every genre's id, as listeners browse them. */
  order: string[];
  tracks: TrackLine[];
}) {
  return (
    <Flow>
      <FlowBody>
        <FlowHead
          picture={<Artwork seed={genre.id} size="fill" />}
          name={<FlowName label="Name" value={genre.name} save={(v) => setGenre(genre.id, v)} />}
          parts={
            order.length > 1
              ? [placeWord("genres", order, genre.id), ` of ${order.length} genres.`]
              : ["The only genre."]
          }
          acts={
            <>
              {tracks.some((t) => t.live) ? (
                <PublicPage size="large" href={genreHref(genre.slug)} label="Open in music" />
              ) : null}
              <RemoveRecord
                label="Remove genre"
                note={
                  tracks.length
                    ? "Its tracks stay, filed under none. This cannot be undone."
                    : "This cannot be undone."
                }
                remove={() => removeGenre(genre.id)}
                back={genresHome}
                size="large"
              />
            </>
          }
        />
        <TrackRows title="Tracks" tracks={tracks} />
      </FlowBody>
    </Flow>
  );
}
