"use client";

import { Artwork, GlyphButton, PhotoGlyph, PickAdd, PickTile, PickTiles, TrashGlyph } from "@ws/ui";
import { type ComponentProps, useState } from "react";
import { type FlowLine, type Save, useFlow } from "../../_frame/flow";
import { RemoveDialog } from "../../_frame/remove-record";
import { useBringPicture } from "./bring-picture";

/** A picture drawn for something, the newest first where they are listed. */
export interface Drawn {
  id: string;
  path: string;
  src: string | null;
}

/** What the Line asks while a picture is open to be changed. `a` is what it is called: "cover". */
export const drawingLine = ({
  a,
  drawn,
  drawing,
  stalled = false,
  needs,
  onClear,
  send,
}: {
  a: "cover" | "picture";
  drawn: readonly Drawn[];
  /** Whether one is being drawn already. */
  drawing: boolean;
  /** It has waited so long that the studio may not be running. */
  stalled?: boolean;
  /** What has to be said before one can be drawn. */
  needs?: string | undefined;
  onClear: () => void;
  send: (note: string) => Save;
}): FlowLine => ({
  label: `What the ${a} should show`,
  placeholder: stalled
    ? "Nothing has started: the studio may not be running."
    : drawing
      ? `A ${a} is being drawn`
      : needs
        ? needs
        : a === "picture"
          ? "Anything different this time?"
          : drawn.length
            ? "Describe another cover"
            : "What should the picture show?",
  about: { label: `The ${a}`, onClear },
  // A reciter's picture has a standard prompt, so a press is enough each time. A cover is described
  // once there are some, since a press on its own read as the way to choose one, and drew another.
  whenEmpty:
    drawing || needs
      ? undefined
      : !drawn.length
        ? `Draw a ${a}`
        : a === "picture"
          ? "Draw another"
          : undefined,
  icon: <PhotoGlyph aria-hidden />,
  send: needs ? async () => needs : send,
});

/** The pictures drawn for something, the one it wears chosen, and the way to bring one. */
export function DrawnPictures({
  a,
  drawn,
  worn,
  src,
  plain,
  folder,
  bucket,
  wear,
  remove,
}: {
  a: "cover" | "picture";
  drawn: readonly Drawn[];
  /** Where the one it wears is kept, or empty, and its address. */
  worn: string;
  src: string | null;
  /** What it looks like without one. */
  plain: Pick<ComponentProps<typeof Artwork>, "seed" | "drawing">;
  folder: string;
  bucket?: string;
  wear: (path: string) => Promise<string | null>;
  remove: (id: string) => Promise<string | null>;
}) {
  const { editable, run, say } = useFlow();
  // The one asked about stays while its question lowers.
  const [going, setGoing] = useState<string | null>(null);
  const [asked, setAsked] = useState(false);
  const back = () => wear(worn);
  const bring = useBringPicture({
    folder,
    ...(bucket ? { bucket } : {}),
    said: `The ${a} is changed`,
    save: wear,
    undo: back,
  });
  const choose = (path: string) =>
    path === worn ? undefined : void run(wear(path), `The ${a} is changed`, back);
  return (
    <div className="enter">
      <PickTiles label={a === "cover" ? "Covers" : "Pictures"}>
        {/* First, so a row of many never puts it out of sight. */}
        <PickAdd label="Add picture" onSelect={bring.choose} />
        {/* One someone brought is not among those drawn, so it stands first while it is shown. */}
        {worn && !drawn.some((d) => d.path === worn) ? (
          <PickTile
            label="Added"
            selected
            onSelect={() => {}}
            picture={<Artwork src={src} seed={plain.seed} size="fill" />}
          />
        ) : null}
        {drawn.map((d, i) => (
          <PickTile
            key={d.id}
            label={i === 0 ? "Latest" : `${drawn.length - i}`}
            selected={d.path === worn}
            onSelect={() => choose(d.path)}
            picture={<Artwork src={d.src} seed={plain.seed} size="fill" />}
            // The one it wears stays until another is chosen.
            action={
              editable && d.path !== worn ? (
                <GlyphButton
                  variant="glass"
                  aria-label={`Remove ${a}`}
                  title="Remove"
                  onClick={() => {
                    setGoing(d.id);
                    setAsked(true);
                  }}
                >
                  <TrashGlyph />
                </GlyphButton>
              ) : undefined
            }
          />
        ))}
        {drawn.length || worn ? (
          <PickTile
            label="Plain"
            selected={!worn}
            onSelect={() => choose("")}
            picture={<Artwork {...plain} size="fill" />}
          />
        ) : null}
      </PickTiles>
      {going ? (
        <RemoveDialog
          open={asked}
          onClose={() => setAsked(false)}
          title={`Remove ${a}`}
          note="This cannot be undone."
          remove={() => remove(going)}
          onRemoved={() => {
            setAsked(false);
            say(`The ${a} is removed`);
          }}
        />
      ) : null}
      {bring.field}
    </div>
  );
}
