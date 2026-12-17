"use client";

import {
  type Bar,
  Bars,
  HStack,
  Segmented,
  SegmentedItem,
  Select,
  Table,
  TableRow,
  TrendLine,
  VStack,
} from "@ws/ui";
import { type ReactNode, useState } from "react";
import { trendPeriods, trendSeries } from "../../../lib/dashboard/trend";
import { ChartHeader } from "./chart-header";

/** All charts end today. Only an account balance carries earlier days into the selected period. */
export function DashboardTrend({
  label,
  bars,
  mode = "daily",
  summary,
  rows,
  columns,
  caption,
}: {
  label: string;
  bars: Bar[];
  mode?: "daily" | "accounts" | "activity";
  summary?: ReactNode;
  rows?: Record<string, Record<string, string>>;
  columns?: "runs" | "days";
  caption?: ReactNode;
}) {
  const [total, setTotal] = useState(mode === "accounts");
  const [period, setPeriod] = useState("30d");
  const periods = trendPeriods(bars, mode === "accounts");
  const periodName = (label: string) => (columns === "runs" ? label.replace("d", " runs") : label);
  const selected = periods.find((p) => p.label === period) ?? periods.at(-1);
  const series = trendSeries(bars, selected?.days ?? bars.length, total, mode === "accounts");
  const title = total
    ? mode === "accounts"
      ? "Registered accounts"
      : label.replace(" by day", "") + " · Running total"
    : label;
  return (
    <VStack spacing="sm">
      <ChartHeader
        title={title}
        table={
          series.length ? (
            <>
              {summary}
              <TrendTable
                series={series}
                rows={rows}
                title={title}
                total={total}
                runs={columns === "runs"}
              />
            </>
          ) : null
        }
      >
        {periods.length > 1 ? (
          <Select
            aria-label={`${label} time range`}
            value={selected?.label}
            onChange={(e) => setPeriod(e.currentTarget.value)}
          >
            {periods.map((p) => (
              <option key={p.label} value={p.label}>
                {periodName(p.label)}
              </option>
            ))}
          </Select>
        ) : null}
      </ChartHeader>
      {columns ? (
        <Bars key={selected?.label} label={label} bars={series} caption={caption} />
      ) : (
        <TrendLine
          key={`${selected?.label}-${total}`}
          label={title}
          bars={series}
          scale={total ? "range" : "zero"}
        />
      )}
      {mode !== "daily" ? (
        <HStack spacing="sm" wrap className="justify-between">
          <Segmented aria-label={`${label} chart view`}>
            <SegmentedItem as="button" selected={!total} onClick={() => setTotal(false)}>
              Daily
            </SegmentedItem>
            <SegmentedItem as="button" selected={total} onClick={() => setTotal(true)}>
              Total
            </SegmentedItem>
          </Segmented>
        </HStack>
      ) : null}
    </VStack>
  );
}

function TrendTable({
  series,
  rows,
  title,
  total,
  runs,
}: {
  series: Bar[];
  rows: Record<string, Record<string, string>> | undefined;
  title: string;
  total: boolean;
  runs: boolean;
}) {
  const fields = !total && rows ? Object.keys(Object.values(rows)[0] ?? {}) : [];
  const hasDetail = !fields.length && series.some((bar) => bar.detail);
  return (
    <Table
      label={title}
      columns={[
        { key: "date", header: runs ? "Run" : "Date", kind: "primary" },
        ...(fields.length
          ? fields.map((field) => ({
              key: field,
              header: field,
              kind: "mono" as const,
              alignment: "trailing" as const,
            }))
          : [
              {
                key: "value",
                header: total ? "Total" : "Value",
                kind: "mono" as const,
                alignment: "trailing" as const,
              },
              ...(hasDetail ? [{ key: "detail", header: "Details", wrap: true }] : []),
            ]),
      ]}
    >
      {series
        .slice()
        .reverse()
        .map((bar) => (
          <TableRow
            key={bar.key}
            cells={{
              date: runs ? bar.label : bar.key,
              ...(fields.length ? rows?.[bar.key] : { value: bar.text, detail: bar.detail }),
            }}
          />
        ))}
    </Table>
  );
}
