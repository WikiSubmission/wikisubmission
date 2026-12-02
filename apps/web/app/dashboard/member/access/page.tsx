import { redirect } from "next/navigation";
import { requireViewer } from "../../../../lib/auth/server";
import { permissionsHref } from "../../../../lib/dashboard/tools";

/**
 * Permissions were a page here; they are a section of the Profile. The address stays, since
 * notices and emails already sent name it, and leads there.
 */
export default async function PermissionsMoved() {
  await requireViewer("member");
  redirect(permissionsHref);
}
