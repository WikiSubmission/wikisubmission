"use client";

import { GlyphButton, MoonGlyph, SunGlyph, SwapGlyph } from "@ws/ui";
import type { ButtonHTMLAttributes } from "react";
import { useEffect, useRef, useState } from "react";
import { currentTheme, followTheme, type Theme } from "../lib/theme";

/**
 * Switches between the light and dark appearance and remembers the choice in this browser. The
 * device's appearance applies until a choice is saved. The button shows the other appearance.
 */
export function ThemeToggle(
  props: Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    "onClick" | "type" | "children" | "aria-label"
  >,
) {
  const [theme, setTheme] = useState<Theme | null>(null);
  const appearance = useRef<ReturnType<typeof followTheme> | null>(null);

  useEffect(() => {
    const subscription = followTheme(setTheme);
    appearance.current = subscription;
    return () => {
      subscription.stop();
      appearance.current = null;
    };
  }, []);

  const toggle = () => {
    appearance.current?.choose(currentTheme() === "dark" ? "light" : "dark");
  };

  return (
    <GlyphButton
      variant="glass"
      onClick={toggle}
      aria-label={
        theme === "dark" ? "Switch to the light appearance" : "Switch to the dark appearance"
      }
      {...props}
    >
      <SwapGlyph swapped={theme === "dark"} from={<MoonGlyph />} to={<SunGlyph />} />
    </GlyphButton>
  );
}
