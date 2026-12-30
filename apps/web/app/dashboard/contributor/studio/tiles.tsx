"use client";

import { Artwork, Button, MediaTile, Segmented, SegmentedItem, Spacer, Text } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlbumPicture } from "../../../../components/studio/album-picture";
import { natureMark } from "../../../../components/studio/nature-mark";
import { StudioPicture } from "../../../../components/studio/studio-picture";
import { justMade } from "../../../../lib/dashboard/coded";
import {
  countOf,
  mixes,
  type Shelf,
  type State,
  states,
  type TeamFile,
  typeOf,
} from "../../../../lib/studio";
import { FlowFoot, useFlow } from "../../_frame/flow";
import { MOST_TOGETHER, readable } from "./filing";
import { collectionPage, filePage, setPage } from "./links";
import type { Files, Shown } from "./reads";
import { capital, keptBy } from "./yours";

const lower = (s: string) => s.toLowerCase();

/** A collection by its first files, with whose it is where it is not the viewer's. */
export function CollectionTile({ held, state }: { held: Shown; state: State | null }) {
  const count = held.pieces ? countOf(held.firsts, held.pieces) : "empty";
  return (
    <MediaTile
      mark={natureMark(held.firsts)}
      href={collectionPage(held, state)}
      artwork={
        held.firsts.length ? (
          <AlbumPicture album={{ ...held, picture: null }} marked />
        ) : (
          <Artwork
            src={null}
            seed={held.id}
            size="fill"
            className="aspect-artwork w-full rounded-card"
          />
        )
      }
      title={held.title}
      subtitle={capital(held.mine ? count : `${keptBy(held)}, ${count}`)}
    />
  );
}

const STANDS = [[null, "All"], ...Object.entries(states)] as [State | null, string][];

/** Where the files stand, as a choice of which are shown. */
export function Stands({ state, go }: { state: State | null; go: (state: State | null) => void }) {
  return (
    <Segmented size="large" aria-label="Where they stand">
      {STANDS.map(([value, label]) => (
        <SegmentedItem key={label} as="button" selected={state === value} onClick={() => go(value)}>
          {label}
        </SegmentedItem>
      ))}
    </Segmented>
  );
}

/** Files that open on their pages, and are chosen by the mark on their pictures to be set together. */
export function useChosen({ files, yours }: Files, shelf: Shelf | null = null) {
  const marked = mixes(shelf);
  const { editable } = useFlow();
  const router = useRouter();
  const [chosen, setChosen] = useState<string[]>([]);
  // What never arrived whole is not set with others.
  const open = editable ? files.filter((a) => readable(a) && yours.includes(a.id)) : [];
  const toggle = (id: string) =>
    setChosen((was) => (was.includes(id) ? was.filter((x) => x !== id) : [...was, id]));
  return {
    setChosen,
    tile: (file: TeamFile) => (
      <MediaTile
        key={file.id}
        href={filePage(file)}
        artwork={<StudioPicture file={file} marked={marked} />}
        mark={marked ? natureMark([file]) : null}
        title={file.title}
        subtitle={
          file.state === "draft" && file.mime ? `Unlisted, ${lower(typeOf(file))}` : typeOf(file)
        }
        onChoose={open.some((a) => a.id === file.id) ? () => toggle(file.id) : undefined}
        chosen={chosen.length ? chosen.includes(file.id) : undefined}
      />
    ),
    foot: chosen.length ? (
      <FlowFoot label="Chosen files">
        <Text as="span" font="label" aria-live="polite">
          {chosen.length > MOST_TOGETHER
            ? `${chosen.length} chosen, ${MOST_TOGETHER} at most`
            : `${chosen.length} chosen`}
        </Text>
        <Spacer />
        <Button onClick={() => setChosen([])}>Cancel</Button>
        {open.some((a) => !chosen.includes(a.id)) ? (
          <Button onClick={() => setChosen([...new Set([...chosen, ...open.map((a) => a.id)])])}>
            Choose all
          </Button>
        ) : null}
        <Button
          variant="primary"
          disabled={chosen.length > MOST_TOGETHER}
          onClick={() => {
            // Those just added are chosen before the page has read them, so only their ids are known.
            const all = chosen.map((id) => files.find((f) => f.id === id) ?? justMade(id));
            const [first] = all;
            if (first) router.push(all.length === 1 ? filePage(first) : setPage(all));
          }}
        >
          Edit
        </Button>
      </FlowFoot>
    ) : null,
  };
}
