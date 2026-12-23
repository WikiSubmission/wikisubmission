import type { ReactNode } from "react";
import { cn, focusRing } from "./cn.ts";
import { PauseGlyph, PlayGlyph, PlusGlyph } from "./icons.tsx";
import { Rail } from "./rail.tsx";

export interface PickTileProps {
  /** Its name, beneath the picture. */
  label: string;
  /** What it is known by, filling the tile: an `Artwork`, a `Geometry`, a portrait. */
  picture: ReactNode;
  selected: boolean;
  /** What stands until another is picked: chosen, it leaves the rest as they are. */
  standing?: boolean;
  /** Where it is something heard, whether it plays now: pressing it plays it, and pauses it again. */
  plays?: "playing" | "paused" | undefined;
  onSelect: () => void;
  /**
   * One control over the top trailing corner, a small glass one: the way to the thing itself, with
   * no need to pick it. There under the pointer or with the focus, and always on a touch screen.
   */
  action?: ReactNode;
}

const TILE = "pick-tile group flex w-figure-pick shrink-0 flex-col items-center gap-sm";

/**
 * One of a set chosen by its picture, in place of a menu of names: a sound by its drawing, an
 * artist by their portrait. The chosen one rounds into a circle where it stands and the rest step
 * back, so the row neither moves nor grows. Under the pointer a tile swells, lights and starts to
 * round toward the circle it would become. One that is heard says so with a play mark and is heard as
 * it is picked, so a set is listened through by picking. It stands in `PickTiles`.
 */
export function PickTile({
  label,
  picture,
  selected,
  standing = false,
  plays,
  onSelect,
  action,
}: PickTileProps) {
  const tile = (
    <button
      type="button"
      aria-pressed={selected}
      data-standing={standing || undefined}
      onClick={onSelect}
      className={cn(TILE, "rounded-card", focusRing)}
    >
      <span className="pick-tile-picture relative isolate size-figure-pick overflow-hidden text-accent-ink">
        {picture}
        {plays ? (
          <span aria-hidden data-on={plays === "playing" || undefined} className="pick-tile-glyph">
            {plays === "playing" ? <PauseGlyph /> : <PlayGlyph />}
          </span>
        ) : null}
      </span>
      <span className="text-caption w-full text-center font-medium text-ink-2 transition-colors duration-fast group-hover:text-ink-1 group-aria-pressed:text-ink-1">
        {label}
      </span>
    </button>
  );
  return action ? (
    <div className="group relative shrink-0">
      {tile}
      <span className="pick-tile-action hover-reveal absolute flex">{action}</span>
    </div>
  ) : (
    tile
  );
}

/**
 * The way to add one to a set of picks, a plus on the fill: the last of a set that is mostly chosen
 * from, the first of one that grows. Pressed while it is asking.
 */
export function PickAdd({
  label,
  selected = false,
  onSelect,
}: Omit<PickTileProps, "picture" | "selected" | "standing" | "plays" | "action"> & {
  selected?: boolean;
}) {
  return (
    <PickTile
      label={label}
      selected={selected}
      onSelect={onSelect}
      picture={
        <span className="flex size-full items-center justify-center bg-fill text-ink-2 transition-colors duration-fast group-hover:text-ink-1">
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
