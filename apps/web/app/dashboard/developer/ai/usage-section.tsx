import "server-only";

import { EmptyState, Grid, Table, TableRow, Text, VStack } from "@ws/ui";
import { dollars, modelName } from "../../../../lib/ai/spend";
import { count, dayOf } from "../../../../lib/format";
import { Peak } from "../../_frame/peak";
import { refreshSpend } from "./actions";
import { CostBars } from "./charts";
import { DaysSheet } from "./days-sheet";
import { type Provider, refreshable, spendOrWhy } from "./spend";
import { SpendFooter } from "./spend-footer";

const PROVIDER = {
  claude: { maker: "Anthropic", cache: true },
  openai: { maker: "OpenAI", cache: true },
} as const;

const percent = (share: number) => `${Math.round(share * 100)}%`;

/**
 * One provider's bill, the same for each: four peaks (this month so far, the last month, the
 * share of input read from the cache, and the requests or the tokens written), a bar a day for
 * the last month, and what each model cost with its tokens. With `detail`, Detailed usage after
 * the bars' caption opens the days as a table in a sheet, newest first. Beneath the table, when
 * the bill was last read and Refresh, which reads it again now where the provider allows. Absent
 * without the provider's admin key; a failed first read says so in a line, and a read kept past
 * its hour says it is older.
 */
export async function UsageSection({
  provider,
  detail = false,
}: {
  provider: Provider;
  detail?: boolean;
}) {
  const spend = await spendOrWhy(provider);
  if (spend === null) return null;
  if (typeof spend === "string") return <Text>{spend}</Text>;
  const { maker } = PROVIDER[provider];
  const output = spend.models.reduce((sum, m) => sum + m.output, 0);
  const may = refreshable(provider);
  const footer = (
    <SpendFooter
      at={spend.at}
      stale={Boolean(spend.stale)}
      refresh={may.ok ? refreshSpend.bind(null, provider) : null}
      why={may.why}
    />
  );
  return (
    <VStack spacing="md">
      <Grid cols={4} base={2}>
        <Peak value={dollars(spend.monthCents)} note="This month, so far" />
        <Peak value={dollars(spend.windowCents)} note="The last month" />
        <Peak
          value={spend.cacheShare === null ? "0%" : percent(spend.cacheShare)}
          note="Of input read from the cache"
        />
        {spend.requests !== null ? (
          <Peak value={count(spend.requests)} note="Requests in the last month" />
        ) : (
          <Peak value={count(output)} note="Tokens written in the last month" />
        )}
      </Grid>
      <CostBars
        days={spend.days}
        after={
          detail && spend.days.length ? (
            <DaysSheet
              maker={maker}
              rows={[...spend.days].reverse().map((d) => ({
                day: dayOf(d.date),
                requests: d.requests === null ? null : count(d.requests),
                input: count(d.input),
                cached: count(d.cached),
                output: count(d.output),
                cost: dollars(d.cents),
              }))}
            />
          ) : null
        }
      />
      {spend.models.length ? (
        <Table
          label={`What each ${maker} model cost`}
          columns={[
            { key: "model", header: "Model" },
            ...(spend.requests !== null
              ? [
                  {
                    key: "requests",
                    header: "Requests",
                    kind: "mono" as const,
                    alignment: "trailing" as const,
                    wide: true,
                  },
                ]
              : []),
            { key: "input", header: "Input", kind: "mono", alignment: "trailing" },
            { key: "cached", header: "Cached", kind: "mono", alignment: "trailing", wide: true },
            { key: "output", header: "Output", kind: "mono", alignment: "trailing", wide: true },
            { key: "cost", header: "Cost", kind: "mono", alignment: "trailing" },
          ]}
          footer={footer}
        >
          {spend.models.map((m) => (
            <TableRow
              key={m.model}
              cells={{
                model: modelName(m.model),
                requests: m.requests === null ? "" : count(m.requests),
                input: count(m.input),
                cached: count(m.cached),
                output: count(m.output),
                cost: dollars(m.cents),
              }}
            />
          ))}
        </Table>
      ) : (
        <VStack spacing="xs">
          <EmptyState>Nothing billed in the last month.</EmptyState>
          {footer}
        </VStack>
      )}
    </VStack>
  );
}
