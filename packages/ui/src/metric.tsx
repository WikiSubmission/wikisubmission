import type { CSSProperties } from "react";
import { Text } from "./text.tsx";

/** A figure and what it counts, sized to stay legible in a narrow card. */
export function Metric({
  value,
  note,
  danger = false,
  fitLength = value.length,
}: {
  value: string;
  note: string;
  danger?: boolean;
  /** Use the longest value in a row to keep neighboring figures the same size. */
  fitLength?: number;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-xs">
      <span className="fit-tile min-w-0">
        <Text
          as="span"
          font="numeral"
          {...(danger ? { color: "danger" as const } : {})}
          className="fit-numeral block whitespace-nowrap tabular-nums"
          style={{ "--fit-chars": Math.max(value.length, fitLength) } as CSSProperties}
        >
          {value}
        </Text>
      </span>
      <Text as="span" font="subhead">
        {note}
      </Text>
    </div>
  );
}
