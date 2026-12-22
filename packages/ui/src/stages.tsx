"use client";

import { type CSSProperties, useEffect, useState } from "react";
import { cn } from "./cn.ts";

export interface Stage {
  /** A word or two: "Music", "Recording". */
  label: string;
  state: "done" | "now" | "next";
  /** When the one under way began, as a date the server gave. */
  since?: string | null;
  /** How many seconds it usually takes, which sets the pace its bar fills at. */
  usual?: number;
}

/**
 * Work made in steps, each a bar with its name: those done are full, the one under way fills at the
 * pace it usually takes and slows before the end, since only the step itself says it is over.
 */
export function Stages({ label, stages }: { label: string; stages: readonly Stage[] }) {
  return (
    <ol aria-label={label} className="stages">
      {stages.map((s) => (
        <li key={s.label} aria-current={s.state === "now" ? "step" : undefined}>
          <span aria-hidden className="block h-xs overflow-hidden rounded-pill bg-fill">
            <StageBar key={`${s.state}${s.since ?? ""}`} stage={s} />
          </span>
          <span
            className={cn(
              "text-caption font-medium",
              s.state === "now" ? "text-ink-1" : "text-ink-3",
            )}
          >
            {s.label}
          </span>
        </li>
      ))}
    </ol>
  );
}

function StageBar({ stage: { state, since, usual = 30 } }: { stage: Stage }) {
  // Placed once, on the client: the page reads again as it runs, and the bar must not start over.
  const [run, setRun] = useState<number | null>(null);
  useEffect(() => {
    if (state === "now") setRun(since ? Math.max(0, (Date.now() - Date.parse(since)) / 1000) : 0);
  }, [state, since]);
  if (state === "next") return null;
  return (
    <span
      className={cn(
        "block h-full rounded-pill",
        state === "done" ? "w-full bg-ink-3" : "stage-now bg-accent",
      )}
      data-run={run === null ? undefined : ""}
      style={{ "--run": `${-(run ?? 0)}s`, "--usual": `${usual * 2}s` } as CSSProperties}
    />
  );
}
