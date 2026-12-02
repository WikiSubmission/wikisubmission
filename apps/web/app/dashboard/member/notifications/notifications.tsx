"use client";

import { type PracticePlace, TESTS } from "@ws/db/contract";
import {
  Button,
  CloseGlyph,
  FieldDialog,
  GlyphButton,
  HStack,
  Option,
  OptionList,
  Pill,
  Table,
  TableRow,
  Text,
  useToast,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Failure } from "../../../../components/failure";
import { removeDevice, sendTest } from "../../../../lib/notifications/actions";
import { useThisBrowser } from "../../../../lib/notifications/use-this-browser";
import { When } from "../../_frame/local-time";

export interface Device {
  id: string;
  kind: string;
  label: string;
  enabled: boolean;
  created_at: string;
  seen_at: string;
  disabled_at: string | null;
  disabled_reason: string | null;
}

/** What the browser says when it cannot take notifications here, in one line. */
const BROWSER_NOTE: Partial<Record<ReturnType<typeof useThisBrowser>["state"], string>> = {
  "home-screen":
    "On an iPhone or iPad, add the site to your Home Screen to take notifications there, or use the app.",
  blocked:
    "This browser blocks the site's notifications. Allow them in its settings to turn them on.",
  unconfigured: "Notifications are not set up on this site yet.",
};

/**
 * The devices that take notifications, each with a Ping (a test of any kind) and a way to remove
 * it, and this browser's way to start, or the one line on why it cannot. A device says beside its
 * name which one is this browser and, when it is not taking them, why. What to send is
 * `NotificationSettings`, above it on the page.
 */
export function Notifications({
  devices,
  city,
}: {
  devices: ReadonlyArray<Device>;
  city: PracticePlace | null;
}) {
  const router = useRouter();
  const browser = useThisBrowser(true);
  const [testing, setTesting] = useState<Device | null>(null);
  const [stream, setStream] = useState<string>(TESTS[0].key);
  const { toast, show } = useToast();
  const [removing, setRemoving] = useState<Device | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const here = browser.device?.id;
  const turnOn =
    browser.state === "off" ? (
      <Button
        disabled={browser.busy}
        onClick={() => void browser.turnOn().then(() => router.refresh())}
      >
        Turn on in this browser
      </Button>
    ) : null;
  const note =
    browser.state === "unsupported"
      ? (browser.missing ?? "This browser cannot take notifications.")
      : BROWSER_NOTE[browser.state];
  return (
    <VStack spacing="lg">
      <VStack spacing="sm">
        <Table
          label="Devices"
          columns={[
            { key: "device", header: "Device" },
            { key: "added", header: "Added", kind: "mono", wide: true },
            { key: "test", header: "", kind: "control", alignment: "trailing" },
          ]}
          empty="No devices yet"
          emptyAction={turnOn}
        >
          {devices.map((d) => (
            <TableRow
              key={d.id}
              cells={{
                device: (
                  <span className="flex min-w-0 flex-col items-start py-xs">
                    <HStack spacing="xs" className="min-w-0 max-w-full flex-wrap">
                      <span className="min-w-0 truncate">{d.label}</span>
                      {d.id === here ? <Pill size="small">This browser</Pill> : null}
                      {d.disabled_at ? (
                        <Pill
                          size="small"
                          tone="danger"
                          fullText="Stopped. The device no longer takes notifications."
                        >
                          Stopped
                        </Pill>
                      ) : !d.enabled ? (
                        <Pill size="small" fullText="Muted on the device">
                          Muted
                        </Pill>
                      ) : null}
                    </HStack>
                  </span>
                ),
                added: <When iso={d.created_at} date />,
                test: (
                  <>
                    <Button
                      size="small"
                      disabled={!!d.disabled_at}
                      onClick={() => {
                        setWhy(null);
                        setTesting(d);
                      }}
                    >
                      Ping
                    </Button>
                    <GlyphButton
                      aria-label={`Remove ${d.label}`}
                      onClick={() => {
                        setWhy(null);
                        setRemoving(d);
                      }}
                    >
                      <CloseGlyph />
                    </GlyphButton>
                  </>
                ),
              }}
            />
          ))}
        </Table>
        {devices.length && turnOn ? <div>{turnOn}</div> : null}
        {note ? <Text font="caption">{note}</Text> : null}
        {browser.why ? <Failure why={browser.why} /> : null}
      </VStack>
      {toast}
      <FieldDialog
        open={testing !== null}
        onClose={() => setTesting(null)}
        title="Ping"
        note={testing ? `To ${testing.label}, as it will arrive.` : undefined}
        saveLabel="Ping"
        busy={pending}
        onSave={() =>
          start(async () => {
            if (!testing) return;
            const to = testing.label;
            // The dialog closes at once, so the toast says how it went where it can be seen.
            setTesting(null);
            const failed = await sendTest(testing.id, stream).catch(() => "Not sent.");
            if (failed) show(failed, "danger");
            else show(`Sent to ${to}. It arrives in a few seconds.`);
          })
        }
      >
        <OptionList aria-label="Tests">
          {TESTS.map((t) => (
            <Option
              key={t.key}
              title={t.title}
              selected={stream === t.key}
              disabled={pending || (t.city && !city)}
              // A test of a time needs the city the time is worked out for.
              {...(t.city && !city ? { value: "Set a city first" } : {})}
              onClick={() => setStream(t.key)}
            />
          ))}
        </OptionList>
      </FieldDialog>
      <FieldDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title="Remove device"
        note={removing ? `${removing.label} stops taking notifications.` : undefined}
        destructive
        saveLabel="Remove"
        busy={pending}
        error={why}
        onSave={() =>
          start(async () => {
            if (!removing) return;
            const failed = await (removing.id === here
              ? browser.turnOff()
              : removeDevice(removing.id)
            ).catch(() => "Not removed.");
            setWhy(failed);
            if (!failed) {
              setRemoving(null);
              router.refresh();
            }
          })
        }
      />
    </VStack>
  );
}
