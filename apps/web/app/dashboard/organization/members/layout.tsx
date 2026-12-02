import type { ReactNode } from "react";
import { requireTool } from "../../_frame/access";
import { RecordSheet } from "../../_frame/record-sheet";
import { MemberDirectory } from "./member-directory";
import { memberPage, roleCounts } from "./reads";

/**
 * Accounts, a page of the Members section: the directory as the base, a member's sheet over it.
 * The gate makes the page not found below its role.
 */
export default async function AccountsLayout({ children }: { children: ReactNode }) {
  const { tool, viewer } = await requireTool("members");
  const [first, counts] = await Promise.all([
    memberPage("", "all", null, "joined", 0),
    roleCounts(),
  ]);
  return (
    <RecordSheet
      tool={tool}
      base={<MemberDirectory first={first} counts={counts} viewerId={viewer.id} />}
    >
      {children}
    </RecordSheet>
  );
}
