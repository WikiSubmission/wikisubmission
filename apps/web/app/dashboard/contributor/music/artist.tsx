"use client";

import { Artwork } from "@ws/ui";
import { artistHref } from "../../../../lib/music";
import {
  Flow,
  FlowBody,
  FlowHead,
  FlowName,
  FlowPicture,
  FlowText,
  type FlowWord,
  moved,
  placeOf,
} from "../../_frame/flow";
import { PublicPage } from "../../_frame/public-page";
import { RemoveRecord } from "../../_frame/remove-record";
import { removeArtist, reorder, setArtist, setArtistPicture } from "./actions";
import { useBringPicture } from "./bring-picture";
import { artistsHome } from "./links";
import type { ArtistLine, TrackLine } from "./reads";
import { TrackRows } from "./rows";

/** Where one of an ordered set stands, as a word: pressed, another place is typed. */
export function placeWord(
  kind: "artists" | "genres",
  ids: readonly string[],
  id: string,
): FlowWord {
  const at = ids.indexOf(id);
  const place = placeOf(at);
  return {
    key: "place",
    text: `${place[0]?.toUpperCase()}${place.slice(1)}`,
    // Empty, so the question is in sight and a digit typed is the place, not added to the old one.
    ask: { prompt: `Which place, from 1 to ${ids.length}?` },
    save: async (typed) => {
      const to = Number(/\d+/u.exec(typed)?.[0]) - 1;
      if (!(to >= 0 && to < ids.length)) return `Type a number from 1 to ${ids.length}.`;
      return to === at ? null : reorder(kind, moved(ids, at, to));
    },
  };
}

/** One artist: their picture, name and place among the others, the words about them, their tracks. */
export function ArtistPage({
  artist,
  order,
  tracks,
}: {
  artist: ArtistLine;
  /** Every artist's id, as listeners browse them. */
  order: string[];
  tracks: TrackLine[];
}) {
  return (
    <Flow>
      <FlowBody>
        <FlowHead
          picture={<Portrait artist={artist} />}
          name={
            <FlowName
              label="Name"
              value={artist.name}
              save={(v) => setArtist(artist.id, "name", v)}
            />
          }
          parts={
            order.length > 1
              ? [placeWord("artists", order, artist.id), ` of ${order.length} artists.`]
              : ["The only artist."]
          }
          acts={
            <>
              {tracks.some((t) => t.live) ? (
                <PublicPage size="large" href={artistHref(artist.slug)} label="Open in music" />
              ) : null}
              {tracks.length ? null : (
                <RemoveRecord
                  label="Remove artist"
                  note="This cannot be undone."
                  remove={() => removeArtist(artist.id)}
                  back={artistsHome}
                  size="large"
                />
              )}
            </>
          }
        />
        <FlowText
          title="About"
          value={artist.bio}
          save={(v) => setArtist(artist.id, "bio", v)}
          placeholder="A few words about them"
        />
        <TrackRows title="Tracks" tracks={tracks} />
      </FlowBody>
    </Flow>
  );
}

/** An artist's picture, pressed to bring another. */
function Portrait({ artist }: { artist: ArtistLine }) {
  const { choose, field } = useBringPicture({
    folder: `artists/${artist.id}`,
    save: (path) => setArtistPicture(artist.id, path),
  });
  return (
    <>
      <FlowPicture label={artist.picture ? "Change the picture" : "Add picture"} onPress={choose}>
        <Artwork src={artist.picture} seed={artist.name} size="fill" />
      </FlowPicture>
      {field}
    </>
  );
}
