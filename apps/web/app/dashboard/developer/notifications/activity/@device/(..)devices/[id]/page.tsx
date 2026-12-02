import { requireTool } from "../../../../../../_frame/access";
import DeviceSheet from "../../../../devices/[id]/page";

/** A device opened from Activity: its sheet, over Activity. */
export default async function ActivityDevice({ params }: { params: Promise<{ id: string }> }) {
  await requireTool("notification-devices");
  return <DeviceSheet params={params} />;
}
