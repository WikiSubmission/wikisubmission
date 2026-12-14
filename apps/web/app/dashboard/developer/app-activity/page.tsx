import { Fact, Facts, Text } from "@ws/ui";
import { authClient } from "../../../../lib/auth/server";
import { toolById } from "../../../../lib/dashboard/tools";
import { count } from "../../../../lib/format";
import { requireTab, requireTool, toolMeta } from "../../_frame/access";
import { Group, TabMain } from "../../_frame/tab-page";
import { ToolPanel, TrailAside } from "../../_frame/tool-panel";
import { ReadFailed } from "../ai/read-failed";
import { Installs } from "./installs";
import { Periods } from "./periods";

export const metadata = toolMeta("app-activity");

export default async function AppActivityPage() {
  await requireTab("app-activity");
  await requireTool("app-activity");
  const db = await authClient();
  const devices = () =>
    db
      .from("notification_devices")
      .select("id", { count: "exact", head: true })
      .in("kind", ["apns", "fcm"])
      .eq("enabled", true)
      .is("disabled_at", null);
  const [activity, history, guests, members] = await Promise.all([
    db.rpc("app_activity"),
    db.rpc("app_history_activity"),
    devices().is("user_id", null),
    devices().not("user_id", "is", null),
  ]);
  return (
    <TabMain>
      <ToolPanel>
        <TrailAside gate={{ readOnly: true, depth: 0 }}>{null}</TrailAside>
        <Group id="installs" title="Active installs">
          {activity.error ? (
            <ReadFailed>App opens could not be loaded.</ReadFailed>
          ) : (
            <Installs rows={activity.data} />
          )}
        </Group>
        <Group id="history" title="Reading and searches in both apps">
          {history.error ? (
            <ReadFailed>Account totals could not be loaded.</ReadFailed>
          ) : (
            <>
              <Periods
                label="Account history"
                periods={history.data}
                metrics={[
                  ["Active accounts", (r) => r.active],
                  ["Active on multiple days", (r) => (r.days === 1 ? null : r.repeat_accounts)],
                  ["Readers", (r) => r.readers],
                  ["iOS readers", (r) => r.ios_readers],
                  ["Android readers", (r) => r.android_readers],
                  ["Reading visits", (r) => r.visits],
                  ["Visits with audio", (r) => r.listens],
                  ["Searches", (r) => r.searches],
                ]}
              />
              <Text font="caption">
                An active account has a saved reading visit or search. A reader who uses both apps
                counts once overall. Guest history stays on the device until sign-in. Paused or
                deleted history leaves gaps.
              </Text>
            </>
          )}
        </Group>
        <Text font="caption">Days start at midnight UTC. All periods include today so far.</Text>
        <Group id="devices" title="Devices with notifications on">
          {guests.error || members.error ? (
            <ReadFailed>Device counts could not be loaded.</ReadFailed>
          ) : (
            <>
              <Facts label="Registered iOS and Android devices">
                <Fact name="Without an account">{count(guests.count)}</Fact>
                <Fact name="Linked to an account" href={toolById("notification-devices").href}>
                  {count(members.count)}
                </Fact>
              </Facts>
              <Text font="caption">
                Includes older app versions. A device can still receive notifications even if nobody
                has opened the app recently.
              </Text>
            </>
          )}
        </Group>
      </ToolPanel>
    </TabMain>
  );
}
