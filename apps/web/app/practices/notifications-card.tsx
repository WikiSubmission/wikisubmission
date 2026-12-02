"use client";

import { MASTER_PREFERENCE, PRAYER_LEADS } from "@ws/db/contract";
import { site } from "@ws/site";
import {
  Button,
  Card,
  ChevronGlyph,
  cn,
  focusRing,
  HStack,
  LinkElement,
  Select,
  Spacer,
  Switch,
  Text,
  TextLink,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Failure } from "../../components/failure";
import { PRAYER_NOTIFICATIONS } from "../../content/practices";
import { setPrayerLead } from "../../lib/notifications/actions";
import { PRAYER_EMAIL } from "../../lib/practices";
import { keepPrayerSwitch } from "../../lib/practices/actions";
import type { PrayerNotify } from "../../lib/practices/notify";

/**
 * The prayer times by email for a signed-in reader, read from and written to the rows the
 * dashboard's notification settings keep, so a change in either shows in the other. Push belongs
 * to the app, so the web offers the emails, with a footnote to the app for the phone. Set as
 * Prayer direction is (`Module`): the name in small capitals with the chevron at the trailing
 * edge, the head the way to every notification, then one line: while everything is paused, that,
 * with Resume; else how long before each prayer beside the emails' switch, "Off" while it is off.
 */
export function NotificationsCard({ notify, manage }: { notify: PrayerNotify; manage: string }) {
  const router = useRouter();
  const [shown, setShown] = useState(notify);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // The server's answer replaces the one drawn ahead of it, once the page is read again.
  useEffect(() => setShown(notify), [notify]);
  const act = (change: Partial<PrayerNotify>, save: () => Promise<string | null>) =>
    start(async () => {
      const before = shown;
      setShown({ ...shown, ...change });
      setWhy(null);
      const failed = await save().catch(() => "Not saved.");
      if (failed) {
        setShown(before);
        setWhy(failed);
      } else router.refresh();
    });
  return (
    // The footnote is the card's caption: close under it, and more room before the next card.
    <VStack spacing="xs" className="pb-sm">
      <Card>
        <VStack spacing="xs">
          <LinkElement
            href={manage}
            aria-label={PRAYER_NOTIFICATIONS.manage}
            className={cn("flex items-center gap-sm rounded-control", focusRing)}
          >
            <Text as="h2" font="caption" className="font-semibold uppercase">
              {PRAYER_NOTIFICATIONS.title}
            </Text>
            <Spacer />
            <ChevronGlyph direction="right" color="tertiary" />
          </LinkElement>
          {shown.paused ? (
            <HStack className="w-full">
              <Text color="primary">{PRAYER_NOTIFICATIONS.paused}</Text>
              <Spacer />
              <Button
                size="small"
                disabled={pending}
                onClick={() =>
                  act({ paused: false }, () => keepPrayerSwitch(MASTER_PREFERENCE, true))
                }
              >
                {PRAYER_NOTIFICATIONS.resume}
              </Button>
            </HStack>
          ) : (
            <HStack className="w-full">
              {shown.email ? (
                <Select
                  aria-label={PRAYER_NOTIFICATIONS.remindMe}
                  value={shown.lead}
                  disabled={pending}
                  onChange={(e) => {
                    const lead = Number(e.target.value);
                    act({ lead }, () => setPrayerLead(lead));
                  }}
                >
                  {PRAYER_LEADS.map((m) => (
                    <option key={m} value={m}>
                      {PRAYER_NOTIFICATIONS.lead(m)}
                    </option>
                  ))}
                </Select>
              ) : (
                <Text color="primary">{PRAYER_NOTIFICATIONS.off}</Text>
              )}
              <Spacer />
              <Switch
                aria-label={PRAYER_NOTIFICATIONS.title}
                checked={shown.email}
                disabled={pending}
                onChange={(email) => act({ email }, () => keepPrayerSwitch(PRAYER_EMAIL, email))}
              />
            </HStack>
          )}
          {why ? <Failure why={why} /> : null}
        </VStack>
      </Card>
      <Text font="caption" className="px-xs">
        {PRAYER_NOTIFICATIONS.app}{" "}
        <TextLink href={site.apps} font="caption">
          {PRAYER_NOTIFICATIONS.getApp}
        </TextLink>
        .
      </Text>
    </VStack>
  );
}
