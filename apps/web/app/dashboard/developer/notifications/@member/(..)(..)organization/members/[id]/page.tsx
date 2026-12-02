import { requireTool } from "../../../../../../_frame/access";
import MemberSheet from "../../../../../../organization/members/[id]/page";

export default async function NotificationMember({ params }: { params: Promise<{ id: string }> }) {
  await requireTool("members");
  return <MemberSheet params={params} />;
}
