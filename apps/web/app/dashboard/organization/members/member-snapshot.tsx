import "server-only";

import { Card, Fact, Facts, HStack, Table, TableRow, Text, VStack } from "@ws/ui";
import { cache } from "react";
import { authClient } from "../../../../lib/auth/server";
import { APP_NAMES, appVersions } from "../../../../lib/dashboard/app-versions";
import { count } from "../../../../lib/format";
import { requireTool } from "../../_frame/access";
import { When } from "../../_frame/local-time";
import { agoWords } from "../../_frame/when";
import { deviceHref } from "../../developer/notifications/links";
import { DEVICE_COLUMNS, KIND_LABEL } from "../../developer/notifications/reads";

import { MemberSection } from "./member-section";

/** Time read as the shortest honest words: "45m", "3h 20m". */
const spent = (seconds: number) => {
  if (seconds > 0 && seconds < 60) return "<1m";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
};

/** An account's snapshot and its devices, read once however many parts of its sheet ask. */
const snapshotOf = cache(async (id: string) => {
  await requireTool("members");
  const db = await authClient();
  const [snapshot, devices] = await Promise.all([
    db.rpc("member_snapshot", { p_member: id }),
    db
      .from("notification_devices")
      .select(DEVICE_COLUMNS)
      .eq("user_id", id)
      .order("seen_at", { ascending: false }),
  ]);
  if (snapshot.error) throw new Error(`member snapshot: ${snapshot.error.message}`);
  if (devices.error) throw new Error(`member devices: ${devices.error.message}`);
  const s = snapshot.data?.[0];
  if (!s) return { s, list: [], activity: [] };
  const activity = [
    { name: "Reading", at: s.read_last_at },
    { name: "Search", at: s.searched_at },
    { name: "SubmissionAI question", at: s.ai_last_at },
    { name: "Sign-in", at: s.signed_in_at },
    { name: "Device check-in", at: s.device_seen_at },
  ]
    .filter((entry): entry is { name: string; at: string } => Boolean(entry.at))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return { s, list: devices.data ?? [], activity };
});

export async function MemberSnapshot({ id }: { id: string }) {
  const { s, activity } = await snapshotOf(id);
  if (!s) return null;
  const latest = activity[0];
  const volume = [
    {
      label: "Reading",
      value: spent(s.read_seconds),
      detail: `${count(s.visits)} ${s.visits === 1 ? "visit" : "visits"}`,
    },
    { label: "Searches", value: count(s.searches) },
    {
      label: "SubmissionAI questions",
      value: count(s.ai_messages),
      detail: `${count(s.ai_conversations)} ${s.ai_conversations === 1 ? "chat" : "chats"}`,
    },
  ];
  return (
    <Card>
      <VStack spacing="md">
        <VStack spacing="xs">
          <Text as="h3" font="label" color="secondary">
            Last seen
          </Text>
          {latest ? (
            <>
              <Text font="heading">
                {latest.name} {agoWords(latest.at)}
              </Text>
              <Text font="subhead" color="secondary">
                <When iso={latest.at} />
              </Text>
            </>
          ) : (
            <Text>No recorded activity</Text>
          )}
        </VStack>
        <VStack spacing="sm" className="border-t border-hairline-1 pt-md">
          <Text as="h3" font="label">
            Last 30 days
          </Text>
          {s.visits || s.searches || s.ai_messages || s.read_seconds ? (
            volume.map(({ label, value, detail }) => (
              <HStack key={label} wrap className="justify-between">
                <Text font="subhead" color="secondary">
                  {label}
                </Text>
                <HStack spacing="xs" className="tabular-nums">
                  {detail ? (
                    <Text font="subhead" color="secondary">
                      {detail} ·
                    </Text>
                  ) : null}
                  <Text font="label">{value}</Text>
                </HStack>
              </HStack>
            ))
          ) : (
            <Text font="subhead" color="secondary">
              No reading, searches or SubmissionAI questions recorded.
            </Text>
          )}
        </VStack>
      </VStack>
    </Card>
  );
}

export async function MemberPresence({ id }: { id: string }) {
  const { s, list, activity } = await snapshotOf(id);
  if (!s) return null;
  const apps = appVersions(s.app)
    .map((app) => `${APP_NAMES[app.platform]} ${app.version}`)
    .join(", ");
  const live = (d: (typeof list)[number]) => d.enabled && !d.disabled_at;
  return (
    <>
      {activity.length > 1 ? (
        <MemberSection title="Last activity by type" note="All time">
          <Facts label="Last activity by type">
            {activity.map(({ name, at }) => (
              <Fact key={name} name={name}>
                <When iso={at} />
              </Fact>
            ))}
          </Facts>
        </MemberSection>
      ) : null}
      {list.length || apps ? (
        <MemberSection
          title="Devices"
          note={list.length ? `Push on for ${s.devices_on} of ${s.devices}` : "App versions"}
        >
          {apps ? <Text font="subhead">App versions · {apps}</Text> : null}
          {list.length ? (
            <Table
              label="Devices"
              columns={[
                { key: "device", header: "Device", kind: "primary", size: "grow" },
                { key: "app", header: "App", kind: "text", wide: true },
                { key: "seen", header: "Last seen", kind: "mono" },
                { key: "push", header: "Notifications", kind: "text" },
              ]}
            >
              {list.map((d) => (
                <TableRow
                  key={d.id}
                  href={deviceHref(d.id)}
                  cells={{
                    device: d.label,
                    app: [KIND_LABEL[d.kind] ?? d.kind, d.app_version].filter(Boolean).join(" "),
                    seen: <When iso={d.seen_at} />,
                    push: live(d) ? (
                      "On"
                    ) : (
                      <Text as="span" font="subhead" color={d.disabled_at ? "danger" : "secondary"}>
                        {d.disabled_at ? "Turned off by the service" : "Off"}
                      </Text>
                    ),
                  }}
                />
              ))}
            </Table>
          ) : null}
        </MemberSection>
      ) : null}
    </>
  );
}
