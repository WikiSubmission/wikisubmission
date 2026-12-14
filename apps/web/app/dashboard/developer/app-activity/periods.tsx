import { Table, TableRow } from "@ws/ui";
import { count } from "../../../../lib/format";

/** Compare the same three UTC windows for installs and saved history. */
export function Periods<T extends { days: number }>({
  label,
  periods,
  metrics,
}: {
  label: string;
  periods: T[];
  metrics: [string, (row: T) => number | null][];
}) {
  return (
    <Table
      label={label}
      columns={[
        { key: "metric", header: label, kind: "primary", wrap: true },
        ...periods.map(({ days }) => ({
          key: String(days),
          header: days === 1 ? "Today" : `${days} days`,
          kind: "mono" as const,
          alignment: "trailing" as const,
        })),
      ]}
    >
      {metrics.map(([name, read]) => (
        <TableRow
          key={name}
          cells={{
            metric: name,
            ...Object.fromEntries(
              periods.map((row) => {
                const value = read(row);
                return [row.days, value === null ? "" : count(value)];
              }),
            ),
          }}
        />
      ))}
    </Table>
  );
}
