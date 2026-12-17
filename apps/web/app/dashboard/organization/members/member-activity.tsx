import "server-only";

import {
  EMAIL_STREAMS,
  emailOn,
  groupPreference,
  MASTER_PREFERENCE,
  streamByKey,
  streamPreference,
} from "@ws/db/contract";
import { EmptyState, Fact, Facts, Table, TableRow, Text } from "@ws/ui";
import { authClient } from "../../../../lib/auth/server";
import { requireTool } from "../../_frame/access";
import { When } from "../../_frame/local-time";
import { DeliveryDetail, DeliveryStatusPill } from "../../developer/notifications/delivery-status";
import {
  DELIVERY_COLUMNS,
  DELIVERY_PAGE,
  DEVICE_COLUMNS,
  KIND_LABEL,
  streamLabel,
} from "../../developer/notifications/reads";

import { MemberSection } from "./member-section";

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
        "id, status, error, created_at, sent_at, day, key, announcement_id, subject, title, body, notification_announcements(title), notification_messages(stream, title)",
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
  // Every push and email to them, newest first, as one history: what it was, how it went out,
  // when, and how it stood.
  const kindOf = new Map(list.map((d) => [d.id, d]));
  const history = [
    ...deliveries.map((d) => {
      const device = kindOf.get(d.device_id);
      const payload = d.payload as { title?: unknown; body?: unknown } | null;
      return {
        id: d.id,
        what: streamLabel(d.stream, d.test),
        how: device ? `${KIND_LABEL[device.kind] ?? device.kind}, ${device.label}` : "A device",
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
  const failures = history.filter((entry) => entry.status === "failed").length;
  return (
    <>
      <MemberSection
        title="Notifications"
        note={
          paused
            ? "Paused"
            : push.length && !live.length
              ? "No device for push notifications"
              : [push.length && "Push", email.length && "Email"].filter(Boolean).join(" and ") ||
                "Off"
        }
      >
        <Facts label="Notifications">
          {paused ? <Fact name="Paused">Everything, push and email</Fact> : null}
          {paused ? null : (
            <Fact name="Push">
              {push.length && !live.length
                ? `${said(push)}, but no device has push enabled`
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
                {`${emailName(lastEmail)}, `}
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
      </MemberSection>
      <MemberSection
        title="Delivery history"
        danger={failures > 0}
        note={
          failures ? (
            failures === 1 ? (
              "1 recent failure"
            ) : (
              `${failures} recent failures`
            )
          ) : history[0] ? (
            <When iso={history[0].at} />
          ) : (
            "No deliveries"
          )
        }
      >
        <Table
          label="History"
          expandable
          columns={[
            { key: "what", header: "Notification" },
            { key: "how", header: "Channel" },
            { key: "at", header: "When", kind: "mono", size: "fit", wide: true },
            { key: "status", header: "Status", size: "fit" },
          ]}
          footer={history.length === DELIVERY_PAGE ? `The latest ${DELIVERY_PAGE}` : undefined}
          empty="Nothing sent to them yet."
        >
          {history.map((h) => (
            <TableRow
              key={h.id}
              detail={<DeliveryDetail delivery={h.detail} />}
              cells={{
                what: h.what,
                how: h.how,
                at: <When iso={h.at} />,
                status: <DeliveryStatusPill status={h.status} />,
              }}
            />
          ))}
        </Table>
      </MemberSection>
      <MemberSection
        title="SubmissionAI"
        note={
          ai ? `${ai.messages_used} of ${ai.messages_limit} messages today` : "No usage recorded"
        }
      >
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
      </MemberSection>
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
