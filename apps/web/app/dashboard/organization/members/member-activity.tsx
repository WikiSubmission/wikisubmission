import "server-only";

import {
  EMAIL_STREAMS,
  emailOn,
  groupPreference,
  MASTER_PREFERENCE,
  streamByKey,
  streamPreference,
} from "@ws/db/contract";
import { Disclosure, EmptyState, Fact, Facts, Text, VStack } from "@ws/ui";
import { authClient } from "../../../../lib/auth/server";
import { requireTool } from "../../_frame/access";
import { When } from "../../_frame/local-time";
import {
  DELIVERY_COLUMNS,
  DELIVERY_PAGE,
  DEVICE_COLUMNS,
  streamLabel,
} from "../../developer/notifications/reads";

/** Names in a sentence: "Prayer times", "Prayer times and fasting", "Prayer times, fasting and announcements". */
function listed(names: string[]) {
  const words = names.map((n, i) => (i ? n.charAt(0).toLowerCase() + n.slice(1) : n));
  return words.length < 2
    ? (words[0] ?? "")
    : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/**
 * A member's notifications at a glance, each line inferred rather than a setting read back: what
 * reaches them by push and by email (or that everything is paused), the last push and email to
 * go, and how many of the latest failed; the devices are in the snapshot above
 * (`MemberPresence`). Then today's SubmissionAI allowance. Each part's fold says what it holds:
 * when the last push went, or that everything is paused, and today's messages of the allowance.
 */
export async function MemberActivity({ id }: { id: string }) {
  await requireTool("members");
  const db = await authClient();
  const [devices, preferences, emails, usage] = await Promise.all([
    db
      .from("notification_devices")
      .select(DEVICE_COLUMNS)
      .eq("user_id", id)
      .order("seen_at", { ascending: false }),
    db.rpc("member_notification_preferences", { p_member: id }),
    db
      .from("notification_emails")
      .select(
        "id, status, error, created_at, sent_at, day, key, announcement_id, notification_announcements(title)",
      )
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(DELIVERY_PAGE),
    db.rpc("member_ai_usage", { p_member: id }),
  ]);
  for (const result of [devices, preferences, emails, usage]) {
    if (result.error) throw new Error(`member activity: ${result.error.message}`);
  }
  const list = devices.data ?? [];
  const sent = list.length
    ? await db
        .from("notification_deliveries")
        .select(DELIVERY_COLUMNS)
        .in(
          "device_id",
          list.map((d) => d.id),
        )
        .order("due_at", { ascending: false })
        .limit(DELIVERY_PAGE)
    : { data: [], error: null };
  if (sent.error) throw new Error(`member deliveries: ${sent.error.message}`);
  const read = (key: string) => preferences.data?.find((p) => p.key === key)?.value;
  const pushOn = (key: string) => {
    const group = key === "prayer" || key === "fasting";
    const value = read(group ? groupPreference(key) : streamPreference(key));
    return typeof value === "boolean" ? value : group || streamByKey(key)?.default === true;
  };
  const paused = read(MASTER_PREFERENCE) === false;
  const ai = usage.data?.[0];
  const streams = EMAIL_STREAMS.map((s) => ({ key: s.key, title: s.title }));
  const push = streams.filter((s) => pushOn(s.key.slice("email.".length)));
  const email = streams.filter((s) => emailOn(s.key, read));
  const live = list.filter((d) => d.enabled && !d.disabled_at);
  const deliveries = sent.data ?? [];
  const last = deliveries.find((d) => d.status === "sent");
  const failed = deliveries.filter((d) => d.status === "failed").length;
  const lastEmail = (emails.data ?? []).find((e) => e.sent_at);
  const emailsFailed = (emails.data ?? []).filter((e) => e.status === "failed").length;
  const said = (on: Array<{ title: string }>) => listed(on.map((s) => s.title)) || "Nothing";
  return (
    <>
      <Disclosure heading="h3" headingFont="heading" defaultOpen summary="Notifications">
        <div className="pt-md">
          <Facts label="Notifications">
            {paused ? <Fact name="Paused">Everything, push and email</Fact> : null}
            {paused ? null : (
              <Fact name="Push">
                {push.length && !live.length
                  ? `${said(push)}, but no device takes them`
                  : said(push)}
              </Fact>
            )}
            {paused ? null : <Fact name="Email">{said(email)}</Fact>}
            {last ? (
              <Fact name="Last push">
                <span>
                  {`${streamLabel(last.stream, last.test)}, `}
                  <When iso={last.due_at} />
                </span>
              </Fact>
            ) : null}
            {lastEmail ? (
              <Fact name="Last email">
                <span>
                  {`${lastEmail.notification_announcements?.title ?? (lastEmail.key ? streamLabel(lastEmail.key.split(":")[0] ?? "", false) : "Daily verse")}, `}
                  <When iso={lastEmail.sent_at ?? lastEmail.created_at} />
                </span>
              </Fact>
            ) : null}
            {failed + emailsFailed ? (
              <Fact name="Failed lately">
                <Text as="span" font="subhead" color="danger">
                  {listed(
                    [
                      failed ? `${failed} ${failed === 1 ? "push" : "pushes"}` : "",
                      emailsFailed
                        ? `${emailsFailed} ${emailsFailed === 1 ? "email" : "emails"}`
                        : "",
                    ].filter(Boolean),
                  )}
                </Text>
              </Fact>
            ) : null}
          </Facts>
        </div>
      </Disclosure>
      <Disclosure heading="h3" headingFont="heading" defaultOpen summary="AI usage">
        <VStack spacing="sm" className="pt-md">
          {ai ? (
            <Facts label="SubmissionAI usage today">
              <Fact name="Messages today">
                {ai.messages_used} of {ai.messages_limit}
              </Fact>
              <Fact name="Deeper answers today">
                {ai.deeper_used} of {ai.deeper_limit}
              </Fact>
              <Fact name="Resets">
                <When iso={ai.resets_at} />
              </Fact>
            </Facts>
          ) : (
            <EmptyState>No usage on record.</EmptyState>
          )}
          <Text font="caption">
            Today's counts against the allowance, which resets at midnight UTC. Deeper answers are
            included in messages; the last 30 days are in the snapshot above.
          </Text>
        </VStack>
      </Disclosure>
    </>
  );
}
