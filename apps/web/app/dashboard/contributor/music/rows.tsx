"use client";

import { Artwork } from "@ws/ui";
import { FlowPart, FlowRow, FlowRows } from "../../_frame/flow";
import { trackPage } from "./links";
import type { TrackLine } from "./reads";

/** Tracks in a list, each heard from its cover and opened by its row; nothing where there are none. */
export function TrackRows({ title, tracks }: { title: string; tracks: readonly TrackLine[] }) {
  if (!tracks.length) return null;
  return (
    <FlowPart title={title}>
      <FlowRows>
        {tracks.map((t) => (
          <FlowRow
            key={t.id}
            href={trackPage(t.id)}
            picture={
              <Artwork
                src={t.artwork}
                seed={t.id}
                drawing={t.drawing}
                glyph={!t.src}
                making={t.drawn && !t.artwork}
              />
            }
            title={t.title}
            note={[t.by.join(", "), t.live ? t.under : t.standing].filter(Boolean).join(", ")}
            recording={t.src ? { id: t.id, src: t.src } : null}
            duration={t.duration}
          />
        ))}
      </FlowRows>
    </FlowPart>
  );
}
