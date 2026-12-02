import { Pill, Text } from "@ws/ui";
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
  const font = size === "small" ? "badge" : "label-sm";
  return (
    <>
      {held.map((pill) => (
        <Pill
          key={pill.label}
          size={size}
          tint="teal"
          className="shrink-0"
          fullText={pill.fullText}
        >
          <Text as="span" font={font} color="primary" className="truncate">
            {pill.label}
          </Text>
        </Pill>
      ))}
      {asked ? (
        <Pill size={size} className="shrink-0" fullText={asked.fullText}>
          <Text as="span" font={font} color="primary" className="truncate">
            {asked.label}
          </Text>
        </Pill>
      ) : null}
    </>
  );
}
