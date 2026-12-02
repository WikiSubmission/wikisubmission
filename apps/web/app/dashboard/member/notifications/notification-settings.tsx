"use client";

import {
  EMAIL_STREAMS,
  type EmailStreamKey,
  emailOn,
  groupPreference,
  MASTER_PREFERENCE,
  notifySettings,
  PRAYER_LEADS,
  type PracticePlace,
  STREAM_GROUPS,
  STREAMS,
  type Stream,
  streamByKey,
  streamPreference,
} from "@ws/db/contract";
import {
  Button,
  EmptyState,
  Fact,
  Facts,
  GlyphButton,
  HStack,
  Select,
  Sheet,
  SlidersGlyph,
  Table,
  TableRow,
  Text,
  TextButton,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";
import { CityDialog } from "../../../../components/practices/city-dialog";
import { setPrayerLead } from "../../../../lib/notifications/actions";
import { useCity } from "../../../../lib/practices/use-city";
import { LiveSwitch } from "../../_frame/live-switch";
import { setPreference } from "../settings/actions";

type Rows = ReadonlyArray<{ key: string; value: unknown }>;
type Practice = "prayer" | "fasting";

const LEAD_LABEL = (minutes: number) =>
  minutes === 0 ? "At the time" : `${minutes} minutes before`;

/** The email stream that carries the same thing as a push stream, where there is one. */
const EMAIL_FOR: Partial<Record<string, EmailStreamKey>> = {
  prayer: "email.prayer",
  fasting: "email.fasting",
  "day.verse": "email.day.verse",
  announcements: "email.announcements",
  account: "email.account",
};

/**
 * What reaches a person, by purpose, each group a small table its name heads, with a column for
 * Email and one for Push: Practices (prayer times and fasting, each with its controls at the
 * trailing end of its name and a line beneath naming the city the timings are based on, with the
 * way to change it), Reminders (the daily verse) and
 * General (announcements, and edit access: a request's answer, and for deciders a request to
 * decide). Then, apart, Pause all
 * notifications, which stops every push and every email but the account's own. Each switch saves as it turns. Push waits for a device:
 * until one takes notifications, its switches show closed.
 */
export function NotificationSettings({
  rows,
  city: initial,
  hasDevice,
}: {
  rows: Rows;
  city: PracticePlace | null;
  hasDevice: boolean;
}) {
  const router = useRouter();
  const { city, choose, remove } = useCity({ initial, signedIn: true });
  const [open, setOpen] = useState<Practice | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const read = (key: string) => rows.find((r) => r.key === key)?.value;
  const raw = (key: string, fallback: boolean) => {
    const value = read(key);
    return typeof value === "boolean" ? value : fallback;
  };
  const settings = notifySettings(read);
  const all = raw(MASTER_PREFERENCE, true);
  const pushable = hasDevice && all;
  const save = (key: string) => async (next: boolean) => {
    const failed = await setPreference(key, next);
    if (!failed) router.refresh();
    return failed;
  };

  /** One stream's row: its name (with its controls, for a practice), Push, and Email if any. */
  const row = (
    key: string,
    name: string,
    push: { key: string; value: boolean; editable: boolean },
    adjust?: Practice,
  ) => {
    const email = EMAIL_FOR[key];
    const emailTitle = EMAIL_STREAMS.find((s) => s.key === email)?.title ?? name;
    return (
      <TableRow
        key={key}
        cells={{
          name: adjust ? (
            <HStack spacing="xs">
              <span className="min-w-0">{name}</span>
              <GlyphButton
                className="ms-auto"
                aria-label={`Adjust ${name.toLowerCase()}`}
                disabled={!push.editable}
                onClick={() => setOpen(adjust)}
              >
                <SlidersGlyph />
              </GlyphButton>
            </HStack>
          ) : (
            name
          ),
          push: (
            <LiveSwitch
              label={`${name} by push`}
              value={hasDevice && push.value}
              editable={push.editable}
              save={save(push.key)}
            />
          ),
          email: email ? (
            <LiveSwitch
              label={`${emailTitle} by email`}
              value={all && (!adjust || !!city) && emailOn(email, read)}
              editable={all && (!adjust || !!city)}
              save={save(email)}
            />
          ) : null,
        }}
      />
    );
  };

  // A group is its table: its name heads the first column, then Email, then Push.
  const table = (label: string, children: ReactNode) => (
    <Table
      label={label}
      columns={[
        { key: "name", header: label },
        { key: "email", header: "Email", kind: "control", size: "fit", alignment: "trailing" },
        { key: "push", header: "Push", kind: "control", size: "fit", alignment: "trailing" },
      ]}
    >
      {children}
    </Table>
  );

  const stream = (key: string) => streamByKey(key) as Stream;
  const practices: Practice[] = ["prayer", "fasting"];

  return (
    <VStack spacing="lg">
      {city ? (
        <VStack spacing="sm">
          {table(
            "Practices",
            practices.map((group) =>
              row(
                group,
                STREAM_GROUPS[group].title,
                {
                  key: groupPreference(group),
                  value: !!city && raw(groupPreference(group), true),
                  editable: pushable && !!city,
                },
                group,
              ),
            ),
          )}
          <Text font="caption">
            {`Timings based on ${city.label}. `}
            <TextButton font="caption" onClick={() => setChoosing(true)}>
              Change the city
            </TextButton>
          </Text>
        </VStack>
      ) : (
        // Without a city there are no times to send: the way to choose one, not closed switches.
        <EmptyState action={<Button onClick={() => setChoosing(true)}>Choose a city</Button>}>
          Prayer times and fasting are timed for your city.
        </EmptyState>
      )}

      {table(
        "Reminders",
        ["day.verse"].map((key) =>
          row(key, stream(key).title, {
            key: streamPreference(key),
            value: raw(streamPreference(key), stream(key).default),
            editable: pushable,
          }),
        ),
      )}

      <VStack spacing="sm">
        {table(
          "General",
          ["announcements", "account"].map((key) =>
            row(key, stream(key).title, {
              key: streamPreference(key),
              value: raw(streamPreference(key), stream(key).default),
              editable: pushable,
            }),
          ),
        )}
      </VStack>

      {/* Pause stands apart: it stops everything at once, push and email, whatever each group says. */}
      <VStack spacing="sm">
        <Facts label="Pause">
          <Fact
            name={
              <Text as="span" font="subhead" color="danger">
                Pause all notifications
              </Text>
            }
            detail={null}
          >
            <LiveSwitch
              label="Pause all notifications"
              value={!all}
              editable
              destructive
              save={(paused) => save(MASTER_PREFERENCE)(!paused)}
            />
          </Fact>
        </Facts>
        <Text font="caption">
          Stops every notification and email. Account and security emails always come.
        </Text>
      </VStack>

      <CityDialog
        open={choosing}
        onClose={() => setChoosing(false)}
        city={city}
        signedIn
        onChoose={async (place) => {
          const failed = await choose(place);
          if (!failed) router.refresh();
          return failed;
        }}
        onRemove={remove}
      />
      {practices.map((group) => (
        <Sheet
          key={group}
          open={open === group}
          onClose={() => setOpen(null)}
          title={STREAM_GROUPS[group].title}
          note={STREAM_GROUPS[group].description}
        >
          <VStack spacing="sm">
            <Facts label={STREAM_GROUPS[group].title}>
              {(STREAMS as readonly Stream[])
                .filter((s) => s.group === group)
                .map((s) => (
                  <Fact key={s.key} name={s.title} detail={null}>
                    <LiveSwitch
                      label={s.title}
                      value={raw(streamPreference(s.key), s.default)}
                      editable
                      save={save(streamPreference(s.key))}
                    />
                  </Fact>
                ))}
              {group === "prayer" ? (
                <Fact name="When" detail={null}>
                  <Select
                    aria-label="When"
                    value={settings.lead}
                    disabled={pending}
                    onChange={(e) =>
                      start(async () => {
                        const failed = await setPrayerLead(Number(e.target.value));
                        setWhy(failed);
                        if (!failed) router.refresh();
                      })
                    }
                  >
                    {PRAYER_LEADS.map((m) => (
                      <option key={m} value={m}>
                        {LEAD_LABEL(m)}
                      </option>
                    ))}
                  </Select>
                </Fact>
              ) : null}
            </Facts>
            {why ? (
              <Text font="caption" color="danger" aria-live="polite">
                {why}
              </Text>
            ) : null}
            <Text font="caption">
              {city ? `Timings based on ${city.label}.` : "Timings are based on your city."}
            </Text>
          </VStack>
        </Sheet>
      ))}
    </VStack>
  );
}
