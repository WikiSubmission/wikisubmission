"use client";

import { type ComponentProps, useEffect, useRef, useState } from "react";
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

/* The slider's own measures (fields.tsx): a 6 bar in a 32 target, and the lens a press opens on it. */
const BAR = 6;
const TARGET = 32;
const REST = { w: 14, h: 10 };
const LENS = { w: 40, h: 26 };
const ROOM = { x: 32, y: 20 };
const OPTICS = { ...scaleOptics(sliderOptics, LENS.h / 120), refraction: 8, cornerRadius: 999 };

function Drawn({ value }: { value: number }) {
  const [width, setWidth] = useState(0);
  const press = useRef<Spring>({ x: 0, v: 0 });
  const held = useRef(false);
  const size = { width: width + ROOM.x * 2, height: TARGET + ROOM.y * 2 };

  const { canvasRef, invalidate } = useGlassCanvas({
    ...size,
    unit: 1,
    cursorLight: false,
    step(dt: number, still: boolean) {
      if (still) {
        press.current = { x: 0, v: 0 };
        return false;
      }
      return stepSpring(press.current, held.current ? 1 : 0, PRESS.omega, PRESS.zeta, dt);
    },
    draw(bg: CanvasRenderingContext2D) {
      const style = canvasRef.current ? getComputedStyle(canvasRef.current) : null;
      const color = (name: string) => style?.getPropertyValue(name).trim() ?? "";
      const middle = ROOM.y + TARGET / 2;
      drawTrack(bg, {
        x: ROOM.x,
        y: middle,
        length: width,
        height: BAR,
        fillEnd: ROOM.x + width * value,
        track: color("--color-fill"),
        accent: color("--color-ink-1"),
      });
      if (canvasRef.current?.parentElement) canvasRef.current.parentElement.dataset.drawn = "";
      return {
        ...pressedLens(press.current.x, REST, LENS, 0, OPTICS),
        visible: press.current.x > 0.02,
        x: ROOM.x + width * value,
        y: middle,
        stretchX: 1,
        stretchY: 1,
        shiftX: 0,
      };
    },
  });

  useEffect(() => {
    const host = canvasRef.current?.parentElement;
    if (!host) return;
    const watch = new ResizeObserver(() => setWidth(host.offsetWidth));
    watch.observe(host);
    const hold = (on: boolean) => () => {
      held.current = on && !host.querySelector("input:disabled");
      invalidate();
    };
    const down = hold(true);
    const up = hold(false);
    host.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      watch.disconnect();
      host.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      delete host.dataset.drawn;
    };
  }, [canvasRef, invalidate]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="glass-canvas"
      style={{ ...size, left: -ROOM.x, top: -ROOM.y }}
    />
  );
}

/**
 * The slider's bar drawn by the liquid glass engine: at rest the plain bar, and under a press a
 * clear lens that opens over the value and bends the bar as it is dragged. The range input above
 * it keeps the value, the keys and the name.
 */
export function SliderGlass(props: ComponentProps<typeof Drawn>) {
  return useLiquidGlass() ? <Drawn {...props} /> : null;
}
