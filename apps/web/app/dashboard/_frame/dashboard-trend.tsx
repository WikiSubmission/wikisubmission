"use client";

import {
  type Bar,
  Bars,
  HStack,
  Metric,
  Segmented,
  SegmentedItem,
  Table,
  TableRow,
  Text,
  TrendLine,
} from "@ws/ui";
import { type ReactNode, useEffect, useState } from "react";
import { completedDayChange, trendPeriods, trendSeries } from "../../../lib/dashboard/trend";
import { count, plural } from "../../../lib/format";
import { ChartFrame, ChartRange } from "./chart-frame";

/** All charts end today. Only an account balance carries earlier days into the selected period. */
export function DashboardTrend({
  label,
  bars,
  mode = "daily",
  summary,
  headline,
  rows,
  columns,
  footnote,
  periodNotes,
  measure,
  unit = "count",
}: {
  label: string;
  bars: Bar[];
  mode?: "daily" | "accounts" | "activity";
  summary?: ReactNode;
  headline?: { heading?: ReactNode; note: string };
  rows?: Record<string, Record<string, string>>;
  columns?: "runs" | "days";
  footnote?: ReactNode;
  periodNotes?: Record<number, string>;
  measure?: "answers" | "notifications" | "accounts";
  unit?: "count" | "cents";
}) {
  const [total, setTotal] = useState(mode === "accounts");
  const [period, setPeriod] = useState("30d");
  const today = useTodayName();
  const periods = trendPeriods(bars, mode === "accounts");
  const periodName = (label: string) => (columns === "runs" ? label.replace("d", " runs") : label);
  const selected = periods.find((p) => p.label === period) ?? periods.at(-1);
  const series = trendSeries(bars, selected?.days ?? bars.length, total, mode === "accounts");
  const title = total
    ? mode === "accounts"
      ? "Registered accounts"
      : `${label.replace(" by day", "")} · Running total`
    : label;
  const latest = bars.at(-1)?.value ?? 0;
  const value = mode === "accounts" ? bars.reduce((sum, bar) => sum + bar.value, 0) : latest;
  const change = headline ? completedDayChange(bars, mode === "accounts") : null;
  const sum = measure ? bars.slice(-series.length).reduce((n, bar) => n + bar.value, 0) : 0;
  const span = series.length === 1 ? "today" : `in the last ${series.length} days`;
  const summaryText = !series.length
    ? null
    : measure === "answers"
      ? `${plural(sum, "answer", "answers")} ${span}.`
      : measure === "notifications"
        ? `${plural(sum, "message", "messages")} sent ${span} across push and email, including test pings.`
        : measure === "accounts"
          ? `${plural(sum, "new account", "new accounts")} ${span}.`
          : null;
  if (!bars.length) {
    return (
      <ChartFrame title={label} heading={headline?.heading}>
        <Text font="subhead">No reports yet.</Text>
      </ChartFrame>
    );
  }
  return (
    <ChartFrame
      heading={headline?.heading}
      footnote={
        summaryText ? (
          <>
            {summaryText} {periodNotes?.[series.length]} {footnote}
          </>
        ) : (
          (periodNotes?.[series.length] ?? footnote)
        )
      }
      title={title}
      table={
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
      }
      controls={
        periods.length > 1 ? (
          <ChartRange
            label={label}
            options={periods.map((p) => ({ value: p.label, label: periodName(p.label) }))}
            value={selected?.label}
            onChange={setPeriod}
          />
        ) : null
      }
      footer={
        mode !== "daily" ? (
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
        ) : null
      }
    >
      {headline ? (
        <Metric
          value={count(value)}
          note={headline.note}
          aside={
            change ? (
              <Text
                as="span"
                font="label-sm"
                color={change.up ? "success" : "danger"}
                className="tabular-nums"
              >
                {change.text}{" "}
                <Text as="span" font="caption" color="secondary">
                  {change.dates}
                </Text>
              </Text>
            ) : null
          }
        />
      ) : null}
      <div className="pointer-events-auto mt-auto min-w-0">
        {columns ? (
          <Bars unit={unit} key={selected?.label} label={label} bars={series} />
        ) : (
          <TrendLine
            live
            today={today}
            key={`${selected?.label}-${total}`}
            label={title}
            bars={series}
            compact={!!headline}
            scale={total ? "range" : "zero"}
          />
        )}
      </div>
    </ChartFrame>
  );
}

/** What today is called on a chart of UTC days: named as UTC's while the reader's date is another. */
function useTodayName() {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const now = new Date();
    setAway(now.getDate() !== now.getUTCDate());
  }, []);
  return away ? "Today in UTC" : "Today";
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
