import type { ReactNode } from "react";
import { cn, focusRing } from "./cn.ts";
import { PlusGlyph } from "./icons.tsx";
import { Rail } from "./rail.tsx";

export interface PickTileProps {
  /** Its name, beneath the picture. */
  label: string;
  /** What it is known by, filling the tile: an `Artwork`, a `Geometry`, a portrait. */
  picture: ReactNode;
  selected: boolean;
  onSelect: () => void;
}

const TILE = "pick-tile group flex w-figure-pick shrink-0 flex-col items-center gap-sm";

/**
 * One of a set chosen by its picture, in place of a menu of names: a sound by its drawing, an
 * artist by their portrait. The chosen one rounds into a circle where it stands and the rest step
 * back, so the row neither moves nor grows. It stands in `PickTiles`.
 */
export function PickTile({ label, picture, selected, onSelect }: PickTileProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(TILE, "rounded-card", focusRing)}
    >
      <span className="pick-tile-picture relative isolate size-figure-pick overflow-hidden text-accent-ink">
        {picture}
      </span>
      <span className="text-caption w-full text-center font-medium text-ink-2 group-aria-pressed:text-ink-1">
        {label}
      </span>
    </button>
  );
}

/** The last of a set of picks: the way to add one, a plus on the fill. Pressed while it is asking. */
export function PickAdd({
  label,
  selected = false,
  onSelect,
}: Omit<PickTileProps, "picture" | "selected"> & { selected?: boolean }) {
  return (
    <PickTile
      label={label}
      selected={selected}
      onSelect={onSelect}
      picture={
        <span className="flex size-full items-center justify-center bg-fill text-ink-2">
          <PlusGlyph aria-hidden />
        </span>
      }
    />
  );
}

/** A row of picks that choose one thing, scrolling sideways past its width. */
export function PickTiles({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Rail role="group" aria-label={label} className="pick-tiles items-start gap-sm">
      {children}
    </Rail>
  );
}
