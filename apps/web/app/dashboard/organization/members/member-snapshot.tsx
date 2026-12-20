import "server-only";

import {
  BookGlyph,
  ChevronGlyph,
  HStack,
  MeasureTiles,
  Meter,
  PhoneGlyph,
  Pill,
  Row,
  Text,
  VStack,
} from "@ws/ui";
import { cache } from "react";
import { authClient } from "../../../../lib/auth/server";
import { APP_NAMES, appVersions } from "../../../../lib/dashboard/app-versions";
import { count } from "../../../../lib/format";
import { requireTool } from "../../_frame/access";
import { When } from "../../_frame/local-time";
import { agoWords } from "../../_frame/when";
import { deviceLabels } from "../../developer/notifications/device-names";
import { deviceHref } from "../../developer/notifications/links";
import { DEVICE_COLUMNS, KIND_LABEL } from "../../developer/notifications/reads";

import { MemberInsight } from "./member-section";

/** Time read as the shortest honest words: "45m", "3h 20m". */
const spent = (seconds: number) => {
  if (seconds > 0 && seconds < 60) return "<1m";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
};

/** An account's snapshot and its devices, read once however many parts of its sheet ask. */
export const snapshotOf = cache(async (id: string) => {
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

/** Prefer the account report. Older builds may have reported only through their device. */
export async function MemberApps({ id }: { id: string }) {
  const { s, list, activity } = await snapshotOf(id);
  if (!s) return null;
  const versions = appVersions(s.app).map((app) => `${APP_NAMES[app.platform]} ${app.version}`);
  const devices = new Set(
    list
      .filter((d) => d.app_version)
      .map((d) => `${KIND_LABEL[d.kind] ?? d.kind} ${d.app_version}`),
  );
  const reported = versions.length ? versions : [...devices];
  return (
    <>
      <VStack spacing="xs" className="min-w-0 break-words">
        <Text font="caption" color="secondary">
          {reported.length > 1 ? "App versions" : "App version"}
        </Text>
        {reported.length ? (
          reported.map((v) => (
            <Text key={v} font="label">
              {v}
            </Text>
          ))
        ) : (
          <Text font="label">Not reported</Text>
        )}
      </VStack>
      <VStack spacing="xs">
        <Text font="caption" color="secondary">
          Last seen
        </Text>
        <Text font="label">{s.seen_at ? agoWords(s.seen_at) : "Never"}</Text>
        {activity[0] ? (
          <Text font="caption" color="secondary">
            {activity[0].name} · <When iso={activity[0].at} />
          </Text>
        ) : null}
      </VStack>
    </>
  );
}

export async function MemberSnapshot({ id }: { id: string }) {
  const { s, activity } = await snapshotOf(id);
  if (!s) return null;
  return (
    <MemberInsight
      title="Reading and search"
      icon={<BookGlyph aria-hidden />}
      value={spent(s.read_seconds)}
      note="Reading time in 30 days"
      preview={
        <MeasureTiles
          label="Last 30 days"
          bars={[
            { key: "visits", value: s.visits, label: "Visits", text: count(s.visits) },
            { key: "searches", value: s.searches, label: "Searches", text: count(s.searches) },
          ]}
        />
      }
      details="Last activity"
    >
      {activity.length ? (
        activity.map(({ name, at }) => (
          <HStack key={name} wrap spacing="xs">
            <Text font="subhead">{name}</Text>
            <Text font="caption" color="secondary">
              <When iso={at} />
            </Text>
          </HStack>
        ))
      ) : (
        <Text font="subhead">No recorded activity.</Text>
      )}
    </MemberInsight>
  );
}

export async function MemberPresence({ id }: { id: string }) {
  const { s, list } = await snapshotOf(id);
  if (!s) return null;

  const names = deviceLabels(list);
  const devices = list.map((d) => {
    const platform = KIND_LABEL[d.kind] ?? d.kind;
    const label = names.get(d.id) ?? platform;
    const enabled = d.enabled && !d.disabled_at;
    return (
      <Row
        key={d.id}
        href={deviceHref(d.id)}
        leading={<PhoneGlyph aria-hidden />}
        title={
          <HStack as="span" wrap spacing="xs">
            <span className="min-w-0 break-words">{label}</span>
            {d.app_version ? (
              <Text as="span" font="subhead" color="secondary" className="break-words">
                {d.app_version}
              </Text>
            ) : null}
          </HStack>
        }
        meta={
          <>
            {label.toLowerCase().includes(platform.toLowerCase()) ? null : `${platform} · `}
            <When iso={d.seen_at} />
          </>
        }
        trailing={
          <HStack as="span" spacing="xs">
            <Pill size="small" tone={d.disabled_at ? "danger" : "quiet"}>
              {d.disabled_at ? "Disabled" : enabled ? "Push on" : "Push off"}
            </Pill>
            <ChevronGlyph direction="right" aria-hidden />
          </HStack>
        }
        wrap
        className="gap-xs py-sm pe-sm"
      />
    );
  });
  const latest = list[0];
  return (
    <MemberInsight
      title="Devices"
      icon={<PhoneGlyph aria-hidden />}
      value={count(s.devices)}
      note={latest ? "Registered for notifications" : "No devices registered for notifications"}
      preview={
        latest ? (
          <VStack spacing="xs">
            <HStack wrap spacing="xs">
              <Text font="label-sm" className="min-w-0 break-words">
                {latest.label}
              </Text>
              {latest.app_version ? (
                <Text font="caption" color="secondary" className="min-w-0 break-words">
                  {latest.app_version}
                </Text>
              ) : null}
            </HStack>
            <Text font="caption" color="secondary">
              Push on for {s.devices_on} of {s.devices} {s.devices === 1 ? "device" : "devices"}
            </Text>
            <Meter
              value={s.devices_on}
              max={s.devices}
              label="Push notifications"
              spoken={`${s.devices_on} of ${s.devices} devices enabled`}
            />
          </VStack>
        ) : null
      }
      details="Device details"
    >
      {devices.length ? <div className="-mx-md">{devices}</div> : null}
    </MemberInsight>
  );
}
