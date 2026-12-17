import "server-only";

import { Card, Fact, Facts, Grid, HStack, Metric, Table, TableRow, Text, VStack } from "@ws/ui";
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
  return { s: snapshot.data?.[0] ?? null, list: devices.data ?? [] };
});

export async function MemberSnapshot({ id }: { id: string }) {
  const { s } = await snapshotOf(id);
  if (!s) return null;
  return (
    <Card>
      <VStack spacing="sm">
        <HStack wrap className="justify-between">
          <Text as="h3" font="label">
            Last 30 days
          </Text>
          <Text font="subhead" color="secondary">
            {s.seen_at ? `Last seen ${agoWords(s.seen_at)}` : "No recorded activity"}
          </Text>
        </HStack>
        <Grid base={2} cols={2}>
          <Metric value={spent(s.read_seconds)} note="Reading time" />
          <Metric value={count(s.ai_messages)} note="SubmissionAI questions" />
        </Grid>
      </VStack>
    </Card>
  );
}

export async function MemberPresence({ id }: { id: string }) {
  const { s, list } = await snapshotOf(id);
  if (!s) return null;
  const apps = appVersions(s.app)
    .map((app) => `${APP_NAMES[app.platform]} ${app.version}`)
    .join(", ");
  const live = (d: (typeof list)[number]) => d.enabled && !d.disabled_at;
  const seen = [
    { name: "Signed in", at: s.signed_in_at },
    { name: "Device check-in", at: s.device_seen_at },
    { name: "Read", at: s.read_last_at },
    { name: "Searched", at: s.searched_at },
    { name: "Asked SubmissionAI", at: s.ai_last_at },
  ]
    .filter((w): w is { name: string; at: string } => Boolean(w.at))
    .sort((a, b) => b.at.localeCompare(a.at));
  return (
    <>
      {seen.length ? (
        <MemberSection title="Recent activity" note={seen[0]?.name}>
          <Facts label="Last seen">
            {seen.map((w) => (
              <Fact key={w.name} name={w.name}>
                <When iso={w.at} />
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
