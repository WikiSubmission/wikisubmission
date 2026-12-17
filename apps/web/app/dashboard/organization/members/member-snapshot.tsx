import "server-only";

import {
  BookGlyph,
  Card,
  ChevronGlyph,
  Grid,
  HistoryGlyph,
  HStack,
  Metric,
  PhoneGlyph,
  Pill,
  Row,
  SearchGlyph,
  SparkleGlyph,
  Text,
  VStack,
} from "@ws/ui";
import { cache } from "react";
import { authClient } from "../../../../lib/auth/server";
import { APP_NAMES, appVersions } from "../../../../lib/dashboard/app-versions";
import { count, plural } from "../../../../lib/format";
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
  const { s, list } = await snapshotOf(id);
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
          Push notifications
        </Text>
        <Text font="label">
          {s.devices
            ? `On for ${s.devices_on} of ${plural(s.devices, "device", "devices")}`
            : "No devices"}
        </Text>
      </VStack>
    </>
  );
}

export async function MemberSnapshot({ id }: { id: string }) {
  const { s, activity } = await snapshotOf(id);
  if (!s) return null;
  const latest = activity[0];
  const volume = [
    {
      label: "Reading",
      icon: <BookGlyph aria-hidden />,
      value: spent(s.read_seconds),
      at: s.read_last_at,
    },
    {
      label: "Searches",
      icon: <SearchGlyph aria-hidden />,
      value: count(s.searches),
      at: s.searched_at,
    },
    {
      label: "AI questions",
      icon: <SparkleGlyph aria-hidden />,
      value: count(s.ai_messages),
      at: s.ai_last_at,
    },
  ];
  const fitLength = Math.max(...volume.map(({ value }) => value.length));
  return (
    <Card>
      <VStack spacing="md">
        <HStack spacing="sm">
          <HistoryGlyph aria-hidden color="secondary" className="shrink-0" />
          <VStack spacing="xs">
            <Text as="h3" font="heading">
              {latest ? `Last seen ${agoWords(latest.at)}` : "No recorded activity"}
            </Text>
            {latest ? (
              <Text font="subhead" color="secondary">
                {latest.name} · <When iso={latest.at} />
              </Text>
            ) : null}
          </VStack>
        </HStack>
        <VStack spacing="md" className="border-t border-hairline-1 pt-md">
          <Text as="h3" font="label">
            Last 30 days
          </Text>
          <Grid cols={3} spacing="xs" className="grid-cols-3">
            {volume.map(({ label, icon, value, at }) => (
              <VStack key={label} spacing="xs" className="items-center text-center min-w-0">
                {icon}
                <div className="w-full">
                  <Metric value={value} note={label} fitLength={fitLength} />
                </div>
                <Text font="caption" color="secondary">
                  {at ? (
                    <>
                      Last <When iso={at} date />
                    </>
                  ) : (
                    "Never"
                  )}
                </Text>
              </VStack>
            ))}
          </Grid>
        </VStack>
      </VStack>
    </Card>
  );
}

export async function MemberPresence({ id }: { id: string }) {
  const { s, list, activity } = await snapshotOf(id);
  if (!s) return null;

  const devices = list.map((d) => {
    const platform = KIND_LABEL[d.kind] ?? d.kind;
    const label = d.label.trim() || platform;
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
        className="gap-xs py-sm pe-sm"
      />
    );
  });
  const usage = [
    s.visits ? plural(s.visits, "visit", "visits") : null,
    s.ai_conversations ? plural(s.ai_conversations, "AI chat", "AI chats") : null,
  ]
    .filter(Boolean)
    .join(" and ");
  return (
    <>
      {activity.length || usage ? (
        <MemberSection
          icon={<HistoryGlyph />}
          title="Activity details"
          note={usage ? `${usage} in 30 days` : undefined}
        >
          <Grid cols={2} spacing="md" className="pt-sm">
            {activity.map(({ name, at }) => (
              <VStack key={name} spacing="xs">
                <Text font="subhead">{name}</Text>
                <Text font="caption" color="secondary">
                  <When iso={at} />
                </Text>
              </VStack>
            ))}
          </Grid>
        </MemberSection>
      ) : null}
      {devices.length > 3 ? (
        <MemberSection
          icon={<PhoneGlyph />}
          title="Devices"
          note={plural(devices.length, "device", "devices")}
        >
          <div className="-mx-md">{devices}</div>
        </MemberSection>
      ) : (
        devices
      )}
    </>
  );
}
