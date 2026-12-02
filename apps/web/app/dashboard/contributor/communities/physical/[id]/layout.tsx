import type { ReactNode } from "react";
import { cityOf } from "../../../../../../lib/communities/labels";
import { communityScope } from "../../../../../../lib/dashboard/contributions";
import { EditGate } from "../../../../_frame/edit-gate";
import { community } from "../../reads";

/**
 * One community and its contacts, places and changes: editable by a grant of the community
 * itself, of its area or of every area, read only otherwise, with the way to ask (a member for
 * this community, a contributor for its area).
 */
export default async function CommunityLayout({
  params,
  children,
}: {
  params: Promise<{ id: string }>;
  children: ReactNode;
}) {
  const id = (await params).id;
  const c = await community(id);
  return (
    <EditGate
      concern="communities"
      scope={c?.area ?? ""}
      record={c ? communityScope(c.id) : undefined}
      recordTitle={c ? cityOf(c) : undefined}
    >
      {children}
    </EditGate>
  );
}
