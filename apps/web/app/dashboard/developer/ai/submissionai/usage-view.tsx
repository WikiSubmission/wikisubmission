import "server-only";

import { Card, EmptyState, Grid, Text, VStack } from "@ws/ui";
import { dollars } from "../../../../../lib/ai/spend";
import { authClient } from "../../../../../lib/auth/server";
import { answerSplit } from "../../../../../lib/dashboard/ai-usage";
import { count, dayOf } from "../../../../../lib/format";
import { DashboardTrend } from "../../../_frame/dashboard-trend";
import { Peak } from "../../../_frame/peak";
import { Group } from "../../../_frame/tab-page";
import { ReadFailed } from "../read-failed";
import { UsageAccounts } from "./usage-accounts";

/** The window the view reads: a month of days, and the accounts within it. */
const DAYS = 30;
/** The accounts read, most first; past this the count says "or more". */
const ACCOUNTS = 200;

/** A day's spend in cents, from the service's millionths of a dollar. */
const cents = (microdollars: number) => microdollars / 10_000;

/**
 * How SubmissionAI is used: four peaks (answers today, answers and spend over the month, the
 * accounts that asked in it), a bar a day of answers with each day's overviews, searches, askers
 * and spend beneath it, then the accounts that asked most, all the read returned, each opening its
 * member sheet. Guests count in the service's totals and nowhere by name, since only an account's
 * chats are kept.
 */
export async function UsageView() {
  const db = await authClient();
  const [days, accounts] = await Promise.all([
    db.rpc("ai_usage_days", { p_days: DAYS }),
    db.rpc("ai_usage_accounts", { p_days: DAYS, p_limit: ACCOUNTS }),
  ]);
  if (days.error || accounts.error) return <ReadFailed>Usage could not be loaded.</ReadFailed>;
  const series = days.data ?? [];
  const people = accounts.data ?? [];
  const today = series.at(-1);
  const answers = series.reduce((sum, d) => sum + d.answers, 0);
  const spent = series.reduce((sum, d) => sum + d.microdollars, 0);
  const askers = people.length >= ACCOUNTS ? `${count(ACCOUNTS)}+` : count(people.length);
  return (
    <VStack spacing="lg">
      <Card>
        <DashboardTrend
          mode="activity"
          label="Answers by day"
          bars={series.map((d) => ({
            key: d.day,
            value: d.answers,
            text: `${count(d.answers)} ${d.answers === 1 ? "answer" : "answers"}`,
            label: dayOf(d.day),
            detail: `${answerSplit([d])}, ${count(d.overviews)} overviews, ${count(d.searches)} searches, ${count(d.accounts)} accounts, ${dollars(cents(d.microdollars))}`,
            tone: d.answers > 0 ? "accent" : "quiet",
          }))}
        />
      </Card>
      <Grid cols={4} base={2}>
        <Peak value={count(today?.answers ?? 0)} note="Answers today" />
        <Peak value={count(answers)} note={`Answers in ${DAYS} days`} />
        <Peak value={askers} note={`Accounts in ${DAYS} days`} />
        <Peak value={dollars(cents(spent))} note={`Spent in ${DAYS} days`} />
      </Grid>
      <Text font="subhead">
        Answers in {DAYS} days · {answerSplit(series)}
      </Text>
      {series.some((d) => d.answers > d.guest_answers + d.member_answers) ? (
        <Text font="caption">Unclassified answers predate sign-in tracking.</Text>
      ) : null}
      <Group id="accounts" title="Signed-in accounts">
        {people.length ? (
          <UsageAccounts
            accounts={people.map((p) => ({
              id: p.user_id,
              name: p.name || p.email || "Account",
              email: p.email ?? "",
              messages: p.messages,
              conversations: p.conversations,
              days: p.days,
              last: p.last_at,
            }))}
            footer={people.length >= ACCOUNTS ? `The ${count(ACCOUNTS)} who asked most` : undefined}
          />
        ) : (
          <EmptyState>No account asked in the last {DAYS} days.</EmptyState>
        )}
      </Group>
    </VStack>
  );
}
