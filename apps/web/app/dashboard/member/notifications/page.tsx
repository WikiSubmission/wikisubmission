import { VStack } from "@ws/ui";
import { requireTool, toolMeta } from "../../_frame/access";
import { accountContext } from "../settings/context";
import { NotificationSettings } from "./notification-settings";
import { Notifications } from "./notifications";

export const metadata = toolMeta("my-notifications");

/**
 * What reaches you, by purpose (Practices, Reminders, General), each with a Push and an Email
 * column; then the devices that take push, each a browser's or a phone's own consent.
 */
export default async function MyNotifications() {
  const { viewer } = await requireTool("my-notifications");
  const { devices, preferences, city } = await accountContext(viewer);
  return (
    <VStack spacing="lg" width="reading">
      <NotificationSettings rows={preferences} city={city} hasDevice={devices.length > 0} />
      <Notifications devices={devices} city={city} />
    </VStack>
  );
}
