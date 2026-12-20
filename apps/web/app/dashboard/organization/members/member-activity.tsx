import "server-only";

import {
  EMAIL_STREAMS,
  emailOn,
  groupPreference,
  MASTER_PREFERENCE,
  streamByKey,
  streamPreference,
} from "@ws/db/contract";
import {
  BellGlyph,
  Disclosure,
  EmptyState,
  HStack,
  MeasurePreview,
  Meter,
  SparkleGlyph,
  Text,
  VStack,
} from "@ws/ui";
import { authClient } from "../../../../lib/auth/server";
import { count, plural } from "../../../../lib/format";
import { requireTool } from "../../_frame/access";
import { When } from "../../_frame/local-time";
import { DeliveryDetail, DeliveryStatusPill } from "../../developer/notifications/delivery-status";
import { deviceLabels, withPlatform } from "../../developer/notifications/device-names";
import { DELIVERY_COLUMNS, DELIVERY_PAGE, streamLabel } from "../../developer/notifications/reads";

import { MemberInsight } from "./member-section";
import { snapshotOf } from "./member-snapshot";

/** Names in a sentence: "Prayer times", "Prayer times and fasting", "Prayer times, fasting and announcements". */
function listed(names: string[]) {
  const words = names.map((n, i) => (i ? n.charAt(0).toLowerCase() + n.slice(1) : n));
  return words.length < 2
    ? (words[0] ?? "")
    : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

export async function MemberActivity({ id }: { id: string }) {
  await requireTool("members");
  const db = await authClient();
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const [{ list, s }, preferences, emails, usage, emailTotal] = await Promise.all([
    snapshotOf(id),
    db.rpc("member_notification_preferences", { p_member: id }),
    db
      .from("notification_emails")
      .select(
        "id, status, error, created_at, sent_at, day, key, announcement_id, subject, title, body, notification_announcements(title), notification_messages(stream, title)",
      )
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(DELIVERY_PAGE),
    db.rpc("member_ai_usage", { p_member: id }),
    db
      .from("notification_emails")
      .select("id", { head: true, count: "exact" })
      .eq("user_id", id)
      .gte("sent_at", since)
      .eq("status", "sent"),
  ]);
  for (const result of [preferences, emails, usage, emailTotal]) {
    if (result.error) throw new Error(`member activity: ${result.error.message}`);
  }
  const ids = list.map((d) => d.id);
  // The delivery log stops at one page. A busy account can receive more in a month.
  const [sent, pushTotal] = ids.length
    ? await Promise.all([
        db
          .from("notification_deliveries")
          .select(DELIVERY_COLUMNS)
          .in("device_id", ids)
          .order("due_at", { ascending: false })
          .limit(DELIVERY_PAGE),
        db
          .from("notification_deliveries")
          .select("id", { head: true, count: "exact" })
          .in("device_id", ids)
          .gte("sent_at", since)
          .eq("status", "sent"),
      ])
    : ([
        { data: [], error: null },
        { count: 0, error: null },
      ] as const);
  if (sent.error || pushTotal.error)
    throw new Error(`member deliveries: ${sent.error?.message ?? pushTotal.error?.message}`);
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
  // Every push and email to them, newest first, as one history: what it was, how it went out,
  // when, and how it stood.
  const kindOf = new Map(list.map((d) => [d.id, d]));
  const names = deviceLabels(list);
  const history = [
    ...deliveries.map((d) => {
      const device = kindOf.get(d.device_id);
      const payload = d.payload as { title?: unknown; body?: unknown } | null;
      return {
        id: d.id,
        what: streamLabel(d.stream, d.test),
        how: device ? withPlatform(device.kind, names.get(device.id) ?? device.label) : "A device",
        at: d.due_at,
        status: d.status,
        detail: {
          due_at: d.due_at,
          title: typeof payload?.title === "string" ? payload.title : null,
          body: typeof payload?.body === "string" ? payload.body : null,
          last_error: d.last_error,
          attempts: d.attempts,
        },
      };
    }),
    ...(emails.data ?? []).map((e) => ({
      id: e.id,
      what: emailName(e),
      how: "Email",
      at: e.sent_at ?? e.created_at,
      status: e.status,
      detail: {
        due_at: e.sent_at ?? e.created_at,
        title: e.title ?? e.subject,
        body: e.body,
        last_error: e.error,
        attempts: 1,
      },
    })),
  ]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, DELIVERY_PAGE);
  const failures = failed + emailsFailed;
  const status = paused
    ? "Paused"
    : push.length && !live.length
      ? "No push devices"
      : !push.length && !email.length
        ? "Off"
        : null;
  const pushes = pushTotal.count ?? 0;
  const mails = emailTotal.count ?? 0;
  return (
    <>
      {s ? (
        <MemberInsight
          title="SubmissionAI"
          icon={<SparkleGlyph aria-hidden />}
          value={count(s.ai_messages)}
          note={`Questions in 30 days · ${plural(s.ai_conversations, "chat", "chats")}`}
          preview={
            <VStack spacing="xs">
              <Text font="label-sm">Daily allowance</Text>
              {ai ? (
                <>
                  <Text font="caption" color="secondary">
                    {ai.messages_used} of {ai.messages_limit} messages used
                  </Text>
                  <Meter
                    value={ai.messages_used}
                    max={ai.messages_limit}
                    label="Messages today"
                    spoken={`${ai.messages_used} of ${ai.messages_limit} used`}
                  />
                </>
              ) : (
                <Text font="caption">No usage recorded</Text>
              )}
            </VStack>
          }
          details="Usage details"
        >
          <Text font="subhead">
            Last question · <When iso={s.ai_last_at} />
          </Text>
          {ai ? (
            <VStack spacing="md" className="pt-sm">
              <Text font="subhead">
                {ai.deeper_used} of {ai.deeper_limit} deeper answers used today
              </Text>
              <Meter
                label="Deeper answers"
                value={ai.deeper_used}
                max={ai.deeper_limit}
                spoken={`${ai.deeper_used} of ${ai.deeper_limit} used`}
              />
              <Text font="caption" color="secondary">
                Resets <When iso={ai.resets_at} />
              </Text>
            </VStack>
          ) : (
            <EmptyState>No usage on record.</EmptyState>
          )}
        </MemberInsight>
      ) : null}
      <MemberInsight
        title="Notifications"
        icon={<BellGlyph aria-hidden />}
        value={count(pushes + mails)}
        note={status ? `Sent in 30 days · ${status}` : "Sent in 30 days"}
        preview={
          <VStack spacing="xs">
            <MeasurePreview
              label="Sent in 30 days"
              bars={[
                { key: "push", label: "Push", value: pushes, text: count(pushes) },
                { key: "email", label: "Email", value: mails, text: count(mails) },
              ]}
            />
            {failures ? (
              <Text font="caption" color="danger">
                {plural(failures, "recent failure", "recent failures")}
              </Text>
            ) : null}
          </VStack>
        }
        details="Delivery details"
      >
        {[
          {
            label: "Push",
            channels: push,
            sampled: deliveries.length,
            failures: failed,
            recent: last ? streamLabel(last.stream, last.test) : null,
            at: last?.sent_at ?? last?.due_at,
          },
          {
            label: "Email",
            channels: email,
            sampled: emails.data?.length,
            failures: emailsFailed,
            recent: lastEmail ? emailName(lastEmail) : null,
            at: lastEmail?.sent_at,
          },
        ].map((channel) => (
          <VStack key={channel.label} spacing="xs" className="min-w-0 break-words">
            <Text font="label">{channel.label}</Text>
            {!paused ? <Text font="subhead">{said(channel.channels)}</Text> : null}
            {channel.failures ? (
              <Text font="caption" color="danger">
                {channel.failures} of the last {channel.sampled} failed
              </Text>
            ) : null}
            {channel.at ? (
              <Text font="caption" color="secondary">
                Last sent · {channel.recent}
                <br />
                <When iso={channel.at} />
              </Text>
            ) : null}
          </VStack>
        ))}

        <div>
          <Disclosure
            summary={
              <Text as="span" font="label">
                Delivery history
              </Text>
            }
          >
            <VStack spacing="sm" className="pt-sm">
              {history.length ? (
                history.map((h) => (
                  <Disclosure
                    key={h.id}
                    summary={
                      <VStack as="span" spacing="xs" className="min-w-0 break-words">
                        <HStack as="span" wrap>
                          <Text as="span" font="label">
                            {h.what}
                          </Text>
                          <DeliveryStatusPill status={h.status} />
                        </HStack>
                        <Text as="span" font="caption" color="secondary">
                          {h.how} · <When iso={h.at} />
                        </Text>
                      </VStack>
                    }
                  >
                    <DeliveryDetail delivery={h.detail} />
                  </Disclosure>
                ))
              ) : (
                <EmptyState>No deliveries yet.</EmptyState>
              )}
              {history.length === DELIVERY_PAGE ? (
                <Text font="caption">The latest {DELIVERY_PAGE}</Text>
              ) : null}
            </VStack>
          </Disclosure>
        </div>
      </MemberInsight>
    </>
  );
}

/** What an email was, as the log names it: its announcement, its stream, or the day's verse. */
function emailName(e: {
  key: string | null;
  notification_announcements: { title: string } | null;
  notification_messages: { stream: string; title: string } | null;
}) {
  if (e.notification_announcements) return e.notification_announcements.title;
  if (e.notification_messages) return streamLabel(e.notification_messages.stream, false);
  if (e.key) return streamLabel(e.key.split(":")[0] ?? "", false);
  return streamLabel("day.verse", false);
}
