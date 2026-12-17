import { Card, cn, type GeometryTone, HStack, Text, VStack } from "@ws/ui";
import { type DaySpend, dollars } from "../../../../lib/ai/spend";
import { running, stopped } from "../../../../lib/dashboard/index-runs";
import { count, dayOf } from "../../../../lib/format";
import { DashboardTrend } from "../../_frame/dashboard-trend";
import { agoWords } from "../../_frame/when";
import type { IndexRun } from "./reads";

/* The tile tones as fills, literal so Tailwind sees them, in the groups' fixed order. */
const TONE_FILL = {
  indigo: "bg-tile-indigo",
  teal: "bg-tile-teal",
  sage: "bg-tile-sage",
  amber: "bg-tile-amber",
  rose: "bg-tile-rose",
  plum: "bg-tile-plum",
} as const satisfies Record<GeometryTone, string>;

/**
 * The library's makeup: one bar of the passages the assistant reads, split by kind of source in
 * the groups' order and tones, a hairline of surface between the segments, and beneath it each
 * kind named with its share and the sources it holds, on a card as every chart is. The share is
 * text, so the bar is never the only way to read it.
 */
export function ShareBar({
  segments,
  total,
}: {
  segments: Array<{
    id: string;
    title: string;
    tone: GeometryTone;
    passages: number;
    sources: string[];
  }>;
  total: number;
}) {
  const percent = (n: number) => `${Math.max(1, Math.round((n / total) * 100))}%`;
  return (
    <Card>
      <VStack spacing="md">
        <HStack
          role="img"
          aria-label={segments.map((s) => `${s.title} ${percent(s.passages)}`).join(", ")}
          spacing="xs"
          alignment="stretch"
          className="h-sm w-full"
        >
          {segments.map((s) => (
            <span
              key={s.id}
              title={`${s.title}: ${count(s.passages)} passages`}
              className={cn("min-w-xs rounded-pill", TONE_FILL[s.tone])}
              style={{ flexGrow: s.passages }}
            />
          ))}
        </HStack>
        <HStack wrap spacing="md" alignment="top">
          {segments.map((s) => (
            <VStack key={s.id} spacing="xs" className="min-w-0">
              <HStack spacing="xs">
                <span aria-hidden className={cn("size-icon-sm rounded-pill", TONE_FILL[s.tone])} />
                <Text as="span" font="label-sm">
                  {s.title}
                </Text>
                <Text as="span" font="subhead" className="tabular-nums">
                  {percent(s.passages)}
                </Text>
              </HStack>
              <Text as="span" font="caption">
                {s.sources.join(", ")}
              </Text>
            </VStack>
          ))}
        </HStack>
      </VStack>
    </Card>
  );
}

/**
 * The indexer's activity: a bar a run, oldest first, as tall as the passages it embedded against
 * the most any of them did; a run that embedded nothing a stub in the fill, a run that stopped
 * the danger ink, on a card as every chart is. Pointing at a bar reads the run: when, what it
 * embedded, what it changed.
 */
export function ActivityBars({ runs }: { runs: IndexRun[] }) {
  return (
    <Card>
      <DashboardTrend
        columns="runs"
        footnote="Each bar shows how many passages the indexer processed in one run. Red marks a run that stopped with an error."
        label="Passages embedded by run"
        bars={runs.map((r) => {
          const stop = stopped(r);
          const going = running(r);
          return {
            key: String(r.id),
            value: r.passages_embedded,
            text: going ? "running" : `${count(r.passages_embedded)} passages`,
            label: going ? `began ${agoWords(r.started_at)}` : agoWords(r.finished_at),
            detail: going
              ? "Still going"
              : stop
                ? "Stopped with an error"
                : `${count(r.documents_changed)} of ${count(r.documents_seen)} documents changed${
                    r.documents_failed ? `, ${count(r.documents_failed)} failed` : ""
                  }${r.positions_embedded ? `, ${count(r.positions_embedded)} positions embedded` : ""}`,
            tone: stop ? "danger" : r.passages_embedded > 0 ? "accent" : "quiet",
          };
        })}
      />
    </Card>
  );
}

/**
 * What a provider cost, a bar a day, oldest first, as tall as the day's bill against the dearest
 * day; a day with no bill a stub in the fill. Pointing at a bar reads the day: its date, its
 * dollars, and its requests or tokens.
 */
export function CostBars({ days, maker }: { days: DaySpend[]; maker: string }) {
  const requests = days.some((day) => day.requests !== null);
  return (
    <Card>
      <DashboardTrend
        columns="days"
        label={`${maker} daily cost`}
        rows={Object.fromEntries(
          days.map((d) => [
            d.date,
            {
              ...(requests ? { Requests: d.requests === null ? "" : count(d.requests) } : {}),
              Input: count(d.input),
              Cached: count(d.cached),
              Output: count(d.output),
              Cost: dollars(d.cents),
            },
          ]),
        )}
        bars={days.map((d) => ({
          key: d.date,
          value: d.cents,
          text: dollars(d.cents),
          label: dayOf(d.date),
          detail:
            d.requests !== null
              ? `${count(d.requests)} requests, ${count(d.input + d.cached)} in, ${count(d.output)} out`
              : `${count(d.input + d.cached)} tokens in, ${count(d.output)} out`,
          tone: d.cents > 0 ? "accent" : "quiet",
        }))}
        unit="cents"
        footnote="The day's bill, in UTC. Today is still being counted."
      />
    </Card>
  );
}
