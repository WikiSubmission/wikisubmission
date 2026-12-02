import type { ReactNode } from "react";
import { cn } from "./cn.ts";
import { Geometry } from "./geometry.tsx";
import type { GeometryTone } from "./geometry-seed.ts";

/**
 * The head of a record's own page, in the tone its card wore on the shelf, so opening a card
 * keeps its color: the plain tile at its full width, what the record is in white at the top and
 * its state at the bottom trailing corner, as on the card. Not a link.
 */
export function ToneBanner({
  tone,
  label,
  children,
  className,
}: {
  tone: GeometryTone;
  label?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "on-tile relative isolate flex min-w-0 flex-col gap-sm rounded-card p-md",
        className,
      )}
    >
      <Geometry seed={String(tone)} tone={tone} intensity="fill" plain />
      <div className="flex min-w-0 flex-col gap-xs">{children}</div>
      {label ? <span className="text-label-sm self-end">{label}</span> : null}
    </div>
  );
}
