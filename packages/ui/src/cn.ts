import { designTokens as t } from "@ws/tokens";
import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/* A group's names; its `note` is prose for people, not a token. */
const keys = (group: object, prefix = "") =>
  Object.keys(group)
    .filter((k) => k !== "note")
    .map((k) => prefix + k);

/*
 * tailwind-merge knows Tailwind's own scales, not the manifest's. Left alone it reads any
 * `text-<word>` as a color, so `text-title text-ink-1` would lose its role, and it keeps both of
 * `gap-sm gap-md` because neither name is on its scale. Every named scale the tokens
 * generate is listed here, taken from the manifest, so a caller's class replaces the primitive's.
 */
const spacing = [
  ...keys(t.space),
  ...keys(t["section-y"], "section-"),
  ...keys(t.icon, "icon-"),
  ...keys(t.figure, "figure-"),
  "hairline",
  "sheen-depth",
];
const durations = [...keys(t.motion.duration), "press"];

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: keys(t.type),
      spacing,
      radius: keys(t.radius),
      container: keys(t.screen),
      aspect: keys(t.aspect),
      ease: keys(t.motion.curve),
    },
    classGroups: {
      duration: [{ duration: durations }],
      z: [{ z: keys(t.layer) }],
    },
  },
});

/** Joins class names and lets a later utility replace an earlier one it conflicts with. */
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

/**
 * Keyboard focus only: an accent outline set off the control by the manifest's `focus` offset, so
 * it reads on an accent fill too. Apply to every interactive primitive.
 */
export const focusRing = "focus-ring outline-none";
