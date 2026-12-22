"use client";

import { useEffect } from "react";

/* The light's reach on a control this size: most of its longer side, held to what reads as a glow. */
const reach = (width: number, height: number) =>
  Math.max(36, Math.min(180, Math.max(width, height) * 0.9));

/**
 * Moves a pressed control's light beneath the pointer, as Liquid Glass lights from where it is
 * touched. One listener for the whole page writes where the pointer sits on the `press` control, the `swell` card,
 * the `PickTile` or the glass link or button under it; without it (before scripts, or with none) the light rises from the middle. Mount it
 * once at the root. It renders nothing.
 */
export function GlassLight() {
  useEffect(() => {
    const place = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const control = target?.closest<HTMLElement>(
        ".press, .swell, .swell-within, .pick-tile, :is(a, button):is(.bar-float, .glass-prominent, .glass-tinted)",
      );
      if (!control) return;
      const box = control.getBoundingClientRect();
      // A separate glass layer keeps the moving light out of the card's text and controls.
      const layer = control.firstElementChild;
      const light =
        layer instanceof HTMLElement && layer.classList.contains("swell-glass") ? layer : control;
      light.style.setProperty("--press-x", `${event.clientX - box.left}px`);
      light.style.setProperty("--press-y", `${event.clientY - box.top}px`);
      light.style.setProperty("--press-light-size", `${reach(box.width, box.height)}px`);
    };
    document.addEventListener("pointermove", place, { passive: true });
    document.addEventListener("pointerdown", place, { passive: true });
    return () => {
      document.removeEventListener("pointermove", place);
      document.removeEventListener("pointerdown", place);
    };
  }, []);
  return null;
}
