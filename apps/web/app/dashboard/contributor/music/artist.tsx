"use client";

import { Artwork } from "@ws/ui";
import { useRef } from "react";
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
  movesFrom,
  placeOf,
  useFlow,
} from "../../_frame/flow";
import { PublicPage } from "../../_frame/public-page";
import { RemoveRecord } from "../../_frame/remove-record";
import { removeArtist, reorder, setArtist, setArtistPicture } from "./actions";
import { musicHome } from "./links";
import type { ArtistLine, TrackLine } from "./reads";
import { TrackRows } from "./rows";
import { accepting, PICTURES, refusal, sendFile } from "./upload";

/** Where one of an ordered set stands, as a word that moves it. */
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
    value: String(at),
    choices: movesFrom(at, ids.length),
    save: (to) => reorder(kind, moved(ids, at, Number(to))),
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
                  back={musicHome}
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
  const { run, say } = useFlow();
  const file = useRef<HTMLInputElement>(null);
  const bring = async (brought: File) => {
    const why = refusal(brought, PICTURES);
    if (why) return say(why, "danger");
    await run(
      (async () => {
        const sent = await sendFile(`artists/${artist.id}`, brought, PICTURES);
        return "error" in sent ? sent.error : setArtistPicture(artist.id, sent.path);
      })(),
      "The picture is changed",
    );
  };
  return (
    <>
      <FlowPicture
        label={artist.picture ? "Change the picture" : "Add picture"}
        onPress={() => file.current?.click()}
      >
        <Artwork src={artist.picture} seed={artist.name} size="fill" />
      </FlowPicture>
      <input
        ref={file}
        type="file"
        hidden
        accept={accepting(PICTURES)}
        onChange={(e) => {
          const brought = e.target.files?.[0];
          e.target.value = "";
          if (brought) void bring(brought);
        }}
      />
    </>
  );
}
