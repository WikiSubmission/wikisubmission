import "server-only";

import { EmptyState, Table, TableRow, VStack } from "@ws/ui";
import { authClient } from "../../../../../lib/auth/server";
import { count } from "../../../../../lib/format";
import { When } from "../../../_frame/local-time";
import { Group } from "../../../_frame/tab-page";
import { ReadFailed } from "../read-failed";
import { AllowanceResets, LimitControls } from "./limits/controls";

/**
 * SubmissionAI's limits: the guests' and members' allowances and the service ceilings, with the
 * resets and their history. An admin edits the limits and a developer resets the allowances; every
 * change is logged.
 */
export async function LimitsView({ editable }: { editable: boolean }) {
  const db = await authClient();
  const [{ data: limits, error }, { data: resets, error: resetError }] = await Promise.all([
    db.rpc("ai_limit_settings"),
    db
      .from("ai_allowance_resets")
      .select("id,actor,target,everyone,affected,created_at")
      .order("created_at", { ascending: false })
      .limit(10),
  ]);
  const ids = Array.from(
    new Set(
      (resets ?? []).flatMap((r) => [r.actor, r.target]).filter((id): id is string => Boolean(id)),
    ),
  );
  const { data: people } = ids.length
    ? await db.from("profiles").select("id,display_name,email").in("id", ids)
    : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.id, p.display_name || p.email || "Account"]));
  return (
    <VStack spacing="lg" width="reading">
      {error || !limits?.[0] ? (
        <ReadFailed>AI limits could not be loaded.</ReadFailed>
      ) : (
        <LimitControls limits={limits[0]} editable={editable} />
      )}
      <Group id="resets" title="Reset allowances">
        <AllowanceResets />
      </Group>
      <Group id="reset-history" title="Recent resets">
        {resetError ? (
          <ReadFailed>Reset history could not be loaded.</ReadFailed>
        ) : resets?.length ? (
          <Table
            label="Recent allowance resets"
            columns={[
              { key: "target", header: "For", kind: "primary", size: "grow" },
              { key: "actor", header: "By", kind: "text", size: "flex", wide: true },
              { key: "affected", header: "Allowances", kind: "mono", alignment: "trailing" },
              { key: "time", header: "Time", kind: "mono" },
            ]}
          >
            {resets.map((r) => (
              <TableRow
                key={r.id}
                cells={{
                  target: r.everyone
                    ? "Everyone"
                    : (names.get(r.target ?? "") ?? "Deleted account"),
                  actor: names.get(r.actor ?? "") ?? "Deleted developer",
                  affected: count(r.affected),
                  time: <When iso={r.created_at} />,
                }}
              />
            ))}
          </Table>
        ) : (
          <EmptyState>No resets yet.</EmptyState>
        )}
      </Group>
    </VStack>
  );
}
