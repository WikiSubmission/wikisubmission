"use client";

import { type ComponentProps, useEffect, useRef } from "react";
import { drawTrack, scaleOptics } from "./liquid-glass/controls/glass/draw";
import {
  PRESS,
  pressedLens,
  type Spring,
  sliderOptics,
  stepSpring,
} from "./liquid-glass/controls/glass/physics";
import { useGlassCanvas } from "./liquid-glass/controls/glass/useGlassCanvas";
import { useLiquidGlass } from "./liquid-glass.tsx";

/* The switch's own measures (fields.tsx): a 52 by 24 track, its 32 by 20 knob two in from the edge. */
const TRACK = { w: 52, h: 24 };
const KNOB = { w: 32, h: 20 };
const PAD = 2;
/* The room past the track the swollen lens and its shade need. */
const ROOM = { x: 24, top: 20, bottom: 40 };
/** How much larger than the knob the lens grows, and how fast the knob crosses. */
const LENS = 1.5;
const CROSS = { omega: 15, zeta: 0.7 };
const SIZE = { width: TRACK.w + ROOM.x * 2, height: TRACK.h + ROOM.top + ROOM.bottom };
const OPTICS = {
  ...scaleOptics(sliderOptics, (KNOB.h * LENS) / 120),
  refraction: 9,
  cornerRadius: 999,
};

function Drawn({
  checked,
  destructive,
  moving,
}: {
  checked: boolean;
  destructive: boolean;
  /** A hand turned it; otherwise the knob stands where its state says at once. */
  moving: boolean;
}) {
  const sim = useRef({
    at: { x: checked ? 1 : 0, v: 0 } as Spring,
    press: { x: 0, v: 0 } as Spring,
    held: false,
  });
  const on = checked ? 1 : 0;

  const { canvasRef, invalidate } = useGlassCanvas({
    ...SIZE,
    unit: 1,
    cursorLight: false,
    step(dt: number, still: boolean) {
      const s = sim.current;
      if (still || !moving) s.at = { x: on, v: 0 };
      if (still) {
        s.press = { x: 0, v: 0 };
        return false;
      }
      const crossing = Math.abs(s.at.x - on) > 0.08;
      const a = stepSpring(s.at, on, CROSS.omega, CROSS.zeta, dt);
      const b = stepSpring(s.press, s.held || crossing ? 1 : 0, PRESS.omega, PRESS.zeta, dt);
      return a || b;
    },
    draw(bg: CanvasRenderingContext2D) {
      const s = sim.current;
      const button = canvasRef.current?.parentElement;
      const style = button ? getComputedStyle(button) : null;
      const color = (name: string) => style?.getPropertyValue(name).trim() ?? "";
      const way = style?.direction === "rtl" ? -1 : 1;
      const middle = { x: ROOM.x + TRACK.w / 2, y: ROOM.top + TRACK.h / 2 };
      drawTrack(bg, {
        x: ROOM.x,
        y: middle.y,
        length: TRACK.w,
        height: TRACK.h,
        fillEnd: ROOM.x + TRACK.w,
        track: color("--color-fill-2"),
        accent: color(destructive ? "--color-danger" : "--color-tinted"),
        fillOpacity: Math.max(0, Math.min(1, s.at.x)),
      });
      if (button) button.dataset.drawn = "";
      const travel = TRACK.w - KNOB.w - PAD * 2;
      return {
        ...pressedLens(s.press.x, KNOB, { w: KNOB.w * LENS, h: KNOB.h * LENS }, 1, OPTICS),
        x: middle.x + way * (s.at.x - 0.5) * travel,
        y: middle.y,
        stretchX: 1,
        stretchY: 1,
        shiftX: 0,
        // The knob at rest is the accent's ink, white in both appearances.
        frostCenter: color("--color-accent-ink"),
        frostEdge: color("--color-accent-ink"),
      };
    },
  });

  useEffect(() => {
    const button = canvasRef.current?.parentElement as HTMLButtonElement | null | undefined;
    if (!button) return;
    const hold = (held: boolean) => () => {
      if (button.disabled) return;
      sim.current.held = held;
      invalidate();
    };
    const down = hold(true);
    const up = hold(false);
    button.addEventListener("pointerdown", down);
    for (const end of ["pointerup", "pointercancel", "pointerleave"] as const)
      button.addEventListener(end, up);
    return () => {
      button.removeEventListener("pointerdown", down);
      for (const end of ["pointerup", "pointercancel", "pointerleave"] as const)
        button.removeEventListener(end, up);
      delete button.dataset.drawn;
    };
  }, [canvasRef, invalidate]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="glass-canvas"
      style={{ ...SIZE, left: -ROOM.x, top: -ROOM.top }}
    />
  );
}

/**
 * The switch's track and knob drawn by the liquid glass engine, over the stylesheet's own: the
 * knob swells into clear glass that bends the track as it crosses, and settles white. It reads the
 * press from the button it lies in, which keeps the role, the keys and the click.
 */
export function SwitchGlass(props: ComponentProps<typeof Drawn>) {
  return useLiquidGlass() ? <Drawn {...props} /> : null;
}
