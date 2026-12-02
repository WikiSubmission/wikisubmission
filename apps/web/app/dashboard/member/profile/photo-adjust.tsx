"use client";

import { cn, focusRing, GlyphButton, HStack, MinusGlyph, PlusGlyph, Slider, VStack } from "@ws/ui";
import { type Dispatch, type SetStateAction, useEffect, useRef } from "react";
import {
  AVATAR_SIDE,
  type Crop,
  moveCrop,
  shareZoom,
  ZOOM_MAX,
  zoomCrop,
  zoomShare,
} from "../../../../lib/avatars";
import { drawFrame } from "./avatar-drawing";

/** One press of a zoom key or end, and of an arrow (a share of the frame), Shift four of them. */
const ZOOM_STEP = 1.1;
const MOVE_STEP = 0.04;
/** How far a wheel's line or a trackpad's pinch draws the photo in. */
const WHEEL_ZOOM = 0.002;
const PINCH_ZOOM = 0.01;

/**
 * A chosen photo, adjusted before it is sent: the square it keeps fills the frame, the corners
 * the circle leaves dimmed and the circle drawn in a hairline, so what shows is what goes. A drag
 * moves the photo (a mouse, a pen, a finger, with the pointer held), two fingers pinch it, and the
 * wheel or a trackpad's pinch draws it in or out; with the frame focused, the arrows move it and
 * plus and minus zoom it. The slider beneath zooms from filling the circle to four times that.
 * Nothing animates: each change draws at once, so Reduce Motion has nothing to still.
 */
export function PhotoAdjust({
  photo,
  crop,
  onCrop,
  disabled,
}: {
  photo: HTMLCanvasElement;
  crop: Crop;
  onCrop: Dispatch<SetStateAction<Crop>>;
  disabled: boolean;
}) {
  const frame = useRef<HTMLCanvasElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<number | null>(null);
  const { width, height } = photo;

  // The frame, drawn again with every change; its hairline is one of the screen's pixels.
  useEffect(() => {
    const canvas = frame.current;
    if (!canvas) return;
    const css = getComputedStyle(canvas);
    const shown = canvas.getBoundingClientRect().width || AVATAR_SIDE;
    drawFrame(canvas, photo, crop, {
      dim: css.getPropertyValue("--color-scrim").trim(),
      ink: css.getPropertyValue("--color-accent-ink").trim(),
      line: AVATAR_SIDE / shown,
    });
  }, [photo, crop]);

  // The wheel, as a listener of its own: React's is passive, and the page must not scroll under it.
  useEffect(() => {
    const canvas = frame.current;
    if (!canvas || disabled) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const by = Math.exp(-e.deltaY * (e.ctrlKey ? PINCH_ZOOM : WHEEL_ZOOM));
      onCrop((c) => zoomCrop(width, height, c, c.zoom * by));
    };
    canvas.addEventListener("wheel", wheel, { passive: false });
    return () => canvas.removeEventListener("wheel", wheel);
  }, [width, height, onCrop, disabled]);

  const shownWidth = () => frame.current?.getBoundingClientRect().width || AVATAR_SIDE;
  const spread = () => {
    const [a, b] = [...pointers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : null;
  };
  const zoomBy = (by: number) => onCrop((c) => zoomCrop(width, height, c, c.zoom * by));

  return (
    <VStack spacing="sm">
      <canvas
        ref={frame}
        width={AVATAR_SIDE}
        height={AVATAR_SIDE}
        role="img"
        tabIndex={disabled ? -1 : 0}
        aria-label="Your photo. Drag, or use the arrow keys, to move it; plus and minus zoom."
        aria-roledescription="Adjustable photo"
        className={cn(
          "size-figure-section shrink-0 cursor-grab touch-none self-center rounded-card active:cursor-grabbing",
          focusRing,
        )}
        onPointerDown={(e) => {
          if (disabled) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.focus();
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          pinch.current = spread();
        }}
        onPointerMove={(e) => {
          const was = pointers.current.get(e.pointerId);
          if (!was) return;
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointers.current.size === 1) {
            const across = shownWidth();
            const dx = e.clientX - was.x;
            const dy = e.clientY - was.y;
            onCrop((c) => moveCrop(width, height, c, dx, dy, across));
            return;
          }
          const now = spread();
          if (now && pinch.current) zoomBy(now / pinch.current);
          pinch.current = now;
        }}
        onPointerUp={(e) => {
          pointers.current.delete(e.pointerId);
          pinch.current = spread();
        }}
        onPointerCancel={(e) => {
          pointers.current.delete(e.pointerId);
          pinch.current = spread();
        }}
        onKeyDown={(e) => {
          if (disabled) return;
          const step = shownWidth() * MOVE_STEP * (e.shiftKey ? 4 : 1);
          const moves: Record<string, [number, number]> = {
            ArrowLeft: [-step, 0],
            ArrowRight: [step, 0],
            ArrowUp: [0, -step],
            ArrowDown: [0, step],
          };
          const move = moves[e.key];
          if (move) {
            e.preventDefault();
            onCrop((c) => moveCrop(width, height, c, move[0], move[1], shownWidth()));
          } else if (e.key === "+" || e.key === "=") {
            e.preventDefault();
            zoomBy(ZOOM_STEP);
          } else if (e.key === "-" || e.key === "_") {
            e.preventDefault();
            zoomBy(1 / ZOOM_STEP);
          }
        }}
      />
      <HStack spacing="xs">
        <GlyphButton
          aria-label="Zoom out"
          disabled={disabled}
          onClick={() => zoomBy(1 / ZOOM_STEP)}
        >
          <MinusGlyph />
        </GlyphButton>
        <Slider
          value={zoomShare(crop.zoom)}
          onChange={(share) => onCrop((c) => zoomCrop(width, height, c, shareZoom(share)))}
          label="Zoom"
          valueText={`${Math.round(crop.zoom * 10) / 10} times, at most ${ZOOM_MAX}`}
          disabled={disabled}
        />
        <GlyphButton aria-label="Zoom in" disabled={disabled} onClick={() => zoomBy(ZOOM_STEP)}>
          <PlusGlyph />
        </GlyphButton>
      </HStack>
    </VStack>
  );
}
