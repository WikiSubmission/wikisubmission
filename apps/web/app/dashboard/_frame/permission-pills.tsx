import { Pill } from "@ws/ui";
import { PERMISSIONS } from "../../../content/access";
import {
  type PermissionLabel,
  type PermissionPill,
  permissionSummaries,
  requestedSummary,
} from "../../../lib/dashboard/permission-summary";

/**
 * What a person may edit, as pills, in one grammar wherever it is read (the members directory,
 * a member's sheet, their own Profile): what they manage, what else they edit, what they have
 * asked for, or that they edit everything. Each is one pill however long the list, with every
 * name on hover.
 */
export function PermissionPills({
  grants = [],
  requested = [],
  everything = false,
  size = "regular",
}: {
  grants?: readonly PermissionLabel[];
  requested?: readonly string[];
  everything?: boolean;
  size?: "regular" | "small";
}) {
  const held: PermissionPill[] = everything
    ? [{ label: PERMISSIONS.everything, fullText: PERMISSIONS.everything }]
    : permissionSummaries(grants);
  const asked = requestedSummary(requested);
  return (
    <>
      {held.map((pill) => (
        <Pill key={pill.label} size={size} className="shrink-0" fullText={pill.fullText}>
          {pill.label}
        </Pill>
      ))}
      {asked ? (
        <Pill size={size} className="shrink-0" fullText={asked.fullText}>
          {asked.label}
        </Pill>
      ) : null}
    </>
  );
}
