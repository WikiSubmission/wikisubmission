"use client";

import { Artwork, clock } from "@ws/ui";
import { genreHref } from "../../../../lib/music";
import { Flow, FlowBody, FlowHead, FlowName, FlowText, type FlowWord } from "../../_frame/flow";
import { PublicPage } from "../../_frame/public-page";
import { RemoveRecord } from "../../_frame/remove-record";
import { removeGenre, setGenre } from "./actions";
import { placeWord } from "./artist";
import { musicHome } from "./links";
import type { GenreLine, TrackLine } from "./reads";
import { TrackRows } from "./rows";

const WORDS = [
  { value: "none", label: "Never sung" },
  { value: "optional", label: "Sung or not" },
  { value: "required", label: "Always sung" },
];
const PASSAGES = [
  { value: "none", label: "Never from verses" },
  { value: "optional", label: "From verses or not" },
  { value: "required", label: "Always from verses" },
];
const saying = (options: typeof WORDS, value: string) =>
  options.find((o) => o.value === value)?.label.toLowerCase() ?? value;

/**
 * One genre: its place among the others, its tracks, and how the studio writes in it. One with
 * nothing said of how it is written is only for the tracks people bring.
 */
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
  const { notes } = genre;
  const set = (fact: string) => (v: string) => setGenre(genre.id, fact, v);
  const written = notes !== null && notes.instructions !== "";
  const choice = (key: "words" | "passage", options: typeof WORDS): FlowWord => ({
    key,
    text: saying(options, notes?.[key] ?? "none"),
    value: notes?.[key] ?? "none",
    choices: options,
    save: set(key),
  });
  const sung = choice("words", WORDS);
  return (
    <Flow>
      <FlowBody>
        <FlowHead
          picture={<Artwork seed={genre.id} size="fill" />}
          name={<FlowName label="Name" value={genre.name} save={set("name")} />}
          parts={[
            ...(order.length > 1
              ? [placeWord("genres", order, genre.id), ` of ${order.length} genres.`]
              : ["The only genre."]),
            ...(written
              ? [
                  " Tracks made in it are ",
                  sung,
                  ", ",
                  choice("passage", PASSAGES),
                  ", about ",
                  {
                    key: "seconds",
                    text: clock(notes.seconds),
                    ask: { prompt: "How long is one? 3:30", value: clock(notes.seconds) },
                    save: set("seconds"),
                  } satisfies FlowWord,
                  " long.",
                ]
              : []),
          ]}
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
                back={musicHome}
                size="large"
              />
            </>
          }
        />
        <FlowText
          title="How it is written"
          value={notes?.instructions ?? ""}
          save={set("instructions")}
          placeholder="What it is for and how its music is written. Until this is said, nothing is made in it."
        />
        <TrackRows title="Tracks" tracks={tracks} />
      </FlowBody>
    </Flow>
  );
}
