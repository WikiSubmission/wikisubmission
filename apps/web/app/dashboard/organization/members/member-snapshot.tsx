import "server-only";

import { Disclosure, Fact, Facts, Table, TableRow, Text } from "@ws/ui";
import { cache } from "react";
import { authClient } from "../../../../lib/auth/server";
import { APP_NAMES, appVersions } from "../../../../lib/dashboard/app-versions";
import { count } from "../../../../lib/format";
import { requireTool } from "../../_frame/access";
import { When } from "../../_frame/local-time";
import { agoWords } from "../../_frame/when";
import { deviceHref } from "../../developer/notifications/links";
import { DEVICE_COLUMNS, KIND_LABEL } from "../../developer/notifications/reads";

/** Time read as the shortest honest words: "45m", "3h 20m". */
const spent = (seconds: number) => {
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

/**
 * One account at a glance, for a developer, beneath its card: when it was last seen anywhere, the
 * devices its notifications reach, its questions to SubmissionAI and its reading in the last 30
 * days, and the app versions it reported. Counts and moments only; nothing it read, searched or
 * asked is shown. Where it was seen and its devices are folded beneath the facts
 * (`MemberPresence`).
 */
export async function MemberSnapshot({ id }: { id: string }) {
  const { s } = await snapshotOf(id);
  if (!s) return null;
  const apps = appVersions(s.app);
  return (
    <Facts label="At a glance">
      <Fact name="Last seen">{s.seen_at ? agoWords(s.seen_at) : "Never"}</Fact>
      <Fact name="Devices notified">{count(s.devices_on)}</Fact>
      <Fact name="Questions in 30 days">{count(s.ai_messages)}</Fact>
      <Fact name="Reading in 30 days">{spent(s.read_seconds)}</Fact>
      <Fact name="App versions">
        {apps.length
          ? apps.map((app) => `${APP_NAMES[app.platform]} ${app.version}`).join(", ")
          : "None reported yet"}
      </Fact>
    </Facts>
  );
}

/**
 * Where an account was seen and what it is seen on, two folded parts of its sheet, each saying
 * what it holds before it is opened: each way it shows up with its moment (a sign in, a device,
 * a page, a search, a question), the latest first, and its devices, each with its app, when it
 * was last seen and whether it takes notifications, opening the device's sheet. A part with
 * nothing in it is left out.
 */
export async function MemberPresence({ id }: { id: string }) {
  const { s, list } = await snapshotOf(id);
  if (!s) return null;
  const live = (d: (typeof list)[number]) => d.enabled && !d.disabled_at;
  const seen = [
    { name: "Signed in", at: s.signed_in_at },
    { name: "A device", at: s.device_seen_at },
    { name: "Read", at: s.read_last_at },
    { name: "Searched", at: s.searched_at },
    { name: "Asked SubmissionAI", at: s.ai_last_at },
  ]
    .filter((w): w is { name: string; at: string } => Boolean(w.at))
    .sort((a, b) => b.at.localeCompare(a.at));
  return (
    <>
      {seen.length ? (
        <Disclosure heading="h3" headingFont="heading" defaultOpen summary="Last seen">
          <div className="pt-md">
            <Facts label="Last seen">
              {seen.map((w) => (
                <Fact key={w.name} name={w.name}>
                  {agoWords(w.at)}
                </Fact>
              ))}
            </Facts>
          </div>
        </Disclosure>
      ) : null}
      {list.length ? (
        <Disclosure heading="h3" headingFont="heading" defaultOpen summary="Devices">
          <div className="pt-md">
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
          </div>
        </Disclosure>
      ) : null}
    </>
  );
}
