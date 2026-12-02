"use server";

import { isRole } from "@ws/db";
import { requireViewer } from "../../../../lib/auth/server";
import { isMemberShow, isMemberSort } from "../../../../lib/dashboard/profiles";
import { toolById } from "../../../../lib/dashboard/tools";
import { type MemberPage, memberPage } from "./reads";

/** The directory's next page, or a new search: what the browser sends is checked, not trusted. */
export async function findMembers(
  query: unknown,
  role: unknown,
  show: unknown,
  sort: unknown,
  offset: unknown,
): Promise<MemberPage> {
  await requireViewer(toolById("members").minimum);
  return memberPage(
    typeof query === "string" ? query : "",
    isRole(role) ? role : "all",
    isMemberShow(show) ? show : null,
    isMemberSort(sort) ? sort : "joined",
    typeof offset === "number" && Number.isInteger(offset) && offset >= 0 ? offset : 0,
  );
}
