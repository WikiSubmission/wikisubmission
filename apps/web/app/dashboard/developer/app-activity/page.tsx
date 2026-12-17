import { Fact, Facts, Text } from "@ws/ui";
import { authClient } from "../../../../lib/auth/server";
import { toolById } from "../../../../lib/dashboard/tools";
import { count } from "../../../../lib/format";
import { requireTab, requireTool, toolMeta } from "../../_frame/access";
import { Group, TabMain } from "../../_frame/tab-page";
import { ToolPanel, TrailAside } from "../../_frame/tool-panel";
import { ReadFailed } from "../ai/read-failed";
import { History } from "./history";
import { Installs } from "./installs";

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
  const [activity, actions, history, guests, members] = await Promise.all([
    db.rpc("app_activity"),
    db.rpc("app_action_days"),
    db.rpc("app_history_activity"),
    devices().is("user_id", null),
    devices().not("user_id", "is", null),
  ]);
  return (
    <TabMain>
      <ToolPanel>
        <TrailAside gate={{ readOnly: true, depth: 0 }}>{null}</TrailAside>
        <Group id="installs" title="Daily activity">
          {activity.error ? <ReadFailed>App opens could not be loaded.</ReadFailed> : null}
          {actions.error ? (
            <ReadFailed>Reading, search and listening counts could not be loaded.</ReadFailed>
          ) : null}
          <Installs rows={activity.data} actions={actions.data} />
        </Group>
        <Group id="history" title="Saved account history">
          {history.error ? (
            <ReadFailed>Account totals could not be loaded.</ReadFailed>
          ) : (
            <History periods={history.data} />
          )}
        </Group>
        <Text font="caption">Days start at midnight UTC. All periods include today so far.</Text>
        <Group id="devices" title="Devices with notifications on">
          {guests.error || members.error ? (
            <ReadFailed>Device counts could not be loaded.</ReadFailed>
          ) : (
            <>
              <Facts label="Registered iOS and Android devices">
                <Fact name="Guest devices">{count(guests.count)}</Fact>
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
