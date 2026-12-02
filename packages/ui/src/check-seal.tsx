import { designTokens } from "@ws/tokens";
import type { SVGProps } from "react";
import { cn } from "./cn.ts";

/**
 * The seal's edge: ten round scallops about the center of a 24 square, each an arc bulging out
 * between two points on the inner circle, worked out once.
 */
const SEAL = (() => {
  const n = 10;
  const inner = 9.4;
  const step = (2 * Math.PI) / n;
  const bump = inner * Math.sin(step / 2) * 1.12;
  const at = (i: number) => {
    const a = i * step - Math.PI / 2;
    return `${(12 + inner * Math.cos(a)).toFixed(2)} ${(12 + inner * Math.sin(a)).toFixed(2)}`;
  };
  let d = `M${at(0)}`;
  for (let i = 1; i <= n; i++) d += `A${bump.toFixed(2)} ${bump.toFixed(2)} 0 0 1 ${at(i)}`;
  return `${d}Z`;
})();

export type CheckSealProps = Omit<SVGProps<SVGSVGElement>, "children"> & {
  /** What it says to a screen reader; null (the default) where the words beside it say it. */
  label?: string | null;
};

/**
 * A standing condition that is as it should be, as a mark beside its words: a scalloped seal in the
 * success green with a white check (notifications on for a device). It came back from
 * the verified seal the vouching retired. Drawn here rather than taken from the glyph set, since it
 * is a mark in two colors, not an outline in the ink. Never a mark on a page where things merely
 * worked, which should carry no marks at all.
 */
export function CheckSeal({ label = null, className, ...props }: CheckSealProps) {
  const size = designTokens.icon.sm;
  const shape = {
    viewBox: "0 0 24 24",
    width: size,
    height: size,
    className: cn("inline-block shrink-0", className),
    ...props,
  };
  const seal = (
    <>
      <path d={SEAL} className="fill-success" />
      <path
        d="M7.8 12.4l2.8 2.8 5.6-5.9"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-accent-ink"
      />
    </>
  );
  return label ? (
    <svg role="img" aria-label={label} {...shape}>
      <title>{label}</title>
      {seal}
    </svg>
  ) : (
    <svg aria-hidden {...shape}>
      {seal}
    </svg>
  );
}
